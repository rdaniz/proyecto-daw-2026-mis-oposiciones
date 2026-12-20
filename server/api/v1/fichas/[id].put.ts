import { db } from '../../../../prisma/db'
import { requireAuth } from '../../../utils/auth'

/* Manejador HTTP para PUT /api/v1/fichas/:id.
   Actualiza título, URL o descripción de una ficha tras validar datos y permisos.
   Las fichas en estado "eliminado" no pueden ser editadas por usuarios estándar. */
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

  const body = await readBody(event)
  const { titulo, url, descripcion } = body || {}

  if (!titulo || !String(titulo).trim() || !url || !String(url).trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Debes indicar el título y la URL de la convocatoria'
    })
  }

  const tituloLimpio = String(titulo).trim()
  const urlLimpia = String(url).trim()
  const descripcionLimpia = descripcion && String(descripcion).trim()
    ? String(descripcion).trim()
    : null

  // Validar que la URL comience por http:// o https://
  if (!/^https?:\/\//i.test(urlLimpia)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'La URL debe comenzar por http:// o https://'
    })
  }

  const fichasCol = db.orm.public?.fichas
  if (!fichasCol) {
    throw createError({
      statusCode: 500,
      statusMessage: 'No se pudo acceder a la colección de fichas'
    })
  }

  const fichaExistente = await fichasCol.where({ id: fichaId }).first()
  if (!fichaExistente) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

  // Solo el propietario o un administrador pueden editar la ficha
  if (fichaExistente.usuario_id !== authUser.id && authUser.role !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'No tienes permiso para modificar esta ficha'
    })
  }

  // Si está en estado "eliminado", solo el administrador puede modificarla
  if (fichaExistente.estado === 'eliminado' && authUser.role !== 'admin') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Ficha no encontrada'
    })
  }

const fichaActualizada = await fichasCol
    .where({ id: fichaId })
    .update({
      titulo: tituloLimpio,
      url: urlLimpia,
      descripcion: descripcionLimpia
    })

  // Normaliza el resultado de update() por si el adaptador del ORM devuelve un array
  // o undefined en lugar del objeto directo, asegurando siempre un objeto de ficha válido.
  const filaActualizada = Array.isArray(fichaActualizada)
    ? fichaActualizada[0]
    : fichaActualizada

  const fichaFinal = filaActualizada ?? (await fichasCol.where({ id: fichaId }).first())

  return {
    ficha: fichaFinal
  }
})