// Envía a los suscriptores activos los artículos publicados que aún no constan como enviados.
// Uso: pnpm newsletter:send [<slug>] [--dry-run | --seed]
//   <slug>     solo ese artículo (si ya consta como enviado, no hace nada)
//   --dry-run  dice qué se enviaría y a cuántos, sin enviar ni registrar
//   --seed     carga inicial: marca como enviados sin enviar
import { readdirSync, readFileSync } from "node:fs"
import { createDb } from "../src/db/index.ts"
import { sendBatchWithResend } from "../src/lib/email.ts"
import { sendNewPosts, type Post } from "../src/lib/newsletter.ts"
import { SITE } from "../src/lib/site.ts"

const args = process.argv.slice(2)
const flags = args.filter((a) => a.startsWith("--"))
const [slug] = args.filter((a) => !a.startsWith("--"))
const modes = { "--dry-run": "dry-run", "--seed": "seed" } as const
if (flags.length > 1 || flags.some((f) => !(f in modes))) throw new Error("Uso: pnpm newsletter:send [<slug>] [--dry-run | --seed]")
const mode = flags.length ? modes[flags[0] as keyof typeof modes] : "send"

const dir = "src/content/articulos"
const readPost = (slug: string): Post => {
  const md = readFileSync(`${dir}/${slug}/index.md`, "utf8")
  const field = (name: string) => JSON.parse(md.match(new RegExp(`^${name}: (.+)$`, "m"))?.[1] ?? "null")
  return { slug, title: field("title"), description: field("description"), draft: field("draft") === true }
}
const posts = slug ? [readPost(slug)] : readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => readPost(d.name))
if (slug && posts[0].draft) throw new Error("Ese artículo es un borrador")

const report = await sendNewPosts(createDb(), posts, SITE.url, sendBatchWithResend, mode)
if (!report.length) console.log("Nada nuevo que enviar")
const verb = { send: "enviado", "dry-run": "se enviaría", seed: "marcado como enviado (sin enviar)" }[mode]
for (const r of report) console.log(`«${r.title}» → ${verb}${mode === "seed" ? "" : ` a ${r.recipients} suscriptores`}`)
