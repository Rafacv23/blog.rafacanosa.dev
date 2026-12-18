import { describe, expect, it } from "vitest"
import { confirmEmail, newPostEmail, welcomeEmail } from "../../src/lib/email.ts"

const BASE = "https://blog.test"
const BAJA = `${BASE}/newsletter/baja?token=tok`
const postConHtml = { title: `Mario & "Luigi" <script>`, description: "<img src=x onerror=alert(1)> y 'más'", url: `${BASE}/mario` }

describe("correos a suscriptores", () => {
  it.each([
    ["bienvenida", welcomeEmail("ana@example.com", BASE, "tok")],
    ["artículo nuevo", newPostEmail("ana@example.com", BASE, "tok", postConHtml)],
  ])("%s: baja de un clic en cabeceras y enlace de baja en el pie", (_, email) => {
    expect(email.headers).toEqual({
      "List-Unsubscribe": `<${BAJA}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    })
    expect(email.html).toContain(`<a href="${BAJA}"`)
    expect(email.text).toContain(BAJA)
  })

  it("la confirmación no lleva baja: aún no hay suscripción", () => {
    const email = confirmEmail("ana@example.com", `${BASE}/newsletter/confirmar?token=tok`)
    expect(email.headers).toBeUndefined()
    expect(email.html).not.toContain("/newsletter/baja")
  })

  it("ningún atributo style se corta por unas comillas dobles dentro del CSS", () => {
    for (const { html } of [confirmEmail("a@b.c", BASE), welcomeEmail("a@b.c", BASE, "tok"), newPostEmail("a@b.c", BASE, "tok", postConHtml)])
      expect(html).not.toMatch(/style="[^"]*"[^\s>]/)
  })

  it("escapa título y descripción del artículo en el HTML", () => {
    const { html } = newPostEmail("ana@example.com", BASE, "tok", postConHtml)
    expect(html).not.toContain("<script>")
    expect(html).not.toContain("<img")
    expect(html).toContain("Mario &amp; &quot;Luigi&quot; &lt;script&gt;")
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt; y &#39;más&#39;")
  })
})
