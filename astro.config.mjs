// @ts-check
import { readdirSync, readFileSync } from "node:fs"
import { defineConfig, envField } from "astro/config"
import vercel from "@astrojs/vercel"
import sitemap from "@astrojs/sitemap"
import { sitemapLastmod } from "./src/lib/posts.ts"

// La config no puede usar getCollection: lee del frontmatter lo justo para el lastmod.
const ARTICULOS = "./src/content/articulos"
const lastmod = sitemapLastmod(
  readdirSync(ARTICULOS).map((id) => {
    const fm = readFileSync(`${ARTICULOS}/${id}/index.md`, "utf8").split("---")[1]
    /** @param {string} key */
    const get = (key) => fm.match(new RegExp(`^${key}:\\s*["']?([^"'\\n]+)`, "m"))?.[1].trim() ?? ""
    const updatedAt = get("updatedAt")
    return {
      id,
      data: {
        publishedAt: new Date(get("publishedAt")),
        updatedAt: updatedAt ? new Date(updatedAt) : undefined,
        category: /** @type {import("./src/lib/site").Category} */ (get("category")),
        tags: [],
        draft: get("draft") === "true",
      },
    }
  }),
)

export default defineConfig({
  site: "https://blog.rafacanosa.dev",
  output: "static",
  trailingSlash: "never",
  // El modo "jsx" de Astro 7 se come los espacios entre elementos en línea.
  compressHTML: true,
  // Sin sesiones ni cookies no hay CSRF que evitar, y Gmail/Yahoo hacen POST sin cabecera Origin
  // al darse de baja con un clic (List-Unsubscribe-Post).
  security: { checkOrigin: false },
  env: {
    schema: {
      // Meta de verificación de Google Search Console. Sin valor no se pinta.
      GOOGLE_SITE_VERIFICATION: envField.string({ context: "server", access: "public", optional: true }),
    },
  },
  adapter: vercel({ webAnalytics: { enabled: true } }),
  integrations: [
    sitemap({
      filter: (page) => !page.includes("/newsletter/"),
      serialize: (item) => ({ ...item, lastmod: lastmod(new URL(item.url).pathname)?.toISOString() }),
    }),
  ],
})
