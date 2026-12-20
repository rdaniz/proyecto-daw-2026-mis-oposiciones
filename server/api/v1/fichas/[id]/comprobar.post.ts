import { db } from '../../../../../prisma/db'
import { requireAuth } from '../../../../utils/auth'
import { extraerEnlacesUrl, type EnlaceExtraido } from '../../../../utils/scraper'
import { compararEnlaces } from '../../../../utils/compararEnlaces'

type RevisionRow = {
  id: number
  ficha_id: number
  links_json: unknown
  creacion_dt: Date | string
}

/* Obtener la última revisión registrada de una ficha, ordenando por fecha y desempatando por id. */
async function obtenerUltimaRevision(
  revisionesCol: NonNullable<typeof db.orm.public>['revisiones'],
  fichaId: number
): Promise<RevisionRow | undefined> {
  const rows = await revisionesCol.where({ ficha_id: fichaId }).all()
  if (!rows.length) return undefined

  return [...rows].sort((a, b) => {
    const diffTiempo = new Date(b.creacion_dt).getTime() - new Date(a.creacion_dt).getTime()
    return diffTiempo !== 0 ? diffTiempo : b.id - a.id
  })[0]
}

/* Guardar una nueva revisión y actualizar la fecha de comprobación (y el estado solo si no está eliminada). */
async function guardarRevisionYEstado(params: {
  fichaId: number
  estadoActual: string
  linksJson: Array<{ url: string; texto: string }> | []
  nuevoEstado: 'sin_cambios' | 'con_cambios' | 'error'
  fechaComprobacion: Date
}) {
  const fichasCol = db.orm.public!.fichas
  const revisionesCol = db.orm.public!.revisiones

  // Crear primero la revisión para disponer de su id antes de actualizar la ficha
  const revisionCreada = await revisionesCol.create({
    ficha_id: params.fichaId,
    links_json: params.linksJson
  })

  try {
    const datosActualizar =
      params.estadoActual === 'eliminado'
        ? { last_checked_at: params.fechaComprobacion }
        : {
            estado: params.nuevoEstado,
            last_checked_at: params.fechaComprobacion
          }

    const fichaActualizada = await fichasCol
      .where({ id: params.fichaId })
      .update(datosActualizar)

    return { revisionCreada, fichaActualizada }
  } catch (err) {
    // Revertir la revisión creada si falla la actualización de la ficha
    try {
      await revisionesCol.where({ id: revisionCreada.id }).delete()
    } catch {
      // Ignorar errores secundarios de limpieza para preservar el error original
    }
    throw err
  }
}

/* Comprobar una ficha: extraer sus enlaces actuales, compararlos con la última revisión y persistir el resultado. */
export default defineEventHandler(async (event) => {
  const authUser = requireAuth(event)

  // Validar el identificador numérico del parámetro de ruta
  const idParam = getRouterParam(event, 'id')
  const fichaId = Number(idParam)

  if (!idParam || !Number.isInteger(fichaId) || fichaId <= 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Identificador de ficha no válido'
    })
  }

  const fichasCol = db.orm.public?.fichas
  const revisionesCol = db.orm.public?.revisiones

  if (!fichasCol || !revisionesCol) {
    throw createError({
      statusCode: 500,
      statusMessage: 'No se pudo acceder a las colecciones de fichas o revisiones'
    })
  }

  // Buscar la ficha por id
  const ficha = await fichasCol
    .where({ id: fichaId })
    .first()

  if (!ficha) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

  // Ocultar fichas eliminadas a usuarios estándar (incluidas las ajenas) para no filtrar su existencia
  if (ficha.estado === 'eliminado' && authUser.role !== 'admin') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

  // Permitir la comprobación solo al propietario o a un administrador
  if (ficha.usuario_id !== authUser.id && authUser.role !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'No tienes permiso para comprobar esta ficha'
    })
  }

  // Consultar la revisión previa antes de raspar la URL y guardar la nueva
  const ultimaRevision = await obtenerUltimaRevision(revisionesCol, ficha.id)

  const resultado = await extraerEnlacesUrl(ficha.url)
  const fechaComprobacion = new Date()

  if (!resultado.ok) {
    const { revisionCreada, fichaActualizada } = await guardarRevisionYEstado({
      fichaId: ficha.id,
      estadoActual: ficha.estado,
      linksJson: [],
      nuevoEstado: 'error',
      fechaComprobacion
    })

    return {
      ok: false,
      estado: fichaActualizada?.estado ?? (ficha.estado === 'eliminado' ? 'eliminado' : 'error'),
      lastCheckedAt: fichaActualizada?.last_checked_at ?? fechaComprobacion,
      revisionId: revisionCreada.id,
      error: resultado.error ?? 'Error al comprobar la URL',
      totalEnlaces: 0
    }
  }

  // Normalizar links_json para admitir tanto un array directo como un objeto con `items`
  const rawLinks: unknown = ultimaRevision?.links_json
  const rawItems = (rawLinks as { items?: unknown } | null)?.items
  const enlacesAnteriores = Array.isArray(rawLinks)
    ? (rawLinks as EnlaceExtraido[])
    : Array.isArray(rawItems)
      ? (rawItems as EnlaceExtraido[])
      : []

  const comparacion = ultimaRevision
    ? compararEnlaces(enlacesAnteriores, resultado.enlaces)
    : { hayCambios: false, anadidos: [], eliminados: [] }

  const nuevoEstado = comparacion.hayCambios ? 'con_cambios' : 'sin_cambios'

  const linksJsonPayload = resultado.enlaces.map((enlace) => ({
    url: enlace.url,
    texto: enlace.texto
  }))

  const { revisionCreada, fichaActualizada } = await guardarRevisionYEstado({
    fichaId: ficha.id,
    estadoActual: ficha.estado,
    linksJson: linksJsonPayload,
    nuevoEstado,
    fechaComprobacion
  })

  return {
    ok: true,
    estado: fichaActualizada?.estado ?? (ficha.estado === 'eliminado' ? 'eliminado' : nuevoEstado),
    lastCheckedAt: fichaActualizada?.last_checked_at ?? fechaComprobacion,
    revisionId: revisionCreada.id,
    totalEnlaces: resultado.enlaces.length,
    cambios: {
      hayCambios: comparacion.hayCambios,
      anadidos: comparacion.anadidos,
      eliminados: comparacion.eliminados
    }
  }
})