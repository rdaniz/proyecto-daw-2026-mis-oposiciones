// Fichero para probar la función de búsqueda de enlaces de una URL concreta (server/utils/scraper.ts) sin necesidad de montar un servidor completo

// Ejecutar node --experimental-strip-types test-scrape.ts


import { extraerEnlacesUrl } from './server/utils/scraper.ts'

async function main() {
  // const res = await extraerEnlacesUrl('https://www.zaragoza.es/oferta/ofertaDetalle.jsp?id=1726')
  const res = await extraerEnlacesUrl('http://localhost:3000/prueba-oposiciones.html')
  console.log('OK:', res.ok, '| Status:', res.statusCode, '| Total:', res.enlaces.length)
  console.log('Primeros 200 enlaces:', res.enlaces.slice(0, 200))
}

main()