<script setup lang="ts">
interface Ficha {
  id: number
  usuario_id: number
  titulo: string
  url: string
  descripcion: string | null
  estado: string
  last_checked_at: string | null
  creacion_dt: string
}

interface UsuarioSesion {
  id: number
  email: string
  nombre: string
  apellido_1: string
  apellido_2: string | null
  role: string
}

// Define la estructura de cada ficha devuelta en el desglose del lote o de una comprobación.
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

// Define la respuesta devuelta por POST /api/v1/fichas/comprobar-global.
interface RespuestaComprobarGlobal {
  okCount: number
  failCount: number
  resultados: ResultadoFichaGlobal[]
}

// Define la respuesta devuelta por POST /api/v1/fichas/:id/comprobar.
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

// Define la respuesta devuelta por POST /api/v1/fichas/:id/marcar-vista.
interface RespuestaMarcarVista {
  ok: boolean
  id: number
  estado: string
  ficha?: Ficha
}

const token = ref<string | null>(null)
const user = ref<UsuarioSesion | null>(null)
const fichas = ref<Ficha[]>([])
const loading = ref(false)
const errorMsg = ref('')
const statusMsg = ref('')

// Controla el estado de ejecución de la comprobación global en servidor.
const comprobandoGlobal = ref(false)

// Guarda el identificador de la ficha que se está comprobando de forma individual.
const comprobandoId = ref<number | null>(null)

// Guarda el identificador de la ficha que se está marcando como vista.
const marcandoVistaId = ref<number | null>(null)

// Almacena el desglose por ficha de la última comprobación global.
const resultadosGlobal = ref<ResultadoFichaGlobal[]>([])

// Define los campos del formulario para crear o editar una ficha.
const editId = ref<number | null>(null)
const titulo = ref('')
const url = ref('')
const descripcion = ref('')

// Guarda la ficha seleccionada para confirmar el borrado lógico.
const fichaAEliminar = ref<Ficha | null>(null)

// Indica si hay alguna operación activa para bloquear acciones concurrentes.
const hayOperacionActiva = computed(
  () => comprobandoGlobal.value || comprobandoId.value !== null || marcandoVistaId.value !== null
)

// Construye la cabecera de autenticación con el JWT almacenado.
function getAuthHeaders(): Record<string, string> {
  if (!token.value) return {}
  return {
    Authorization: `Bearer ${token.value}`
  }
}

// Determina si el usuario actual puede marcar una ficha como vista.
function puedeMarcarVista(ficha: Ficha): boolean {
  if (!user.value || ficha.estado === 'eliminado') return false
  return user.value.role === 'admin' || ficha.usuario_id === user.value.id
}

// Consulta las fichas accesibles para el usuario autenticado.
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

// Marca una ficha como vista sin crear revisiones y sincroniza el estado en pantalla.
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

    // Actualiza el estado en memoria de forma inmediata para reflejar la lectura.
    fichas.value = fichas.value.map((item) =>
      item.id === ficha.id ? { ...item, estado: res.estado } : item
    )

    if (!silencioso) {
      statusMsg.value = `Ficha #${ficha.id} marcada como vista (sin_cambios).`
    }
  } catch (err: any) {
    if (!silencioso) {
      errorMsg.value =
        err?.data?.statusMessage || err?.message || `Error al marcar como vista la ficha #${ficha.id}`
    }
    // Cierra la sesión si el token ha caducado o no es válido.
    if (err?.statusCode === 401) {
      cerrarSesion()
    }
  } finally {
    marcandoVistaId.value = null
  }
}

// Marca la ficha como vista al abrir su enlace externo sin bloquear la navegación.
function manejarClickEnlace(ficha: Ficha) {
  if (ficha.estado !== 'con_cambios' || !puedeMarcarVista(ficha)) return
  void marcarFichaComoVista(ficha, true)
}

// Comprueba una ficha concreta y actualiza el listado con su estado más reciente.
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

    // Registra el resultado individual en el panel de detalle para mantener un único visor.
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

    // Recarga las fichas para reflejar el nuevo estado y la fecha de revisión.
    await cargarFichas()

    if (res.ok) {
      statusMsg.value =
        `Ficha #${ficha.id} comprobada: estado ${res.estado} (${res.totalEnlaces} enlaces).`
    } else {
      errorMsg.value = res.error || `Error al comprobar la ficha #${ficha.id}.`
    }
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || `Error al comprobar la ficha #${ficha.id}`
    // Cierra la sesión si el token ha caducado o no es válido.
    if (err?.statusCode === 401) {
      cerrarSesion()
    }
  } finally {
    comprobandoId.value = null
  }
}

// Ejecuta la comprobación global en servidor, guarda el desglose y recarga el listado.
async function comprobarGlobal() {
  if (!token.value || user.value?.role !== 'user' || hayOperacionActiva.value) return

  errorMsg.value = ''
  statusMsg.value = ''
  // Limpia el desglose previo antes de lanzar un nuevo lote.
  resultadosGlobal.value = []
  comprobandoGlobal.value = true

  try {
    const res = await $fetch<RespuestaComprobarGlobal>('/api/v1/fichas/comprobar-global', {
      method: 'POST',
      headers: getAuthHeaders()
    })

    // Guarda el detalle devuelto por el servidor para inspeccionar éxitos y errores.
    resultadosGlobal.value = res.resultados ?? []

    // Recarga las fichas para reflejar estados y fechas persistidos en PostgreSQL.
    await cargarFichas()

    statusMsg.value =
      `Comprobación global finalizada: ${res.okCount} correctas, ${res.failCount} con error.`
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'Error al comprobar las fichas'
    // Cierra la sesión si el token ha caducado o no es válido.
    if (err?.statusCode === 401) {
      cerrarSesion()
    }
  } finally {
    comprobandoGlobal.value = false
  }
}

// Restablece los campos del formulario al modo de nueva ficha.
function resetFormulario() {
  editId.value = null
  titulo.value = ''
  url.value = ''
  descripcion.value = ''
}

// Carga los datos de una ficha en el formulario para editarla.
function iniciarEdicion(ficha: Ficha) {
  statusMsg.value = ''
  errorMsg.value = ''
  editId.value = ficha.id
  titulo.value = ficha.titulo
  url.value = ficha.url
  descripcion.value = ficha.descripcion || ''
}

// Crea una ficha nueva (POST) o actualiza una existente (PUT).
async function guardarFicha() {
  if (!token.value) return

  errorMsg.value = ''
  statusMsg.value = ''

  try {
    if (editId.value !== null) {
      await $fetch(`/api/v1/fichas/${editId.value}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: {
          titulo: titulo.value,
          url: url.value,
          descripcion: descripcion.value || null
        }
      })
      statusMsg.value = `Ficha #${editId.value} actualizada correctamente.`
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
    // Cierra la sesión si el token ha caducado o no es válido.
    if (err?.statusCode === 401) {
      cerrarSesion()
    }
  }
}

// Abre la confirmación de borrado para una ficha.
function solicitarBorrado(ficha: Ficha) {
  statusMsg.value = ''
  errorMsg.value = ''
  fichaAEliminar.value = ficha
}

// Cancela la eliminación y cierra el cuadro de confirmación.
function cancelarBorrado() {
  fichaAEliminar.value = null
}

// Ejecuta el borrado lógico (DELETE -> estado: 'eliminado') tras confirmar.
async function confirmarBorrado() {
  if (!token.value || !fichaAEliminar.value) return

  const id = fichaAEliminar.value.id
  errorMsg.value = ''
  statusMsg.value = ''

  try {
    await $fetch(`/api/v1/fichas/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    })
    statusMsg.value = `Ficha #${id} eliminada.`
    if (editId.value === id) {
      resetFormulario()
    }
    fichaAEliminar.value = null
    await cargarFichas()
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'Error al eliminar la ficha'
    // Cierra la sesión si el token ha caducado o no es válido.
    if (err?.statusCode === 401) {
      fichaAEliminar.value = null
      cerrarSesion()
    }
  }
}

// Limpia el token y los datos de sesión en el navegador.
function cerrarSesion() {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  token.value = null
  user.value = null
  fichas.value = []
  // Borra el desglose de comprobaciones al cerrar sesión.
  resultadosGlobal.value = []
  // Restablece los indicadores de operación al cerrar sesión.
  comprobandoGlobal.value = false
  comprobandoId.value = null
  marcandoVistaId.value = null
  // Notifica a la cabecera que la sesión se ha cerrado.
  if (import.meta.client) {
    window.dispatchEvent(new Event('auth-changed'))
  }
}

// Recupera la sesión guardada al cargar la vista en cliente.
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
  <div>
    <h1>Gestión de fichas de seguimiento</h1>

    <!-- Muestra el enlace de acceso si no hay sesión iniciada. -->
    <div v-if="!token">
      <p>No has iniciado sesión.</p>
      <p><NuxtLink to="/login">Ir a iniciar sesión o registrarse</NuxtLink></p>
    </div>

    <!-- Muestra la gestión de fichas si el usuario está autenticado. -->
    <div v-else>
      <p>
        Sesión iniciada como:
        <strong>{{ user ? `${user.nombre} ${user.apellido_1} (${user.email}) [${user.role}]` : 'Usuario autenticado' }}</strong>
        <button type="button" :disabled="hayOperacionActiva" @click="cerrarSesion">Cerrar sesión</button>
      </p>

      <hr>

      <!-- Muestra el formulario de alta o edición de fichas. -->
      <section>
        <h2>{{ editId !== null ? `Editar ficha #${editId}` : 'Nueva ficha' }}</h2>
        <form @submit.prevent="guardarFicha">
          <div>
            <label for="ficha-titulo">Título*:</label><br>
            <input id="ficha-titulo" v-model="titulo" type="text" required>
          </div>
          <br>
          <div>
            <label for="ficha-url">URL de la convocatoria* (http:// o https://):</label><br>
            <input id="ficha-url" v-model="url" type="url" required>
          </div>
          <br>
          <div>
            <label for="ficha-descripcion">Descripción:</label><br>
            <textarea id="ficha-descripcion" v-model="descripcion" rows="3" cols="40" />
          </div>
          <br>
          <button type="submit" :disabled="hayOperacionActiva">
            {{ editId !== null ? 'Guardar cambios' : 'Crear ficha' }}
          </button>
          <button v-if="editId !== null" type="button" :disabled="hayOperacionActiva" @click="resetFormulario">
            Cancelar edición
          </button>
        </form>
      </section>

      <p v-if="statusMsg" style="color: green;">{{ statusMsg }}</p>
      <p v-if="errorMsg" style="color: red;">{{ errorMsg }}</p>

      <!-- Muestra el desglose detallado de la última comprobación individual o global. -->
      <section v-if="resultadosGlobal.length > 0" style="border: 1px solid #ccc; padding: 10px; margin: 12px 0;">
        <h3>Detalle de la última comprobación</h3>
        <button type="button" @click="resultadosGlobal = []">Ocultar detalle</button>
        <ul>
          <li v-for="item in resultadosGlobal" :key="item.fichaId">
            <strong>#{{ item.fichaId }} - {{ item.titulo }}</strong>:
            <span>{{ item.ok ? 'OK' : 'ERROR' }}</span>
            <span> (estado: {{ item.estado }})</span>
            <span v-if="item.cambios">
              — +{{ item.cambios.anadidos.length }} / -{{ item.cambios.eliminados.length }} enlaces
            </span>
            <span v-if="item.error" style="color: red;"> — {{ item.error }}</span>
          </li>
        </ul>
      </section>

      <hr>

      <!-- Muestra el diálogo de confirmación antes del borrado lógico. -->
      <div v-if="fichaAEliminar" role="dialog" aria-modal="true" style="border: 2px solid red; padding: 12px; margin-bottom: 16px;">
        <p><strong>La ficha va a ser eliminada, ¿desea continuar?</strong></p>
        <p>Ficha seleccionada: {{ fichaAEliminar.titulo }}</p>
        <button type="button" @click="confirmarBorrado">Sí, eliminar</button>
        <button type="button" @click="cancelarBorrado">Cancelar</button>
      </div>

      <!-- Muestra la tabla de fichas registradas. -->
      <section>
        <h2>Listado de fichas</h2>
        <button type="button" :disabled="loading || hayOperacionActiva" @click="cargarFichas">
          {{ loading ? 'Cargando...' : 'Recargar listado' }}
        </button>

        <!-- Muestra la comprobación global solo para el rol user. -->
        <button
          v-if="user?.role === 'user'"
          type="button"
          :disabled="loading || hayOperacionActiva || fichas.length === 0"
          @click="comprobarGlobal"
        >
          {{ comprobandoGlobal ? 'Comprobando todas...' : 'Comprobar todas' }}
        </button>

        <p v-if="!loading && fichas.length === 0">No hay fichas registradas todavía.</p>

        <table v-else border="1" cellpadding="6" cellspacing="0">
          <thead>
            <tr>
              <th>ID</th>
              <th>Título</th>
              <th>URL</th>
              <th>Descripción</th>
              <th>Estado</th>
              <th>Última revisión</th>
              <th>Usuario ID</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="ficha in fichas" :key="ficha.id">
              <td>{{ ficha.id }}</td>
              <td>{{ ficha.titulo }}</td>
              <td>
                <a
                  :href="ficha.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  @click="manejarClickEnlace(ficha)"
                >
                  {{ ficha.url }}
                </a>
              </td>
              <td>{{ ficha.descripcion || '-' }}</td>
              <td>{{ ficha.estado }}</td>
              <td>{{ ficha.last_checked_at || 'Pendiente' }}</td>
              <td>{{ ficha.usuario_id }}</td>
              <td>
                <button
                  v-if="ficha.estado !== 'eliminado'"
                  type="button"
                  :disabled="hayOperacionActiva"
                  @click="comprobarFicha(ficha)"
                >
                  {{ comprobandoId === ficha.id ? 'Comprobando...' : 'Comprobar' }}
                </button>
                <button
                  v-if="puedeMarcarVista(ficha) && ficha.estado === 'con_cambios'"
                  type="button"
                  :disabled="hayOperacionActiva"
                  @click="marcarFichaComoVista(ficha)"
                >
                  {{ marcandoVistaId === ficha.id ? 'Marcando...' : 'Visto' }}
                </button>
                <button type="button" :disabled="hayOperacionActiva" @click="iniciarEdicion(ficha)">Editar</button>
                <button
                  v-if="ficha.estado !== 'eliminado'"
                  type="button"
                  :disabled="hayOperacionActiva"
                  @click="solicitarBorrado(ficha)"
                >
                  Eliminar
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  </div>
</template>