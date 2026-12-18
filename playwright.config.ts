import { defineConfig } from "@playwright/test"

// Prueba el build real (estático + índice de Pagefind). Las rutas de servidor
// (newsletter) se cubren con los tests unitarios y se mockean aquí.
// Se compila dos veces: primero sin AdSense (se sirve en :4322) y luego con AdSense (:4321).
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://localhost:4321" },
  webServer: {
    command: [
      "pnpm build",
      "rm -rf .vercel/sin-anuncios && cp -R .vercel/output/static .vercel/sin-anuncios",
      "ADSENSE_PUBLISHER_ID=pub-0000000000000000 ADSENSE_SLOT=1111111111 pnpm build",
      "(pnpm dlx serve@14 .vercel/sin-anuncios -l 4322 & pnpm dlx serve@14 .vercel/output/static -l 4321)",
    ].join(" && "),
    url: "http://localhost:4321",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { GOOGLE_SITE_VERIFICATION: "e2e-token" },
  },
})
