import { db } from '../../../../prisma/db'
import { requireAuth } from '../../../utils/auth'

/* Manejador HTTP para DELETE /api/v1/fichas/:id.
   Aplica borrado lógico (soft delete): cambia el estado de la ficha a "eliminado"
   para mantener la trazabilidad y el histórico de revisiones en PostgreSQL. */
export default defineEventHandler(async (event) => {
  const authUser = requireAuth(event)

  const idParam = getRouterParam(event, 'id')
  const fichaId = Number(idParam)
  if (!idParam || !Number.isInteger(fichaId) || fichaId <= 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'El identificador de la ficha no es válido'
    })
  }

  const fichasCol = db.orm.public?.fichas
  if (!fichasCol) {
    throw createError({
      statusCode: 500,
      statusMessage: 'No se pudo acceder a la colección de fichas'
    })
  }

  // Comprueba que la ficha exista y no esté ya marcada como eliminada
  const fichaExistente = await fichasCol.where({ id: fichaId }).first()
  if (!fichaExistente || fichaExistente.estado === 'eliminado') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

  // Solo el propietario o un administrador pueden eliminar la ficha
  if (fichaExistente.usuario_id !== authUser.id && authUser.role !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'No tienes permiso para eliminar esta ficha'
    })
  }

  // Borrado lógico: actualiza el estado a "eliminado" sin destruir el registro
  await fichasCol
    .where({ id: fichaId })
    .update({ estado: 'eliminado' })

  return {
    deleted: true,
    id: fichaId,
    estado: 'eliminado'
  }
})