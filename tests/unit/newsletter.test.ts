import { beforeEach, describe, expect, it } from "vitest"
import { migrate } from "drizzle-orm/libsql/migrator"
import { createDb, type Db } from "../../src/db/index.ts"
import type { Email } from "../../src/lib/email.ts"
import { confirm, sendNewPosts, subscribe, unsubscribe, type Post } from "../../src/lib/newsletter.ts"
import { subscribers } from "../../src/db/schema.ts"

const BASE = "https://blog.test"
let db: Db
let sent: Email[]
const send = async (e: Email) => void sent.push(e)
const tokenFrom = (e: Email) => e.text.match(/token=([\w-]+)/)![1]

beforeEach(async () => {
  db = createDb(":memory:")
  await migrate(db, { migrationsFolder: "drizzle" })
  sent = []
})

describe("newsletter", () => {
  it("rechaza emails inválidos sin tocar la BBDD", async () => {
    expect(await subscribe(db, "no-es-un-email", BASE, send)).toMatchObject({ ok: false })
    expect(sent).toHaveLength(0)
    expect(await db.query.subscribers.findMany()).toHaveLength(0)
  })

  it("doble opt-in: pending → confirmar → active + bienvenida con List-Unsubscribe", async () => {
    expect((await subscribe(db, "  Ana@Example.com ", BASE, send)).ok).toBe(true)
    const [row] = await db.query.subscribers.findMany()
    expect(row).toMatchObject({ email: "ana@example.com", status: "pending" })
    expect(sent[0].text).toContain(`${BASE}/newsletter/confirmar?token=${row.token}`)

    expect(await confirm(db, tokenFrom(sent[0]), BASE, send)).toBe("confirmed")
    expect((await db.query.subscribers.findFirst())!.status).toBe("active")
    expect(sent[1].headers!["List-Unsubscribe"]).toContain(`/newsletter/baja?token=${row.token}`)

    expect(await confirm(db, row.token, BASE, send)).toBe("already")
    expect(sent).toHaveLength(2)
  })

  it("no revela si un email ya está suscrito ni reenvía nada", async () => {
    await subscribe(db, "ana@example.com", BASE, send)
    await confirm(db, tokenFrom(sent[0]), BASE, send)
    const again = await subscribe(db, "ana@example.com", BASE, send)
    expect(again).toMatchObject({ ok: true })
    expect(sent).toHaveLength(2)
  })

  it("reenvía la confirmación con el mismo token si sigue pendiente", async () => {
    await subscribe(db, "ana@example.com", BASE, send)
    await subscribe(db, "ana@example.com", BASE, send)
    expect(sent).toHaveLength(2)
    expect(tokenFrom(sent[0])).toBe(tokenFrom(sent[1]))
    expect(await db.query.subscribers.findMany()).toHaveLength(1)
  })

  it("informa del error si Resend falla", async () => {
    const failing = async () => { throw new Error("boom") }
    expect(await subscribe(db, "ana@example.com", BASE, failing)).toMatchObject({ ok: false })
  })

  it("token desconocido no confirma nada", async () => {
    expect(await confirm(db, "nope", BASE, send)).toBe("invalid")
  })

  it("darse de baja borra el email", async () => {
    await subscribe(db, "ana@example.com", BASE, send)
    const token = tokenFrom(sent[0])
    expect(await unsubscribe(db, token)).toBe(true)
    expect(await db.query.subscribers.findMany()).toHaveLength(0)
    expect(await unsubscribe(db, token)).toBe(false)
  })
})

describe("limpieza", () => {
  it("borra pendientes de más de 7 días pero no activos ni recientes", async () => {
    const { subscribers } = await import("../../src/db/schema.ts")
    const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000)
    await db.insert(subscribers).values([
      { email: "viejo@x.com", token: "t1", createdAt: old },
      { email: "activo@x.com", token: "t2", createdAt: old, status: "active" },
      { email: "nuevo@x.com", token: "t3" },
    ])
    const { purgeUnconfirmed } = await import("../../src/lib/newsletter.ts")
    await purgeUnconfirmed(db)
    expect((await db.query.subscribers.findMany()).map((s) => s.email).sort()).toEqual(["activo@x.com", "nuevo@x.com"])
  })
})

describe("envío de artículos nuevos", () => {
  let batches: { emails: Email[]; key: string }[]
  const sendBatch = async (emails: Email[], key: string) => void batches.push({ emails, key })
  const post = (slug: string, draft = false): Post => ({ slug, title: `Título ${slug}`, description: "Desc", draft })
  const recipients = () => batches.flatMap((b) => b.emails.map((e) => e.to)).sort()

  beforeEach(async () => {
    batches = []
    await db.insert(subscribers).values([
      { email: "ana@x.com", token: "t1", status: "active" },
      { email: "bea@x.com", token: "t2", status: "active" },
      { email: "pendiente@x.com", token: "t3" },
    ])
  })

  it("envía un artículo nuevo a los activos y nunca a los pendientes", async () => {
    await sendNewPosts(db, [post("nuevo")], BASE, sendBatch)
    expect(recipients()).toEqual(["ana@x.com", "bea@x.com"])
    expect(batches[0].emails[0]).toMatchObject({ subject: "Título nuevo" })
    expect(batches[0].emails[0].text).toContain(`${BASE}/nuevo`)
  })

  it("no reenvía lo que ya consta como enviado", async () => {
    await sendNewPosts(db, [post("viejo")], BASE, sendBatch)
    batches = []
    const report = await sendNewPosts(db, [post("viejo"), post("nuevo")], BASE, sendBatch)
    expect(batches.map((b) => b.key)).toEqual(["nuevo-0"])
    expect(report).toEqual([{ slug: "nuevo", title: "Título nuevo", recipients: 2 }])
  })

  it("ignora los borradores", async () => {
    expect(await sendNewPosts(db, [post("borrador", true)], BASE, sendBatch)).toEqual([])
    expect(batches).toHaveLength(0)
    await sendNewPosts(db, [post("borrador")], BASE, sendBatch)
    expect(recipients()).toEqual(["ana@x.com", "bea@x.com"])
  })

  it("en simulación informa sin enviar ni registrar nada", async () => {
    expect(await sendNewPosts(db, [post("nuevo")], BASE, sendBatch, "dry-run")).toEqual([
      { slug: "nuevo", title: "Título nuevo", recipients: 2 },
    ])
    expect(batches).toHaveLength(0)
    await sendNewPosts(db, [post("nuevo")], BASE, sendBatch)
    expect(recipients()).toEqual(["ana@x.com", "bea@x.com"])
  })

  it("si falla un lote, el artículo no se registra y el reintento repite las mismas claves", async () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ email: `s${i}@x.com`, token: `m${i}`, status: "active" as const }))
    await db.insert(subscribers).values(many)
    const failSecond: typeof sendBatch = async (emails, key) => {
      if (key.endsWith("-1")) throw new Error("Resend caído")
      await sendBatch(emails, key)
    }
    await expect(sendNewPosts(db, [post("nuevo")], BASE, failSecond)).rejects.toThrow("Resend caído")
    expect(await sendNewPosts(db, [post("nuevo")], BASE, sendBatch, "dry-run")).toHaveLength(1)
    batches = []
    await sendNewPosts(db, [post("nuevo")], BASE, sendBatch)
    expect(batches.map((b) => [b.key, b.emails.length])).toEqual([["nuevo-0", 100], ["nuevo-1", 52]])
  })

  it("la carga inicial registra sin enviar", async () => {
    await sendNewPosts(db, [post("a"), post("b")], BASE, sendBatch, "seed")
    expect(batches).toHaveLength(0)
    expect(await sendNewPosts(db, [post("a"), post("b")], BASE, sendBatch)).toEqual([])
    expect(batches).toHaveLength(0)
  })
})
