// Importar el tipo de enlace devuelto por el extractor HTML
import type { EnlaceExtraido } from './scraper'

// Definir la salida de la comparación entre revisiones
export interface ResultadoComparacion {
  hayCambios: boolean // Indicar si existe al menos un alta, baja o variación de copias
  anadidos: EnlaceExtraido[] // Listar los enlaces nuevos o copias adicionales detectadas
  eliminados: EnlaceExtraido[] // Listar los enlaces retirados o copias que faltan
}

// Limpiar espacios iniciales, finales y secuencias internas de espacio en blanco
function normalizarTexto(texto: string): string {
  return texto.trim().replace(/\s+/g, ' ')
}

// Construir la clave compuesta por URL limpia y texto normalizado
function crearClave(enlace: EnlaceExtraido): string {
  return `${enlace.url.trim()}::${normalizarTexto(enlace.texto)}`
}

// Contar cuántas veces aparece cada clave en una lista de enlaces
function contarEnlaces(
  enlaces: EnlaceExtraido[]
): Map<string, { enlace: EnlaceExtraido; count: number }> {
  const mapa = new Map<string, { enlace: EnlaceExtraido; count: number }>()

  // Recorrer la lista y acumular ocurrencias por clave compuesta
  for (const enlace of enlaces) {
    const clave = crearClave(enlace)
    const actual = mapa.get(clave)

    if (actual) {
      actual.count += 1
    } else {
      mapa.set(clave, { enlace, count: 1 })
    }
  }

  return mapa
}

// Comparar los enlaces actuales con los anteriores respetando repeticiones
export function compararEnlaces(
  anteriores: EnlaceExtraido[],
  actuales: EnlaceExtraido[]
): ResultadoComparacion {
  const prev = contarEnlaces(anteriores)
  const curr = contarEnlaces(actuales)

  const anadidos: EnlaceExtraido[] = []
  const eliminados: EnlaceExtraido[] = []

  // Añadir a "anadidos" cada copia extra respecto a la revisión previa
  for (const [clave, { enlace, count }] of curr) {
    const diff = count - (prev.get(clave)?.count ?? 0)
    for (let i = 0; i < diff; i += 1) {
      anadidos.push(enlace)
    }
  }

  // Añadir a "eliminados" cada copia ausente respecto a la revisión previa
  for (const [clave, { enlace, count }] of prev) {
    const diff = count - (curr.get(clave)?.count ?? 0)
    for (let i = 0; i < diff; i += 1) {
      eliminados.push(enlace)
    }
  }

  return {
    hayCambios: anadidos.length > 0 || eliminados.length > 0,
    anadidos,
    eliminados
  }
}