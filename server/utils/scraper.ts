// Importar Cheerio para cargar el HTML recibido y recorrer etiquetas y atributos fácilmente
import * as cheerio from 'cheerio'

// Representar cada enlace válido extraído de la página
export interface EnlaceExtraido {
  url: string // URL final ya convertida a formato absoluto
  texto: string // Texto visible del enlace limpio de espacios extra
}

// Representar el resultado estructurado de la consulta
export interface ResultadoScrape {
  ok: boolean // Indicar si la descarga y el análisis fueron correctos
  statusCode: number | null // Indicar el código HTTP devuelto por el servidor (ej. 200, 404) o null si hubo fallo de red/timeout
  enlaces: EnlaceExtraido[] // Listar los enlaces únicos y ordenados
  error?: string // Incluir un mensaje descriptivo del error si ok es false
}

/**
 * Descargar el HTML de una URL pública mediante fetch nativo de Node.js,
 * extraer los enlaces (<a href="...">), normalizar rutas relativas a absolutas
 * y eliminar duplicados.
 *
 * @param targetUrl URL de la página de oposiciones a revisar
 * @param timeoutMs Tiempo máximo de espera en milisegundos (por defecto 10 segundos)
 */
export async function extraerEnlacesUrl(
  targetUrl: string,
  timeoutMs = 10000
): Promise<ResultadoScrape> {
  try {
    // Realizar la petición HTTP GET usando fetch nativo y cortar si supera timeoutMs
    const response = await fetch(targetUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        // Identificar al cliente ante el servidor mediante la cabecera HTTP User-Agent
        // (navegador, sistema operativo o bot). Enviar un User-Agent estándar ayuda a evitar
        // bloqueos o rechazos en algunos portales públicos por peticiones sin identificación.
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        // Indicar qué formatos de respuesta preferir recibir (HTML / XHTML)
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        // Indicar preferencia de idioma español
        'Accept-Language': 'es-ES,es;q=0.9'
      }
    })

    // Devolver un resultado fallido controlado si el servidor responde con error HTTP (4xx o 5xx)
    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status,
        enlaces: [],
        error: `Respuesta HTTP ${response.status}`
      }
    }

    // Obtener el cuerpo HTML como texto y cargarlo en Cheerio para inspeccionar el DOM
    const html = await response.text()
    const $ = cheerio.load(html)

    // Crear un objeto URL base necesario para resolver rutas relativas (por ejemplo "/boa/resolucion.pdf")
    const base = new URL(targetUrl)

    // Usar un Map con la URL normalizada como clave para evitar enlaces duplicados
    const enlacesMap = new Map<string, EnlaceExtraido>()

    // Recorrer todas las etiquetas <a> que tengan atributo href
    $('a[href]').each((_, el) => {
      const rawHref = ($(el).attr('href') || '').trim()
      // Colapsar saltos de línea, tabulaciones y espacios múltiples en un solo espacio
      const texto = $(el).text().replace(/\s+/g, ' ').trim()

      // Descartar href vacíos, anclas internas (#seccion) o esquemas no HTTP/HTTPS
      if (
        !rawHref ||
        rawHref.startsWith('#') ||
        rawHref.toLowerCase().startsWith('javascript:') ||
        rawHref.toLowerCase().startsWith('mailto:')
      ) {
        return
      }

      try {
        // Convertir rutas relativas en absolutas tomando targetUrl como origen
        const urlNormalizada = new URL(rawHref, base).href

        // Guardar solo si no existía ya esa URL exacta
        if (!enlacesMap.has(urlNormalizada)) {
          enlacesMap.set(urlNormalizada, {
            url: urlNormalizada,
            texto
          })
        }
      } catch {
        // Ignorar href con sintaxis de URL inválida para no interrumpir el proceso
      }
    })

    // Devolver la lista final ordenada alfabéticamente por URL
    return {
      ok: true,
      statusCode: response.status,
      enlaces: Array.from(enlacesMap.values()).sort((a, b) =>
        a.url.localeCompare(b.url)
      )
    }
  } catch (err: any) {
    // Distinguir si el fallo se debió a que se agotó el tiempo de espera (timeout)
    const esTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError'

    return {
      ok: false,
      statusCode: null,
      enlaces: [],
      error: esTimeout
        ? 'Tiempo de espera agotado al consultar la página'
        : (err?.message || 'Error de red al obtener la página')
    }
  }
}