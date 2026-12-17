import { Resend } from "resend"
import { SITE } from "./site.ts"

export type Email = {
  to: string
  subject: string
  html: string
  text: string
  headers?: Record<string, string>
}
export type Send = (email: Email) => Promise<void>

export const FROM = "Rafa Canosa <hello@rafacanosa.dev>"

export const sendWithResend: Send = async (email) => {
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { error } = await resend.emails.send({ from: FROM, ...email })
  if (error) throw new Error(error.message)
}

/** Resend recuerda la clave 24 h: reintentar el mismo lote en ese plazo no duplica correos. */
export async function sendBatchWithResend(emails: Email[], idempotencyKey: string) {
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { error } = await resend.batch.send(emails.map((e) => ({ from: FROM, ...e })), { idempotencyKey })
  if (error) throw new Error(`Falló el lote ${idempotencyKey}: ${error.message}`)
}

export const unsubscribeUrl = (baseUrl: string, token: string) => `${baseUrl}/newsletter/baja?token=${token}`

/** Cabeceras para que Gmail/Yahoo muestren el botón "Cancelar suscripción" de un clic (hacen POST a la URL). */
export const unsubscribeHeaders = (baseUrl: string, token: string) => ({
  "List-Unsubscribe": `<${unsubscribeUrl(baseUrl, token)}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
})

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

// Paleta clara del blog (global.css): los clientes de correo no entienden variables CSS ni el selector de tema.
const C = { bg: "#ffffff", card: "#fafafa", border: "#f0f0f0", fg: "#404040", secondary: "#737373", muted: "#a3a3a3", accent: "#0f766e" }
const FONT = `Geist,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif`

function layout(preview: string, body: string, unsubscribe?: string) {
  const footer = unsubscribe
    ? `Recibes este email porque te suscribiste a la newsletter de ${SITE.name}.<br>
       <a href="${unsubscribe}" style="color:${C.secondary};text-decoration:underline">Darme de baja</a>`
    : `Si no has sido tú, ignora este email y no volverás a saber de mí.`
  // Tabla en vez de div centrado: Outlook ignora max-width y margin:auto.
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${C.bg};font-family:${FONT}">
<span style="display:none;max-height:0;overflow:hidden">${esc(preview)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:${FONT};color:${C.fg};font-size:15px;line-height:24px">
<tr><td style="padding-bottom:32px;font-size:17px"><a href="${SITE.url}" style="color:${C.fg};text-decoration:none"><strong style="font-weight:600">${SITE.author}</strong> <span style="color:${C.secondary}">· blog</span></a></td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.border};border-radius:12px;padding:28px 24px">
${body}
<p style="margin:28px 0 0">Un saludo,<br>– Rafa</p>
</td></tr>
<tr><td style="padding-top:24px;text-align:center;font-size:12px;line-height:18px;color:${C.muted}">© ${new Date().getFullYear()} ${SITE.author} · ${footer}</td></tr>
</table></td></tr></table></body></html>`
}

const h = (s: string) => `<h1 style="font-size:22px;line-height:30px;font-weight:600;margin:0 0 12px;color:${C.fg}">${s}</h1>`
const p = (s: string) => `<p style="margin:0 0 12px;color:${C.secondary}">${s}</p>`
const button = (href: string, label: string) =>
  `<a href="${href}" style="display:inline-block;padding:10px 16px;margin-top:12px;background:${C.accent};color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px;line-height:20px">${label}</a>`

export function confirmEmail(to: string, confirmUrl: string): Email {
  return {
    to,
    subject: `Confirma tu suscripción a ${SITE.name}`,
    html: layout(
      "Un clic y listo",
      h("Confirma tu suscripción") +
        p(`Alguien (espero que tú) ha pedido suscribirse a la newsletter de ${SITE.name} con este email.`) +
        button(confirmUrl, "Confirmar suscripción"),
    ),
    text: `Confirma tu suscripción a ${SITE.name}: ${confirmUrl}\n\nSi no has sido tú, ignora este email.`,
  }
}

export function welcomeEmail(to: string, baseUrl: string, token: string): Email {
  const page = unsubscribeUrl(baseUrl, token)
  return {
    to,
    subject: `🎉 Bienvenido a la newsletter de ${SITE.name}`,
    html: layout(
      "Ya estás dentro",
      h("¡Bienvenido a bordo! 🎉") +
        p("Gracias por suscribirte. Te escribiré cuando publique algo nuevo sobre videojuegos, libros, cine o cultura digital. Sin spam.") +
        button(baseUrl, "Ir al blog →"),
      page,
    ),
    text: `¡Bienvenido! Te escribiré cuando publique algo nuevo. ${baseUrl}\n\nDarte de baja: ${page}`,
    headers: unsubscribeHeaders(baseUrl, token),
  }
}

export function newPostEmail(
  to: string,
  baseUrl: string,
  token: string,
  post: { title: string; description: string; url: string },
): Email {
  const page = unsubscribeUrl(baseUrl, token)
  return {
    to,
    subject: post.title,
    html: layout(
      post.description,
      h(esc(post.title)) + p(esc(post.description)) + button(post.url, "Leer el artículo →"),
      page,
    ),
    text: `${post.title}\n\n${post.description}\n\nLéelo aquí: ${post.url}\n\nDarte de baja: ${page}`,
    headers: unsubscribeHeaders(baseUrl, token),
  }
}
