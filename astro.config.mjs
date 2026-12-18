// @ts-check
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { defineConfig, envField } from "astro/config"
import vercel from "@astrojs/vercel"
import sitemap from "@astrojs/sitemap"
import { frontmatterMeta, sitemapLastmod } from "./src/lib/posts.ts"

const ARTICULOS = "./src/content/articulos"
const lastmod = sitemapLastmod(
  readdirSync(ARTICULOS)
    .filter((id) => existsSync(`${ARTICULOS}/${id}/index.md`))
    .map((id) => frontmatterMeta(id, readFileSync(`${ARTICULOS}/${id}/index.md`, "utf8"))),
)

export default defineConfig({
  site: "https://blog.rafacanosa.dev",
  output: "static",
  trailingSlash: "never",
  // El modo "jsx" de Astro 7 se come los espacios entre elementos en línea.
  compressHTML: true,
  // El CSS es pequeño (~5 KB): en línea no bloquea el primer pintado con otra petición.
  build: { inlineStylesheets: "always" },
  // Sin sesiones ni cookies no hay CSRF que evitar, y Gmail/Yahoo hacen POST sin cabecera Origin
  // al darse de baja con un clic (List-Unsubscribe-Post).
  security: { checkOrigin: false },
  env: {
    schema: {
      // Meta de verificación de Google Search Console. Sin valor no se pinta.
      GOOGLE_SITE_VERIFICATION: envField.string({ context: "server", access: "public", optional: true }),
      // ID de editor de AdSense (pub-…). Activa el meta de verificación y ads.txt.
      ADSENSE_PUBLISHER_ID: envField.string({ context: "server", access: "public", optional: true, startsWith: "pub-" }),
      // ID del bloque de anuncios. Con él y el ID de editor se carga el script y se pintan las unidades.
      ADSENSE_SLOT: envField.string({ context: "server", access: "public", optional: true }),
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
