import { defineConfig } from 'vite'
import vercel from './vercel.json' with { type: 'json' }
import { renderPage } from './src/data/render'

// Vercel define esta variable al construir. Las redes sociales piden la dirección completa de la imagen.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
const origin = host ? `https://${host}` : ''

// Las mismas cabeceras de seguridad que en producción, salvo las que exigen HTTPS.
const headers = Object.fromEntries(vercel.headers[1]!.headers.filter((h) => h.key !== 'Strict-Transport-Security').map((h) => [h.key, h.value.replace('; upgrade-insecure-requests', '')]))

export default defineConfig({
  preview: { headers },
  plugins: [{ name: 'contenido', transformIndexHtml: (html, { path }) => html.replace('<!--app-->', () => renderPage(path.startsWith('/en/') ? 'en' : 'es')).replaceAll('%ORIGIN%', origin) }],
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rolldownOptions: { input: ['index.html', 'en/index.html'] } },
})
