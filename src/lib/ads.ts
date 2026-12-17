import { ADSENSE_PUBLISHER_ID, ADSENSE_SLOT } from "astro:env/server"

// Con el ID de editor salen el meta de verificación y ads.txt; con el del bloque, además, el script y las unidades.
export const adClient = ADSENSE_PUBLISHER_ID && `ca-${ADSENSE_PUBLISHER_ID}`
export const adSlot = ADSENSE_SLOT
export const adsEnabled = Boolean(adClient && adSlot)
