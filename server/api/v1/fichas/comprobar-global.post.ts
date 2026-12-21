import { db } from '../../../../prisma/db'
import { requireAuth } from '../../../utils/auth'
import { comprobarFichaRegistro, type EnlaceDiff } from '../../../utils/comprobarFicha'

type ResultadoLoteItem = {
  fichaId: number
  titulo: string
  ok: boolean
  estado: string
  error?: string
  cambios?: {
    hayCambios: boolean
    anadidos: EnlaceDiff[]
    eliminados: EnlaceDiff[]
  }
}

/* Comprueba en lote únicamente las fichas propias activas (estado !== 'eliminado') del usuario autenticado.
   Para el rol admin también se limita a sus propias fichas; las ajenas solo se comprueban una a una.
   No llama a comprobarFichaPorId porque el lote ya filtra las fichas propias activas en memoria
   y evita repetir consultas por id ni acoplar la comprobación masiva a reglas de acceso individual. */
export default defineEventHandler(async (event) => {
  const authUser = requireAuth(event)

  const fichasCol = db.orm.public?.fichas
  if (!fichasCol) {
    throw createError({
      statusCode: 500,
      statusMessage: 'No se pudo acceder a la colección de fichas'
    })
  }

  const propias = await fichasCol.where({ usuario_id: authUser.id }).all()
  const fichasObjetivo = propias.filter((f) => f.estado !== 'eliminado')

  const resultados: ResultadoLoteItem[] = []
  let okCount = 0
  let failCount = 0

  for (const ficha of fichasObjetivo) {
    try {
      const res = await comprobarFichaRegistro(ficha)
      if (res.ok) okCount++
      else failCount++

      resultados.push({
        fichaId: res.fichaId,
        titulo: res.titulo,
        ok: res.ok,
        estado: res.estado,
        ...(res.error ? { error: res.error } : {}),
        ...(res.cambios ? { cambios: res.cambios } : {})
      })
    } catch (err: any) {
      failCount++
      resultados.push({
        fichaId: ficha.id,
        titulo: ficha.titulo,
        ok: false,
        estado: ficha.estado,
        error: err?.data?.statusMessage || err?.message || 'Error al comprobar la ficha'
      })
    }
  }

  return {
    okCount,
    failCount,
    resultados
  }
})