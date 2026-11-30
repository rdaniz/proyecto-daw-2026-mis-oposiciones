import { db } from '../../../../prisma/db'
import { requireAuth } from '../../../utils/auth'

/* Manejador HTTP para GET /api/v1/fichas/:id.
   Devuelve el detalle de una ficha concreta si pertenece al usuario o si su rol es admin.
   Las fichas en estado "eliminado" solo son accesibles para el rol "admin". */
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

  const ficha = await fichasCol.where({ id: fichaId }).first()
  if (!ficha) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

  // Control de roles y propiedad
  if (ficha.usuario_id !== authUser.id && authUser.role !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'No tienes permiso para acceder a esta ficha'
    })
  }

  // Si la ficha está en estado "eliminado", solo el rol "admin" puede consultarla
  if (ficha.estado === 'eliminado' && authUser.role !== 'admin') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

  return {
    ficha
  }
})