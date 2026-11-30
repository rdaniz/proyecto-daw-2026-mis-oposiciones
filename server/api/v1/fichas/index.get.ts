import { db } from '../../../../prisma/db'
import { requireAuth } from '../../../utils/auth'

/* defineEventHandler crea el manejador HTTP para GET /api/v1/fichas.
   Si el usuario tiene rol "admin", devuelve todas las fichas (incluidas las eliminadas).
   Si tiene rol "user", devuelve únicamente sus fichas activas (estado !== "eliminado"). */
export default defineEventHandler(async (event) => {
  const authUser = requireAuth(event)

  const fichasCol = db.orm.public?.fichas
  if (!fichasCol) {
    throw createError({
      statusCode: 500,
      statusMessage: 'No se pudo acceder a la colección de fichas'
    })
  }

  // Control de roles:
  // - "admin": supervisión global (ve todas las fichas, incluidas las marcadas como "eliminado").
  // - "user": acceso exclusivo a sus fichas activas (oculta las eliminadas).
  if (authUser.role === 'admin') {
    const fichas = await fichasCol.all()
    return { fichas }
  }

  const misFichas = await fichasCol.where({ usuario_id: authUser.id }).all()
  const fichasActivas = misFichas.filter((f) => f.estado !== 'eliminado')

  return {
    fichas: fichasActivas
  }
})