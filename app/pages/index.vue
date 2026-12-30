<script setup lang="ts">
interface UsuarioResumen {
  id: number
  nombre: string
  apellido_1: string
  email: string
}

interface Ficha {
  id: number
  usuario_id: number
  titulo: string
  url: string
  descripcion: string | null
  estado: string
  last_checked_at: string | null
  creacion_dt: string
  usuario?: UsuarioResumen | null
  usuario_nombre?: string | null
}

interface UsuarioSesion {
  id: number
  email: string
  nombre: string
  apellido_1: string
  apellido_2: string | null
  role: string
}

interface ResultadoFichaGlobal {
  fichaId: number
  titulo: string
  ok: boolean
  estado: string
  error?: string
  cambios?: {
    hayCambios: boolean
    anadidos: Array<{ url: string; texto: string }>
    eliminados: Array<{ url: string; texto: string }>
  }
}

interface RespuestaComprobarGlobal {
  okCount: number
  failCount: number
  resultados: ResultadoFichaGlobal[]
}

interface RespuestaComprobarFicha {
  ok: boolean
  estado: string
  lastCheckedAt: string | null
  revisionId: number
  totalEnlaces: number
  error?: string
  cambios?: {
    hayCambios: boolean
    anadidos: Array<{ url: string; texto: string }>
    eliminados: Array<{ url: string; texto: string }>
  }
}

interface RespuestaMarcarVista {
  ok: boolean
  id: number
  estado: string
  ficha?: Ficha
}

type FiltroEstado = 'todas' | 'con_cambios' | 'sin_cambios' | 'error' | 'eliminado'

const token = ref<string | null>(null)
const user = ref<UsuarioSesion | null>(null)
const fichas = ref<Ficha[]>([])
const loading = ref(false)
const errorMsg = ref('')
const statusMsg = ref('')

const filtroActivo = ref<FiltroEstado>('todas')
const mostrarFormulario = ref(false)

const comprobandoGlobal = ref(false)
const comprobandoId = ref<number | null>(null)
const marcandoVistaId = ref<number | null>(null)

// Para DESARROLLO - Depuración del desglose por ficha.
const resultadosGlobal = ref<ResultadoFichaGlobal[]>([])

const editId = ref<number | null>(null)
const titulo = ref('')
const url = ref('')
const descripcion = ref('')

const fichaAEliminar = ref<Ficha | null>(null)

const esAdmin = computed(() => user.value?.role === 'admin')

const hayOperacionActiva = computed(
  () => comprobandoGlobal.value || comprobandoId.value !== null || marcandoVistaId.value !== null
)

function ordenarFichas(lista: Ficha[]): Ficha[] {
  const copia = [...lista]
  if (esAdmin.value) {
    return copia.sort((a, b) => {
      if (a.usuario_id !== b.usuario_id) {
        return a.usuario_id - b.usuario_id
      }
      return b.id - a.id
    })
  }
  return copia.sort((a, b) => b.id - a.id)
}

// Construir el nombre visible del propietario priorizando `usuario` y usando `usuario_nombre` como respaldo.
function obtenerNombreUsuarioFicha(ficha: Ficha): string | null {
  if (ficha.usuario) {
    const nombreCompleto = [ficha.usuario.nombre, ficha.usuario.apellido_1]
      .map((p) => p?.trim())
      .filter((p): p is string => Boolean(p))
      .join(' ')
    if (nombreCompleto) return nombreCompleto
    if (ficha.usuario.email) return ficha.usuario.email
  }
  if (ficha.usuario_nombre?.trim()) {
    return ficha.usuario_nombre.trim()
  }
  return null
}

// Para admin, "Todas" incluye también las fichas eliminadas; para user, todas las fichas son propias.
const fichasVisiblesBase = computed(() => ordenarFichas(fichas.value))

const contadores = computed(() => ({
  todas: fichasVisiblesBase.value.length,
  con_cambios: fichasVisiblesBase.value.filter((f) => f.estado === 'con_cambios').length,
  sin_cambios: fichasVisiblesBase.value.filter((f) => f.estado === 'sin_cambios').length,
  error: fichasVisiblesBase.value.filter((f) => f.estado === 'error').length,
  eliminado: fichasVisiblesBase.value.filter((f) => f.estado === 'eliminado').length
}))

const fichasFiltradas = computed(() => {
  if (filtroActivo.value === 'eliminado') {
    return fichasVisiblesBase.value.filter((f) => f.estado === 'eliminado')
  }
  if (filtroActivo.value === 'todas') {
    return fichasVisiblesBase.value
  }
  return fichasVisiblesBase.value.filter((f) => f.estado === filtroActivo.value)
})

const ultimaRevisionTexto = computed(() => {
  const fechas = fichas.value
    .map((f) => f.last_checked_at)
    .filter((d): d is string => Boolean(d))
    .map((d) => new Date(d).getTime())
    .filter((t) => !Number.isNaN(t))

  if (!fechas.length) return 'Pendiente'
  const maxTs = Math.max(...fechas)
  return formatearFechaCorta(new Date(maxTs).toISOString())
})

function formatearFechaCorta(iso: string | null): string {
  if (!iso) return 'Pendiente'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso

  const ahora = new Date()
  const mismaFecha =
    date.getFullYear() === ahora.getFullYear() &&
    date.getMonth() === ahora.getMonth() &&
    date.getDate() === ahora.getDate()

  const hora = date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  if (mismaFecha) return `hoy, ${hora}`
  return `${date.toLocaleDateString('es-ES')}, ${hora}`
}

function getAuthHeaders(): Record<string, string> {
  if (!token.value) return {}
  return {
    Authorization: `Bearer ${token.value}`
  }
}

function puedeMarcarVista(ficha: Ficha): boolean {
  if (!user.value || ficha.estado === 'eliminado') return false
  return user.value.role === 'admin' || ficha.usuario_id === user.value.id
}

async function cargarFichas() {
  if (!token.value) return

  errorMsg.value = ''
  loading.value = true

  try {
    const res = await $fetch<{ fichas: Ficha[] }>('/api/v1/fichas', {
      headers: getAuthHeaders()
    })
    fichas.value = res.fichas
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'No se pudieron cargar las fichas'
    if (err?.statusCode === 401) {
      cerrarSesion()
    }
  } finally {
    loading.value = false
  }
}

async function marcarFichaComoVista(ficha: Ficha, silencioso = false) {
  if (!token.value || !puedeMarcarVista(ficha)) return
  if (!silencioso && hayOperacionActiva.value) return

  if (!silencioso) {
    errorMsg.value = ''
    statusMsg.value = ''
  }

  marcandoVistaId.value = ficha.id

  try {
    const res = await $fetch<RespuestaMarcarVista>(`/api/v1/fichas/${ficha.id}/marcar-vista`, {
      method: 'POST',
      headers: getAuthHeaders()
    })

    fichas.value = fichas.value.map((item) =>
      item.id === ficha.id ? { ...item, estado: res.estado } : item
    )

    if (!silencioso) {
      statusMsg.value = `Ficha "${ficha.titulo}" marcada como vista (sin cambios).`
    }
  } catch (err: any) {
    if (!silencioso) {
      errorMsg.value =
        err?.data?.statusMessage ||
        err?.message ||
        `Error al marcar como vista la ficha "${ficha.titulo}"`
    }
    if (err?.statusCode === 401) {
      cerrarSesion()
    }
  } finally {
    marcandoVistaId.value = null
  }
}

function manejarClickEnlace(ficha: Ficha) {
  if (ficha.estado !== 'con_cambios' || !puedeMarcarVista(ficha)) return
  void marcarFichaComoVista(ficha, true)
}

async function comprobarFicha(ficha: Ficha) {
  if (!token.value || hayOperacionActiva.value || ficha.estado === 'eliminado') return

  errorMsg.value = ''
  statusMsg.value = ''
  comprobandoId.value = ficha.id

  try {
    const res = await $fetch<RespuestaComprobarFicha>(`/api/v1/fichas/${ficha.id}/comprobar`, {
      method: 'POST',
      headers: getAuthHeaders()
    })

    resultadosGlobal.value = [
      {
        fichaId: ficha.id,
        titulo: ficha.titulo,
        ok: res.ok,
        estado: res.estado,
        ...(res.error ? { error: res.error } : {}),
        ...(res.cambios ? { cambios: res.cambios } : {})
      }
    ]

    await cargarFichas()

    if (res.ok) {
      statusMsg.value =
        `Ficha "${ficha.titulo}" comprobada: estado ${res.estado} (${res.totalEnlaces} enlaces).`
    } else {
      errorMsg.value = res.error || `Error al comprobar la ficha "${ficha.titulo}".`
    }
  } catch (err: any) {
    errorMsg.value =
      err?.data?.statusMessage || err?.message || `Error al comprobar la ficha "${ficha.titulo}"`
    if (err?.statusCode === 401) {
      cerrarSesion()
    }
  } finally {
    comprobandoId.value = null
  }
}

async function comprobarGlobal() {
  if (!token.value || user.value?.role !== 'user' || hayOperacionActiva.value) return

  errorMsg.value = ''
  statusMsg.value = ''
  resultadosGlobal.value = []
  comprobandoGlobal.value = true

  try {
    const res = await $fetch<RespuestaComprobarGlobal>('/api/v1/fichas/comprobar-global', {
      method: 'POST',
      headers: getAuthHeaders()
    })

    resultadosGlobal.value = res.resultados ?? []
    await cargarFichas()

    statusMsg.value =
      `Comprobación global finalizada: ${res.okCount} correctas, ${res.failCount} con error.`
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'Error al comprobar las fichas'
    if (err?.statusCode === 401) {
      cerrarSesion()
    }
  } finally {
    comprobandoGlobal.value = false
  }
}

function abrirNuevaFicha() {
  statusMsg.value = ''
  errorMsg.value = ''
  editId.value = null
  titulo.value = ''
  url.value = ''
  descripcion.value = ''
  mostrarFormulario.value = true
}

function resetFormulario() {
  editId.value = null
  titulo.value = ''
  url.value = ''
  descripcion.value = ''
  mostrarFormulario.value = false
}

function iniciarEdicion(ficha: Ficha) {
  statusMsg.value = ''
  errorMsg.value = ''
  editId.value = ficha.id
  titulo.value = ficha.titulo
  url.value = ficha.url
  descripcion.value = ficha.descripcion || ''
  mostrarFormulario.value = true
}

async function guardarFicha() {
  if (!token.value) return

  errorMsg.value = ''
  statusMsg.value = ''

  try {
    if (editId.value !== null) {
      const tituloActualizado = titulo.value.trim()
      await $fetch(`/api/v1/fichas/${editId.value}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: {
          titulo: titulo.value,
          url: url.value,
          descripcion: descripcion.value || null
        }
      })
      statusMsg.value = `Ficha "${tituloActualizado}" actualizada correctamente.`
    } else {
      await $fetch('/api/v1/fichas', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: {
          titulo: titulo.value,
          url: url.value,
          descripcion: descripcion.value || null
        }
      })
      statusMsg.value = 'Ficha creada correctamente.'
    }

    resetFormulario()
    await cargarFichas()
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'Error al guardar la ficha'
    if (err?.statusCode === 401) {
      cerrarSesion()
    }
  }
}

function solicitarBorrado(ficha: Ficha) {
  statusMsg.value = ''
  errorMsg.value = ''
  fichaAEliminar.value = ficha
}

function cancelarBorrado() {
  fichaAEliminar.value = null
}

async function confirmarBorrado() {
  if (!token.value || !fichaAEliminar.value) return

  const fichaObjetivo = fichaAEliminar.value
  const id = fichaObjetivo.id
  errorMsg.value = ''
  statusMsg.value = ''

  try {
    await $fetch(`/api/v1/fichas/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    })
    statusMsg.value = `Ficha "${fichaObjetivo.titulo}" eliminada.`
    if (editId.value === id) {
      resetFormulario()
    }
    fichaAEliminar.value = null
    await cargarFichas()
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'Error al eliminar la ficha'
    if (err?.statusCode === 401) {
      fichaAEliminar.value = null
      cerrarSesion()
    }
  }
}

function cerrarSesion() {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  token.value = null
  user.value = null
  fichas.value = []
  resultadosGlobal.value = []
  comprobandoGlobal.value = false
  comprobandoId.value = null
  marcandoVistaId.value = null
  mostrarFormulario.value = false
  if (import.meta.client) {
    window.dispatchEvent(new Event('auth-changed'))
  }
}

onMounted(() => {
  const savedToken = localStorage.getItem('token')
  const savedUser = localStorage.getItem('user')

  if (savedToken) {
    token.value = savedToken
    if (savedUser) {
      try {
        user.value = JSON.parse(savedUser)
      } catch {
        user.value = null
      }
    }
    cargarFichas()
  }
})
</script>

<template>
  <div class="max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 flex-1">
    <!-- Sin sesión iniciada -->
    <div
      v-if="!token"
      class="max-w-md mx-auto mt-10 bg-white rounded-2xl border border-gray-100 shadow-[0_10px_30px_rgba(15,23,42,0.06)] p-8 text-center"
    >
      <h1 class="text-2xl font-bold text-[#0F172A]">Gestión de fichas de seguimiento</h1>
      <p class="mt-2 text-sm text-gray-500">No has iniciado sesión.</p>
      <NuxtLink
        to="/login"
        class="mt-6 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#1E63F0] hover:bg-[#1552D1] text-white text-sm font-semibold transition-colors"
      >
        Ir a iniciar sesión o registrarse
      </NuxtLink>
    </div>

    <!-- Vista de formulario (alta / edición) -->
    <section v-else-if="mostrarFormulario" class="max-w-2xl mx-auto">
      <button
        type="button"
        class="text-sm font-medium text-[#1E63F0] hover:underline mb-4 inline-flex items-center gap-1 cursor-pointer"
        @click="resetFormulario"
      >
        ← Volver a mis fichas
      </button>

      <h1 class="text-3xl font-bold tracking-tight text-[#0F172A] mb-6">
        {{ editId !== null ? `Editar ficha: ${titulo || 'sin título'}` : 'Ficha de seguimiento' }}
      </h1>

      <div class="bg-white rounded-2xl border border-gray-100 shadow-[0_10px_30px_rgba(15,23,42,0.06)] p-6 sm:p-9">
        <form class="space-y-5" @submit.prevent="guardarFicha">
          <div>
            <label for="ficha-titulo" class="block text-sm font-medium text-gray-700 mb-1.5">
              Título <span class="text-red-500">*</span>
            </label>
            <input
              id="ficha-titulo"
              v-model="titulo"
              type="text"
              required
              placeholder="Ej. DGA - Técnico en informática"
              class="w-full px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0]"
            >
          </div>

          <div>
            <label for="ficha-url" class="block text-sm font-medium text-gray-700 mb-1.5">
              URL <span class="text-red-500">*</span>
            </label>
            <input
              id="ficha-url"
              v-model="url"
              type="url"
              required
              placeholder="https://www.ejemplo.es/convocatoria"
              class="w-full px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0]"
            >
          </div>

          <div>
            <label for="ficha-descripcion" class="block text-sm font-medium text-gray-700 mb-1.5">
              Descripción
            </label>
            <textarea
              id="ficha-descripcion"
              v-model="descripcion"
              rows="4"
              placeholder="Describe la convocatoria y lo que quieres seguir."
              class="w-full px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0]"
            />
          </div>

          <p
            v-if="errorMsg"
            role="alert"
            class="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
          >
            {{ errorMsg }}
          </p>

          <div class="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              :disabled="hayOperacionActiva"
              class="px-5 py-2.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-sm font-medium text-gray-700 transition-colors cursor-pointer"
              @click="resetFormulario"
            >
              Cancelar
            </button>
            <button
              type="submit"
              :disabled="hayOperacionActiva"
              class="px-5 py-2.5 rounded-lg bg-[#1E63F0] hover:bg-[#1552D1] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {{ editId !== null ? 'Guardar cambios' : 'Guardar ficha' }}
            </button>
          </div>
        </form>
      </div>
    </section>

    <!-- Listado principal de fichas -->
    <div v-else>
      <!-- Cabecera de página y acciones principales -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 class="text-2xl sm:text-[32px] font-bold tracking-tight text-[#0F172A]">
            {{ esAdmin ? 'Supervisión de Fichas' : 'Mis Fichas de Seguimiento' }}
          </h1>
          <p v-if="esAdmin" class="text-xs text-gray-500 mt-1">
            Vista de administrador: acceso global a fichas de usuarios y registros eliminados.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <button
            v-if="!esAdmin"
            type="button"
            :disabled="loading || hayOperacionActiva || fichas.length === 0"
            class="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E63F0] hover:bg-[#1552D1] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            @click="comprobarGlobal"
          >
            <svg
              class="w-4 h-4 shrink-0"
              :class="{ 'animate-spin': comprobandoGlobal }"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span>{{ comprobandoGlobal ? 'Comprobando...' : 'Comprobar fichas' }}</span>
          </button>

          <button
            type="button"
            :disabled="loading || hayOperacionActiva"
            class="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E63F0] hover:bg-[#1552D1] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            @click="abrirNuevaFicha"
          >
            <svg
              class="w-4 h-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span>Añadir nueva ficha</span>
          </button>
        </div>
      </div>

      <!-- Pestañas de filtro y última revisión -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer"
            :class="
              filtroActivo === 'todas'
                ? 'bg-white text-gray-900 border border-gray-200 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-white/60'
            "
            @click="filtroActivo = 'todas'"
          >
            <span>Todas</span>
            <span class="px-1.5 py-0.5 text-xs rounded bg-gray-100 text-gray-700">{{ contadores.todas }}</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer"
            :class="
              filtroActivo === 'con_cambios'
                ? 'bg-white text-gray-900 border border-gray-200 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-white/60'
            "
            @click="filtroActivo = 'con_cambios'"
          >
            <span>Con cambios</span>
            <span class="px-1.5 py-0.5 text-xs rounded bg-emerald-50 text-emerald-700">{{ contadores.con_cambios }}</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer"
            :class="
              filtroActivo === 'sin_cambios'
                ? 'bg-white text-gray-900 border border-gray-200 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-white/60'
            "
            @click="filtroActivo = 'sin_cambios'"
          >
            <span>Sin cambios</span>
            <span class="px-1.5 py-0.5 text-xs rounded bg-gray-100 text-gray-700">{{ contadores.sin_cambios }}</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer"
            :class="
              filtroActivo === 'error'
                ? 'bg-white text-gray-900 border border-gray-200 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-white/60'
            "
            @click="filtroActivo = 'error'"
          >
            <span>Errores</span>
            <span class="px-1.5 py-0.5 text-xs rounded bg-red-50 text-red-700">{{ contadores.error }}</span>
          </button>

          <button
            v-if="esAdmin"
            type="button"
            class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer"
            :class="
              filtroActivo === 'eliminado'
                ? 'bg-white text-gray-900 border border-gray-200 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-white/60'
            "
            @click="filtroActivo = 'eliminado'"
          >
            <span>Eliminadas</span>
            <span class="px-1.5 py-0.5 text-xs rounded bg-amber-50 text-amber-800">{{ contadores.eliminado }}</span>
          </button>
        </div>

        <p class="text-xs text-gray-500">
          Última revisión: {{ ultimaRevisionTexto }}
        </p>
      </div>

      <!-- Mensajes de estado y error -->
      <p
        v-if="statusMsg"
        role="status"
        class="mb-4 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5"
      >
        {{ statusMsg }}
      </p>
      <p
        v-if="errorMsg"
        role="alert"
        class="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5"
      >
        {{ errorMsg }}
      </p>

      <!-- Para DESARROLLO - Detalle de última comprobación oculto en interfaz final.
           Descomentar si se necesita depurar el diff (+anadidos / -eliminados) de cada ficha.
      <section
        v-if="resultadosGlobal.length > 0"
        class="mb-6 bg-white rounded-xl border border-gray-200 p-4"
      >
        <div class="flex items-center justify-between gap-2 mb-2">
          <h2 class="text-sm font-semibold text-gray-900">Detalle de la última comprobación</h2>
          <button
            type="button"
            class="text-xs font-medium text-[#1E63F0] hover:underline cursor-pointer"
            @click="resultadosGlobal = []"
          >
            Ocultar detalle
          </button>
        </div>
        <ul class="space-y-1 text-sm text-gray-700">
          <li v-for="item in resultadosGlobal" :key="item.fichaId">
            <strong>{{ item.titulo }}</strong>:
            <span>{{ item.ok ? 'OK' : 'ERROR' }}</span>
            <span> (estado: {{ item.estado }})</span>
            <span v-if="item.cambios">
              — +{{ item.cambios.anadidos.length }} / -{{ item.cambios.eliminados.length }} enlaces
            </span>
            <span v-if="item.error" class="text-red-600"> — {{ item.error }}</span>
          </li>
        </ul>
      </section>
      -->

      <!-- Estado de carga o vacío -->
      <div v-if="loading" class="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-500">
        Cargando fichas...
      </div>

      <div
        v-else-if="fichasFiltradas.length === 0"
        class="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-500"
      >
        No hay fichas en este filtro.
      </div>

      <!-- Tarjetas de fichas -->
      <div v-else class="space-y-4">
        <article
          v-for="ficha in fichasFiltradas"
          :key="ficha.id"
          class="bg-white rounded-xl border border-gray-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.03)] px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2.5 mb-2">
              <!-- Píldora de estado -->
              <span
                class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium"
                :class="{
                  'bg-emerald-50 text-emerald-700': ficha.estado === 'con_cambios',
                  'bg-gray-100 text-gray-700': ficha.estado === 'sin_cambios',
                  'bg-red-50 text-red-700': ficha.estado === 'error',
                  'bg-amber-50 text-amber-800': ficha.estado === 'eliminado'
                }"
              >
                <span
                  class="w-1.5 h-1.5 rounded-full"
                  :class="{
                    'bg-emerald-500': ficha.estado === 'con_cambios',
                    'bg-gray-500': ficha.estado === 'sin_cambios',
                    'bg-red-500': ficha.estado === 'error',
                    'bg-amber-500': ficha.estado === 'eliminado'
                  }"
                />
                {{
                  ficha.estado === 'con_cambios'
                    ? 'Con cambios'
                    : ficha.estado === 'sin_cambios'
                      ? 'Sin cambios'
                      : ficha.estado === 'error'
                        ? 'Error'
                        : 'Eliminada'
                }}
              </span>

              <!-- Mostrar identificador y propietario de la ficha en la vista de administración -->
              <span v-if="esAdmin" class="text-xs text-gray-400">
                Usuario ID: {{ ficha.usuario_id }}
                <template v-if="obtenerNombreUsuarioFicha(ficha)">
                  · {{ obtenerNombreUsuarioFicha(ficha) }}
                  <!-- Evitar repetir el correo si ya se usó como respaldo del nombre -->
                  <span
                    v-if="ficha.usuario?.email && obtenerNombreUsuarioFicha(ficha) !== ficha.usuario.email"
                  >
                    ({{ ficha.usuario.email }})
                  </span>
                </template>
                <template v-else-if="ficha.estado === 'eliminado'">
                  · Usuario no disponible
                </template>
              </span>
            </div>

            <h2 class="text-lg font-bold text-[#0F172A] leading-snug">
              {{ ficha.titulo }}
            </h2>

            <a
              :href="ficha.url"
              target="_blank"
              rel="noopener noreferrer"
              class="mt-1 block text-sm text-[#1E63F0] hover:underline break-all"
              @click="manejarClickEnlace(ficha)"
            >
              {{ ficha.url }}
            </a>

            <p v-if="ficha.descripcion" class="mt-2 text-sm text-gray-500">
              {{ ficha.descripcion }}
            </p>
          </div>

          <!-- Fecha y acciones -->
          <div class="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0">
            <span class="text-xs text-gray-400">
              {{
                ficha.estado === 'eliminado'
                  ? 'Comprobación no disponible'
                  : ficha.estado === 'error'
                    ? `Último intento ${formatearFechaCorta(ficha.last_checked_at)}`
                    : ficha.last_checked_at
                      ? `Comprobada ${formatearFechaCorta(ficha.last_checked_at)}`
                      : 'Pendiente de revisar'
              }}
            </span>

            <div class="flex flex-wrap items-center gap-2">
              <button
                v-if="puedeMarcarVista(ficha) && ficha.estado === 'con_cambios'"
                type="button"
                :disabled="hayOperacionActiva"
                class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-sm font-medium transition-colors cursor-pointer"
                @click="marcarFichaComoVista(ficha)"
              >
                <svg
                  class="w-4 h-4 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                  />
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span>{{ marcandoVistaId === ficha.id ? 'Marcando...' : 'Visto' }}</span>
              </button>

              <button
                v-if="ficha.estado !== 'eliminado'"
                type="button"
                :disabled="hayOperacionActiva"
                class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium transition-colors cursor-pointer"
                @click="comprobarFicha(ficha)"
              >
                <svg
                  class="w-4 h-4 shrink-0"
                  :class="{ 'animate-spin': comprobandoId === ficha.id }"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                <span>{{ comprobandoId === ficha.id ? 'Comprobando...' : 'Comprobar' }}</span>
              </button>

              <button
                type="button"
                :disabled="hayOperacionActiva"
                class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium transition-colors cursor-pointer"
                @click="iniciarEdicion(ficha)"
              >
                <svg
                  class="w-4 h-4 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125"
                  />
                </svg>
                <span>Editar</span>
              </button>

              <button
                v-if="ficha.estado !== 'eliminado'"
                type="button"
                :disabled="hayOperacionActiva"
                class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-sm font-medium transition-colors cursor-pointer"
                @click="solicitarBorrado(ficha)"
              >
                <svg
                  class="w-4 h-4 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
                  />
                </svg>
                <span>Borrar</span>
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>

    <!-- Modal centrado de confirmación de borrado lógico -->
    <div
      v-if="fichaAEliminar"
      role="dialog"
      aria-modal="true"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4"
    >
      <div class="w-full max-w-md bg-white rounded-2xl border border-gray-200 shadow-2xl p-6 sm:p-7">
        <div class="flex items-start justify-between gap-4 mb-4">
          <div class="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
            <svg
              class="w-5 h-5 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
              />
            </svg>
          </div>
          <button
            type="button"
            class="text-gray-400 hover:text-gray-600 text-lg leading-none cursor-pointer"
            aria-label="Cerrar modal"
            @click="cancelarBorrado"
          >
            ×
          </button>
        </div>

        <h2 class="text-xl font-bold text-[#0F172A]">¿Confirmar eliminación?</h2>
        <p class="mt-1 text-sm text-gray-500">La ficha va a ser eliminada, ¿desea continuar?</p>

        <div class="mt-4 rounded-xl bg-gray-50 border border-gray-200/80 p-3.5">
          <p class="text-sm font-semibold text-gray-900">{{ fichaAEliminar.titulo }}</p>
          <p class="mt-1 text-xs text-[#1E63F0] break-all">{{ fichaAEliminar.url }}</p>
        </div>

        <p class="mt-3 text-xs text-gray-400">Esta acción no se puede deshacer.</p>

        <div class="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            class="px-4 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-sm font-medium text-gray-700 cursor-pointer"
            @click="cancelarBorrado"
          >
            Cancelar
          </button>
          <button
            type="button"
            class="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
            @click="confirmarBorrado"
          >
            Eliminar ficha
          </button>
        </div>
      </div>
    </div>
  </div>
</template>