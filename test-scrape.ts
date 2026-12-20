// Probar la extracción directa de scraper.ts y verificar el conteo de compararEnlaces.ts
// Ejecutar con: node --experimental-strip-types test-scrape.ts

import { extraerEnlacesUrl } from './server/utils/scraper.ts'
import { compararEnlaces } from './server/utils/compararEnlaces.ts'

async function main() {
  const url = 'http://localhost:3000/prueba-oposiciones.html'
  const res = await extraerEnlacesUrl(url)

  console.log('OK:', res.ok, '| Status:', res.statusCode, '| Total:', res.enlaces.length)
  console.log('Enlaces extraídos:', res.enlaces)
}

main()