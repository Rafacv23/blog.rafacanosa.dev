import { expect, test } from "@playwright/test"

const SLUG = "hytale-early-access-2026-8-anos-de-desarrollo-y-la-verdad-del-early-access"

test("home: destacado, últimas entradas y navegación a un artículo", async ({ page }) => {
  await page.goto("/")
  await expect(page).toHaveTitle("Blog de Rafa Canosa")
  await expect(page.getByRole("heading", { name: "Últimas entradas" })).toBeVisible()
  await page.getByRole("link", { name: /Hytale/ }).first().click()
  await expect(page).toHaveURL(`/${SLUG}`)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hytale")
})

test("artículo: índice, barra de progreso, Sponsors y relacionados", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto(`/${SLUG}`)
  const toc = page.getByRole("navigation", { name: "Índice del artículo" })
  await expect(toc).toBeVisible()

  const progress = () => page.locator(".progress").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a)
  expect(await progress()).toBe(0)
  await page.getByRole("heading", { name: "El Lado Oscuro" }).scrollIntoViewIfNeeded()
  await expect.poll(progress).toBeGreaterThan(0.2)
  await expect(toc.locator("a[aria-current]")).toHaveCount(1)

  const sponsors = "https://github.com/sponsors/rafacv23"
  await expect(page.locator(".support").getByRole("link")).toHaveAttribute("href", sponsors)
  await expect(page.getByRole("contentinfo").getByRole("link", { name: /GitHub Sponsors/ })).toHaveAttribute("href", sponsors)
  expect(await page.content()).not.toMatch(/ko-?fi|no tiene anuncios/i)
  const related = page.getByRole("region", { name: "Te puede interesar" })
  // Los borradores fuera de relacionados ya lo cubre posts.test.ts.
  await expect(related.getByRole("listitem").first()).toBeVisible()
  await expect(related.locator(`a[href="/${SLUG}"]`)).toHaveCount(0)
})

test("buscador: ⌘K/Ctrl+K abre el diálogo y encuentra artículos por su contenido", async ({ page }) => {
  await page.goto("/")
  await page.keyboard.press("ControlOrMeta+k")
  const dialog = page.getByRole("dialog", { name: "Buscar artículos" })
  await expect(dialog).toBeVisible()
  await page.keyboard.type("Silksong")
  await expect(dialog.getByRole("link", { name: /^¿Vale la pena Hollow Knight Silksong/ })).toBeVisible()
  await page.keyboard.type(" xyzxyz")
  await expect(dialog.getByText(/Sin resultados/)).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
})

test("tema oscuro se guarda entre páginas", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto("/")
  await page.getByRole("button", { name: "Cambiar tema claro/oscuro" }).click()
  await page.goto("/articulos")
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
})

test("newsletter muestra la respuesta del servidor", async ({ page }) => {
  await page.route("/api/newsletter", (route) =>
    route.fulfill({ json: { ok: true, message: "¡Casi está! Revisa tu email y confirma la suscripción." } }),
  )
  await page.goto("/")
  await page.getByLabel("Tu email").fill("ana@example.com")
  await page.getByRole("button", { name: "Suscribirme" }).click()
  await expect(page.getByRole("status")).toHaveText(/Revisa tu email/)
  await expect(page.getByLabel("Tu email")).toHaveValue("")
})

test("listados paginados y categoría", async ({ page }) => {
  await page.goto("/articulos")
  const items = await page.locator("main li").count()
  expect(items).toBeGreaterThan(0)
  expect(items).toBeLessThanOrEqual(12) // SITE.postsPerPage
  await page.goto("/categoria/videojuegos")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Videojuegos")
  expect((await page.request.get("/categoria/libros")).status()).toBe(404)
})

test("SEO: canonical, OG, JSON-LD, sitemap, RSS y robots", async ({ page, request }) => {
  await page.goto(`/${SLUG}`)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://blog.rafacanosa.dev/${SLUG}`)
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^https:\/\/blog\.rafacanosa\.dev\/_astro\/.+\.jpg$/)
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)
  expect(ld[0]).toMatchObject({
    "@type": "BlogPosting",
    headline: expect.stringContaining("Hytale"),
    datePublished: "2026-01-12T00:00:00.000Z",
    dateModified: expect.any(String),
    author: { "@type": "Person", url: "https://www.rafacanosa.dev" },
  })
  expect(ld[1]).toMatchObject({ "@type": "BreadcrumbList" })
  // Playwright compila con GOOGLE_SITE_VERIFICATION=e2e-token; sin la variable no se pinta.
  await expect(page.locator('meta[name="google-site-verification"]')).toHaveAttribute("content", "e2e-token")

  await page.goto("/categoria/videojuegos")
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://blog.rafacanosa.dev/categoria/videojuegos")
  const catLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)
  expect(catLd).toMatchObject({ "@type": "BreadcrumbList", itemListElement: [{ name: "Inicio" }, { name: "Videojuegos" }] })

  const sitemap = await (await request.get("/sitemap-0.xml")).text()
  expect(sitemap).toContain(`<loc>https://blog.rafacanosa.dev/${SLUG}</loc><lastmod>2026-01-12T00:00:00.000Z</lastmod>`)
  expect(sitemap).not.toContain("/newsletter/")
  expect(await (await request.get("/rss.xml")).text()).toContain(`https://blog.rafacanosa.dev/${SLUG}`)
  const robots = await (await request.get("/robots.txt")).text()
  expect(robots).toContain("Sitemap: https://blog.rafacanosa.dev/sitemap-index.xml")
  expect(robots).toContain("Disallow: /api/")
  expect(robots).not.toContain("/newsletter")
})

test("404 propia", async ({ page }) => {
  const res = await page.goto("/esto-no-existe")
  expect(res!.status()).toBe(404)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("404")
})

// Playwright compila dos veces: con ADSENSE_* (puerto 4321) y sin ellas (4322, ver playwright.config.ts).
test("anuncios: dos unidades solo en el artículo (lateral solo en escritorio) y ads.txt", async ({ page, request }) => {
  // Sin el script real: solo se prueba lo que pinta el blog, no lo que inyecta AdSense.
  await page.route("https://pagead2.googlesyndication.com/**", (route) => route.abort())
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto(`/${SLUG}`)
  await expect(page.locator('meta[name="google-adsense-account"]')).toHaveAttribute("content", "ca-pub-0000000000000000")
  await expect(page.locator('script[src*="adsbygoogle.js?client=ca-pub-0000000000000000"]')).toHaveCount(1)
  const units = page.locator("ins.adsbygoogle")
  await expect(units).toHaveCount(2)
  await expect(units.first()).toHaveAttribute("data-ad-slot", "1111111111")
  // Ninguna a mitad del texto: la de final va después del cuerpo y la lateral, bajo el índice.
  await expect(page.locator("[data-article-body] ins.adsbygoogle")).toHaveCount(0)
  // Sin el script real la unidad está vacía (alto 0): se mira el ancho, que es lo que decide si se pide.
  const railWidth = () => page.locator(".toc-rail ins.adsbygoogle").evaluate((el) => (el as HTMLElement).offsetWidth)
  expect(await railWidth()).toBe(240)
  // El hueco reserva su alto antes de que llegue el anuncio: al cargar no empuja el contenido (CLS).
  expect((await page.locator("main > .ad").boundingBox())?.height).toBeGreaterThanOrEqual(280)

  await page.setViewportSize({ width: 390, height: 800 })
  expect(await railWidth()).toBe(0)

  for (const path of ["/", "/articulos", "/categoria/videojuegos", "/privacidad", "/esto-no-existe"]) {
    await page.goto(path)
    await expect(page.locator("ins.adsbygoogle"), path).toHaveCount(0)
    await expect(page.locator('script[src*="adsbygoogle"]'), path).toHaveCount(0)
  }
  await page.goto("/privacidad")
  await expect(page.getByRole("heading", { name: "Cómo cambiar tu consentimiento" })).toBeVisible()
  expect(await (await request.get("/ads.txt")).text()).toBe("google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0\n")
})

test("anuncios: sin ADSENSE_PUBLISHER_ID no hay script, unidades ni ads.txt", async ({ page, request }) => {
  const base = "http://localhost:4322"
  await page.goto(`${base}/${SLUG}`)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hytale")
  await expect(page.locator('script[src*="adsbygoogle"], ins.adsbygoogle, meta[name="google-adsense-account"]')).toHaveCount(0)
  expect((await request.get(`${base}/ads.txt`)).status()).toBe(404)
  await page.goto(`${base}/privacidad`)
  await expect(page.getByText("no usa cookies de seguimiento ni de publicidad")).toBeVisible()
})
