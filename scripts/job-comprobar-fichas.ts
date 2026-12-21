import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { db } from '../prisma/db'
import { comprobarFichaRegistro } from '../server/utils/comprobarFicha'

const TAMANO_LOTE = 3
const PAUSA_ENTRE_LOTES_MS = 1500
const COOLDOWN_HORAS = 0

const LOG_DIR = path.resolve(process.cwd(), 'logs')
const LOG_FILE = path.join(LOG_DIR, 'job-comprobar-fichas.log')

// Formatea la fecha actual en hora de España (con offset) y añade la referencia UTC.
function timestamp(): string {
  const ahora = new Date()

  const localParts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(ahora)

  const tzName =
    new Intl.DateTimeFormat('es-ES', {
      timeZone: 'Europe/Madrid',
      timeZoneName: 'shortOffset',
    })
      .formatToParts(ahora)
      .find((p) => p.type === 'timeZoneName')?.value ?? ''

  const offset = tzName.replace('GMT', '') || '+01:00'
  const ms = String(ahora.getMilliseconds()).padStart(3, '0')
  const horaEs = `${localParts.replace(' ', 'T')}.${ms}${offset}`

  return `${horaEs} | UTC=${ahora.toISOString()}`
}

// Escribe una línea en el fichero de log y la muestra por consola según su nivel.
function registrarLog(nivel: 'INFO' | 'WARN' | 'ERROR', mensaje: string): void {
  fs.mkdirSync(LOG_DIR, { recursive: true })
  const linea = `[${timestamp()}] [${nivel}] ${mensaje}`
  fs.appendFileSync(LOG_FILE, `${linea}\n`, 'utf8')

  if (nivel === 'ERROR') {
    console.error(linea)
  } else {
    console.log(linea)
  }
}

// Espera el número de milisegundos indicado antes de continuar.
function dormir(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Divide el array recibido en bloques de tamaño fijo.
function dividirEnLotes<T>(items: T[], tamano: number): T[][] {
  const lotes: T[][] = []
  for (let i = 0; i < items.length; i += tamano) {
    lotes.push(items.slice(i, i + tamano))
  }
  return lotes
}

// Comprueba si la ficha sigue dentro de la ventana de espera tras su última revisión.
function estaEnCooldown(lastCheckedAt: Date | string | null): boolean {
  if (COOLDOWN_HORAS <= 0 || !lastCheckedAt) return false
  const ultimaFecha = new Date(lastCheckedAt).getTime()
  if (Number.isNaN(ultimaFecha)) return false
  const limiteMs = COOLDOWN_HORAS * 60 * 60 * 1000
  return Date.now() - ultimaFecha < limiteMs
}

// Cierra la conexión o el pool de base de datos si el cliente expone método de desconexión.
async function cerrarConexionDb(): Promise<void> {
  const candidato = db as unknown as {
    $disconnect?: () => Promise<void>
    orm?: { $disconnect?: () => Promise<void> }
    pool?: { end?: () => Promise<void> }
  }

  try {
    if (typeof candidato?.$disconnect === 'function') {
      await candidato.$disconnect()
    } else if (typeof candidato?.orm?.$disconnect === 'function') {
      await candidato.orm.$disconnect()
    } else if (typeof candidato?.pool?.end === 'function') {
      await candidato.pool.end()
    }
  } catch {
    // Ignora el fallo si la conexión ya se cerró.
  }
}

// Recorre las fichas activas por lotes, comprueba su estado y registra el resumen.
async function ejecutarJob(): Promise<number> {
  registrarLog('INFO', 'Inicio del job de comprobación global de fichas.')

  const fichasCol = db.orm.public?.fichas
  if (!fichasCol) {
    registrarLog('ERROR', 'No se pudo acceder a la colección de fichas en PostgreSQL.')
    return 1
  }

  const todasLasFichas = await fichasCol.all()
  const fichasActivas = todasLasFichas.filter((f) => f.estado !== 'eliminado')
  const fichasObjetivo = fichasActivas.filter((f) => !estaEnCooldown(f.last_checked_at))

  registrarLog(
    'INFO',
    `Fichas totales: ${todasLasFichas.length} | Activas: ${fichasActivas.length} | A comprobar: ${fichasObjetivo.length}`
  )

  if (fichasObjetivo.length === 0) {
    registrarLog('INFO', 'No hay fichas pendientes de comprobación. Fin del job.')
    return 0
  }

  const lotes = dividirEnLotes(fichasObjetivo, TAMANO_LOTE)
  let okCount = 0
  let errorScrapeCount = 0
  let falloExcepcionCount = 0

  for (let i = 0; i < lotes.length; i += 1) {
    const lote = lotes[i]
    registrarLog('INFO', `Procesando lote ${i + 1}/${lotes.length} (${lote.length} fichas).`)

    // Comprueba las fichas del lote en paralelo.
    await Promise.all(
      lote.map(async (ficha) => {
        try {
          const res = await comprobarFichaRegistro(ficha)
          if (res.ok) {
            okCount += 1
            const delta = res.cambios
              ? ` (+${res.cambios.anadidos.length}/-${res.cambios.eliminados.length})`
              : ''
            registrarLog(
              'INFO',
              `Ficha #${ficha.id} (${ficha.url}) -> OK, estado=${res.estado}, enlaces=${res.totalEnlaces}${delta}`
            )
          } else {
            errorScrapeCount += 1
            registrarLog(
              'WARN',
              `Ficha #${ficha.id} (${ficha.url}) -> ERROR controlado: ${res.error ?? 'sin detalle'}`
            )
          }
        } catch (err: unknown) {
          falloExcepcionCount += 1
          const e = err as { data?: { statusMessage?: string }; message?: string }
          const detalle = e?.data?.statusMessage || e?.message || String(err)
          registrarLog('ERROR', `Ficha #${ficha.id} (${ficha.url}) -> EXCEPCIÓN: ${detalle}`)
        }
      })
    )

    // Aplica una pausa entre lotes para no saturar los portales externos.
    if (i < lotes.length - 1 && PAUSA_ENTRE_LOTES_MS > 0) {
      await dormir(PAUSA_ENTRE_LOTES_MS)
    }
  }

  registrarLog(
    'INFO',
    `Resumen: ok=${okCount}, error_scrape=${errorScrapeCount}, excepciones=${falloExcepcionCount}`
  )

  // Devuelve 1 si hubo excepciones no controladas; en caso contrario, 0.
  return falloExcepcionCount > 0 ? 1 : 0
}

// Ejecuta el job, cierra la base de datos y finaliza con el código correspondiente.
ejecutarJob()
  .then(async (exitCode: number) => {
    await cerrarConexionDb()
    process.exit(exitCode)
  })
  .catch(async (err: unknown) => {
    const e = err as { stack?: string; message?: string }
    registrarLog('ERROR', `Fallo crítico del job: ${e?.stack || e?.message || String(err)}`)
    await cerrarConexionDb()
    process.exit(1)
  })