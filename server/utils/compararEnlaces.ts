import type { EnlaceExtraido } from './scraper'

// Representar el resultado de comparar dos listas de enlaces
export interface ResultadoComparacion {
  hayCambios: boolean
  anadidos: string[]
  eliminados: string[]
}

// Comparar los enlaces actuales con los de la última revisión registrada
export function compararEnlaces(
  anteriores: EnlaceExtraido[],
  actuales: EnlaceExtraido[]
): ResultadoComparacion {
  const urlsAnteriores = new Set(anteriores.map((e) => e.url))
  const urlsActuales = new Set(actuales.map((e) => e.url))

  const anadidos = Array.from(urlsActuales).filter((url) => !urlsAnteriores.has(url))
  const eliminados = Array.from(urlsAnteriores).filter((url) => !urlsActuales.has(url))

  return {
    hayCambios: anadidos.length > 0 || eliminados.length > 0,
    anadidos,
    eliminados
  }
}