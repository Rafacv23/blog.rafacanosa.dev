import { randomBytes } from "node:crypto"
import { and, asc, eq, lt } from "drizzle-orm"
import { z } from "astro/zod"
import type { Db } from "../db/index.ts"
import { sentPosts, subscribers } from "../db/schema.ts"
import { confirmEmail, newPostEmail, welcomeEmail, type Email, type Send } from "./email.ts"

export const emailSchema = z.email()

type Result = { ok: boolean; message: string }

const CHECK_INBOX = "¡Casi está! Revisa tu email y confirma la suscripción."

export async function subscribe(db: Db, rawEmail: string, baseUrl: string, send: Send): Promise<Result> {
  const parsed = emailSchema.safeParse(rawEmail.trim().toLowerCase())
  if (!parsed.success) return { ok: false, message: "Email inválido." }
  const email = parsed.data

  await purgeUnconfirmed(db)
  const existing = await db.query.subscribers.findFirst({ where: eq(subscribers.email, email) })
  // Mismo mensaje si ya está suscrito: no revelamos qué emails están en la lista.
  if (existing?.status === "active") return { ok: true, message: CHECK_INBOX }

  const token = existing?.token ?? randomBytes(24).toString("base64url")
  if (!existing) await db.insert(subscribers).values({ email, token })

  try {
    // ponytail: sin límite de reenvíos; si alguien abusa del formulario, añadir rate limit por IP/email.
    await send(confirmEmail(email, `${baseUrl}/newsletter/confirmar?token=${token}`))
  } catch (error) {
    console.error("Error enviando email de confirmación", error)
    return { ok: false, message: "No he podido enviarte el email. Inténtalo de nuevo." }
  }
  return { ok: true, message: CHECK_INBOX }
}

export async function confirm(db: Db, token: string, baseUrl: string, send: Send) {
  const row = await db.query.subscribers.findFirst({ where: eq(subscribers.token, token) })
  if (!row) return "invalid" as const
  if (row.status === "active") return "already" as const

  await db
    .update(subscribers)
    .set({ status: "active", confirmedAt: new Date() })
    .where(eq(subscribers.id, row.id))
  // La bienvenida no es crítica: si falla, la suscripción sigue confirmada.
  await send(welcomeEmail(row.email, baseUrl, token)).catch((e) => console.error("Error enviando bienvenida", e))
  return "confirmed" as const
}

/** Borra al suscriptor. Devuelve false si el token no existe. */
export async function unsubscribe(db: Db, token: string) {
  const deleted = await db.delete(subscribers).where(eq(subscribers.token, token)).returning()
  return deleted.length > 0
}

/** Borra las suscripciones sin confirmar de hace más de 7 días (lo promete /privacidad). */
export async function purgeUnconfirmed(db: Db) {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  await db.delete(subscribers).where(and(eq(subscribers.status, "pending"), lt(subscribers.createdAt, weekAgo)))
}

export type Post = { slug: string; title: string; description: string; draft?: boolean }
/** Envía un lote (máx. 100). La clave hace que reintentar el mismo lote no duplique correos. */
export type SendBatch = (emails: Email[], idempotencyKey: string) => Promise<void>

/**
 * Envía a los suscriptores activos cada artículo publicado que aún no conste como enviado,
 * y lo registra solo si salen todos sus lotes. "dry-run" no envía ni registra; "seed" registra sin enviar.
 * Devuelve qué artículos se enviaron (o se enviarían) y a cuántos.
 */
export async function sendNewPosts(
  db: Db,
  posts: Post[],
  baseUrl: string,
  sendBatch: SendBatch,
  mode: "send" | "dry-run" | "seed" = "send",
) {
  const sent = new Set((await db.select().from(sentPosts)).map((r) => r.slug))
  const pending = posts.filter((p) => !p.draft && !sent.has(p.slug))
  if (mode === "seed") {
    if (pending.length) await db.insert(sentPosts).values(pending.map((p) => ({ slug: p.slug }))).onConflictDoNothing()
    return pending.map((p) => ({ slug: p.slug, title: p.title, recipients: 0 }))
  }
  if (mode === "send") await purgeUnconfirmed(db)
  // Orden fijo para que cada lote lleve los mismos suscriptores al reintentar.
  const active = await db.query.subscribers.findMany({
    where: eq(subscribers.status, "active"),
    orderBy: asc(subscribers.id),
  })
  const report = pending.map((p) => ({ slug: p.slug, title: p.title, recipients: active.length }))
  if (mode === "dry-run") return report
  for (const post of pending) {
    const url = `${baseUrl}/${post.slug}`
    const emails = active.map((s) => newPostEmail(s.email, baseUrl, s.token, { ...post, url }))
    // ponytail: la clave solo evita duplicados si se reintenta en 24 h y nadie se ha (des)suscrito entretanto;
    // si no, se reenvían los lotes que ya salieron. Registrar lotes entregados si llega a pasar.
    for (let i = 0; i < emails.length; i += 100) await sendBatch(emails.slice(i, i + 100), `${post.slug}-${i / 100}`)
    await db.insert(sentPosts).values({ slug: post.slug }).onConflictDoNothing()
  }
  return report
}
