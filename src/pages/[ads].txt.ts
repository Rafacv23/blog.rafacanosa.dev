import type { APIRoute } from "astro"
import { ADSENSE_PUBLISHER_ID } from "astro:env/server"

// Ruta dinámica solo para poder no generar el archivo: sin ID de editor no existe /ads.txt.
export const getStaticPaths = () => (ADSENSE_PUBLISHER_ID ? [{ params: { ads: "ads" } }] : [])

export const GET: APIRoute = () => new Response(`google.com, ${ADSENSE_PUBLISHER_ID}, DIRECT, f08c47fec0942fa0\n`)
