// Importar Cheerio para cargar el HTML recibido y recorrer etiquetas y atributos
import * as cheerio from 'cheerio'

// Definir la estructura de cada enlace extraído de la página
export interface EnlaceExtraido {
  url: string // Guardar la URL final ya convertida a formato absoluto
  texto: string // Guardar el texto visible limpio de espacios redundantes
}

// Definir el resultado estructurado de la consulta HTTP y el análisis
export interface ResultadoScrape {
  ok: boolean // Indicar si la descarga y el análisis finalizaron sin error
  statusCode: number | null // Registrar el código HTTP devuelto o null ante fallo de red/timeout
  enlaces: EnlaceExtraido[] // Listar todos los enlaces extraídos y ordenados por URL
  error?: string // Detallar el motivo del fallo cuando ok sea false
}

/**
 * Descargar el HTML de una URL pública con fetch nativo, extraer todos los enlaces
 * (<a href="...">), resolver rutas relativas y conservar repeticiones para no
 * perder variantes de texto ni copias duplicadas antes de comparar.
 */
export async function extraerEnlacesUrl(
  targetUrl: string,
  timeoutMs = 10000
): Promise<ResultadoScrape> {
  try {
    // Solicitar el HTML por GET aplicando un límite de tiempo con AbortSignal
    const response = await fetch(targetUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9'
      }
    })

    // Devolver error controlado si el servidor responde con estado 4xx o 5xx
    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status,
        enlaces: [],
        error: `Respuesta HTTP ${response.status}`
      }
    }

    // Leer el cuerpo HTML y cargarlo en Cheerio
    const html = await response.text()
    const $ = cheerio.load(html)

    // Crear la URL base para convertir rutas relativas en absolutas
    const base = new URL(targetUrl)

    // Acumular todos los enlaces válidos sin deduplicar por URL
    const enlaces: EnlaceExtraido[] = []

    // Recorrer cada etiqueta <a> con atributo href
    $('a[href]').each((_, el) => {
      const rawHref = ($(el).attr('href') || '').trim()
      const texto = $(el).text().replace(/\s+/g, ' ').trim()

      // Descartar enlaces vacíos, anclas internas y esquemas no navegables
      if (
        !rawHref ||
        rawHref.startsWith('#') ||
        rawHref.toLowerCase().startsWith('javascript:') ||
        rawHref.toLowerCase().startsWith('mailto:')
      ) {
        return
      }

      try {
        // Resolver y guardar el enlace conservando repeticiones
        const urlNormalizada = new URL(rawHref, base).href
        enlaces.push({
          url: urlNormalizada,
          texto
        })
      } catch {
        // Omitir href con sintaxis inválida sin abortar la extracción
      }
    })

    // Ordenar alfabéticamente por URL y devolver el resultado
    return {
      ok: true,
      statusCode: response.status,
      enlaces: enlaces.sort((a, b) => a.url.localeCompare(b.url))
    }
  } catch (err: any) {
    // Detectar si el fallo corresponde a un timeout o aborto de petición
    const esTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError'

    return {
      ok: false,
      statusCode: null,
      enlaces: [],
      error: esTimeout
        ? 'Tiempo de espera agotado al consultar la página'
        : err?.message || 'Error de red al obtener la página'
    }
  }
}