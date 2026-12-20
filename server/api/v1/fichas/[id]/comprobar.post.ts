import { requireAuth } from '../../../../utils/auth'
import { comprobarFichaPorId } from '../../../../utils/comprobarFicha'

/* Comprueba una ficha: valida el identificador, delega en comprobarFichaPorId y devuelve el resultado. */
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

  // Ejecuta la comprobación compartida para evitar duplicar scraping, diff y persistencia.
  const resultado = await comprobarFichaPorId(fichaId, authUser)

  // Construye la respuesta HTTP conservando el contrato esperado por el cliente.
  return {
    ok: resultado.ok,
    estado: resultado.estado,
    lastCheckedAt: resultado.lastCheckedAt,
    revisionId: resultado.revisionId,
    totalEnlaces: resultado.totalEnlaces,
    ...(resultado.error ? { error: resultado.error } : {}),
    ...(resultado.cambios ? { cambios: resultado.cambios } : {})
  }
})