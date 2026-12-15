import type { APIRoute } from "astro"

// /newsletter/ no se bloquea: sus páginas llevan noindex y Google tiene que poder leerlo.
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${new URL("sitemap-index.xml", site)}\n`)
