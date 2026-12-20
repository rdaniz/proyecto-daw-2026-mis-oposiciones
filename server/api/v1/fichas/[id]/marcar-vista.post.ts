import { db } from '../../../../../prisma/db'
import { requireAuth } from '../../../../utils/auth'

/* Marca una ficha como vista cambiando su estado a sin_cambios sin crear revisiones. */
export default defineEventHandler(async (event) => {
  // Verifica la sesión mediante JWT y extrae id y rol del usuario.
  const authUser = requireAuth(event)

  // Valida el identificador numérico del parámetro de ruta.
  const idParam = getRouterParam(event, 'id')
  const fichaId = Number(idParam)

  if (!idParam || !Number.isInteger(fichaId) || fichaId <= 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Identificador de ficha no válido'
    })
  }

  const fichasCol = db.orm.public?.fichas
  if (!fichasCol) {
    throw createError({
      statusCode: 500,
      statusMessage: 'No se pudo acceder a la colección de fichas'
    })
  }

  // Busca la ficha solicitada por identificador.
  const ficha = await fichasCol.where({ id: fichaId }).first()
  if (!ficha) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

  // Oculta fichas eliminadas a usuarios estándar para no filtrar su existencia.
  if (ficha.estado === 'eliminado' && authUser.role !== 'admin') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

  // Autoriza la acción solo al propietario o a un administrador.
  if (ficha.usuario_id !== authUser.id && authUser.role !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'No tienes permiso para actualizar esta ficha'
    })
  }

  // Actualiza únicamente el estado a sin_cambios sin modificar last_checked_at.
  const fichaActualizada = await fichasCol
    .where({ id: fichaId })
    .update({ estado: 'sin_cambios' })

  const filaActualizada = Array.isArray(fichaActualizada)
    ? fichaActualizada[0]
    : fichaActualizada

  const fichaFinal = filaActualizada ?? (await fichasCol.where({ id: fichaId }).first())

  return {
    ok: true,
    id: fichaId,
    estado: fichaFinal?.estado ?? 'sin_cambios',
    ficha: fichaFinal
  }
})