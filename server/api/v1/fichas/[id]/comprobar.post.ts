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

async function obtenerUltimaRevision(
  revisionesCol: NonNullable<typeof db.orm.public>['revisiones'],
  fichaId: number
): Promise<RevisionRow | undefined> {
  const baseQuery = revisionesCol.where({ ficha_id: fichaId })

  // Intenta ordenar y limitar a 1 fila en PostgreSQL antes de recurrir a .all()
  const queryConOrden = baseQuery as unknown as {
    orderBy?: (fn: (r: Record<string, { desc?: () => unknown } | undefined>) => unknown) => {
      limit?: (n: number) => Promise<RevisionRow[]>
      first?: () => Promise<RevisionRow | null | undefined>
    }
  }

  if (typeof queryConOrden.orderBy === 'function') {
    try {
      const ordered = queryConOrden.orderBy((r) => r.creacion_dt?.desc?.())
      if (typeof ordered.limit === 'function') {
        const rows = await ordered.limit(1)
        return rows[0]
      }
      if (typeof ordered.first === 'function') {
        const row = await ordered.first()
        return row ?? undefined
      }
    } catch {
      // Respaldo si el callback de ordenación no coincide en runtime
    }
  }

  const rows = await baseQuery.all()
  return [...rows].sort(
    (a, b) => new Date(b.creacion_dt).getTime() - new Date(a.creacion_dt).getTime()
  )[0]
}

async function guardarRevisionYEstado(params: {
  fichaId: number
  linksJson: Array<{ url: string; texto: string }> | []
  nuevoEstado: 'sin_cambios' | 'con_cambios' | 'error'
  fechaComprobacion: Date
}) {
  const fichasCol = db.orm.public!.fichas
  const revisionesCol = db.orm.public!.revisiones

  const revisionCreada = await revisionesCol.create({
    ficha_id: params.fichaId,
    links_json: params.linksJson
  })

  try {
    const fichaActualizada = await fichasCol
      .where({ id: params.fichaId })
      .update({
        estado: params.nuevoEstado,
        last_checked_at: params.fechaComprobacion
      })

    return { revisionCreada, fichaActualizada }
  } catch (err) {
    // Compensación: elimina la revisión recién creada si falla la actualización de la ficha
    try {
      await revisionesCol.where({ id: revisionCreada.id }).delete()
    } catch {
      // Evita ocultar el error original si la limpieza también falla
    }
    throw err
  }
}

/* Manejador HTTP para POST /api/v1/fichas/[id]/comprobar.
   Extrae los enlaces de una ficha, los compara con la última revisión y actualiza su estado. */
export default defineEventHandler(async (event) => {
  const authUser = requireAuth(event)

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

  const ficha = await fichasCol
    .where({
      id: fichaId,
      usuario_id: authUser.id
    })
    .first()

  if (!ficha || ficha.estado === 'eliminado') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

  const ultimaRevision = await obtenerUltimaRevision(revisionesCol, ficha.id)

  const resultado = await extraerEnlacesUrl(ficha.url)
  const fechaComprobacion = new Date()

  if (!resultado.ok) {
    const { revisionCreada, fichaActualizada } = await guardarRevisionYEstado({
      fichaId: ficha.id,
      linksJson: [],
      nuevoEstado: 'error',
      fechaComprobacion
    })

    return {
      ok: false,
      estado: fichaActualizada?.estado ?? 'error',
      lastCheckedAt: fichaActualizada?.last_checked_at ?? fechaComprobacion,
      revisionId: revisionCreada.id,
      error: resultado.error ?? 'Error al comprobar la URL',
      totalEnlaces: 0
    }
  }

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
    linksJson: linksJsonPayload,
    nuevoEstado,
    fechaComprobacion
  })

  return {
    ok: true,
    estado: fichaActualizada?.estado ?? nuevoEstado,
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