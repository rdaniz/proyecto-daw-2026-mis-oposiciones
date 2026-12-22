import { db } from '../../../../prisma/db'
import { requireAuth } from '../../../utils/auth'

interface UsuarioResumen {
  id: number
  nombre: string
  apellido_1: string
  email: string
}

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
    // Obtener todas las fichas y preparar el mapa de usuarios sin exponer contraseñas.
    const fichas = await fichasCol.all()
    const usuariosCol = db.orm.public?.usuarios

    const usuariosPorId = new Map<number, UsuarioResumen>()
    if (usuariosCol && fichas.length > 0) {
      // Recoger los IDs de usuario únicos presentes en el listado.
      const idsUnicos = new Set(
        fichas.map((f) => f.usuario_id).filter((id): id is number => id != null)
      )
      const usuarios = await usuariosCol.all()

      // Indexar solo los campos necesarios de los usuarios relacionados.
      for (const u of usuarios) {
        if (!idsUnicos.has(u.id)) continue
        usuariosPorId.set(u.id, {
          id: u.id,
          nombre: u.nombre,
          apellido_1: u.apellido_1,
          email: u.email
        })
      }
    }

    // Adjuntar datos del usuario y ordenar por usuario_id ascendente e id descendente.
    const fichasEnriquecidas = fichas
      .map((ficha) => {
        const usuario = usuariosPorId.get(ficha.usuario_id) ?? null
        const usuarioNombre = usuario
          ? [usuario.nombre, usuario.apellido_1]
              .map((p) => p?.trim())
              .filter(Boolean)
              .join(' ')
          : null

        return {
          ...ficha,
          usuario,
          usuario_nombre: usuarioNombre
        }
      })
      .sort((a, b) => {
        if (a.usuario_id !== b.usuario_id) {
          return a.usuario_id - b.usuario_id
        }
        return b.id - a.id
      })

    return { fichas: fichasEnriquecidas }
  }

  // Filtrar fichas activas del usuario y ordenarlas por id descendente.
  const misFichas = await fichasCol.where({ usuario_id: authUser.id }).all()
  const fichasActivas = misFichas
    .filter((f) => f.estado !== 'eliminado')
    .sort((a, b) => b.id - a.id)

  return {
    fichas: fichasActivas
  }
})