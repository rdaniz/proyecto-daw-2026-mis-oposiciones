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

const token = ref<string | null>(null)
const user = ref<UsuarioSesion | null>(null)
const fichas = ref<Ficha[]>([])
const loading = ref(false)
const errorMsg = ref('')
const statusMsg = ref('')

// Campos del formulario para crear o editar una ficha
const editId = ref<number | null>(null)
const titulo = ref('')
const url = ref('')
const descripcion = ref('')

// Ficha seleccionada para confirmación de borrado lógico
const fichaAEliminar = ref<Ficha | null>(null)

// Construye la cabecera de autenticación con el JWT almacenado
function getAuthHeaders(): Record<string, string> {
  if (!token.value) return {}
  return {
    Authorization: `Bearer ${token.value}`
  }
}

// Consulta las fichas accesibles para el usuario autenticado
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

// Restablece los campos del formulario a modo "nueva ficha"
function resetFormulario() {
  editId.value = null
  titulo.value = ''
  url.value = ''
  descripcion.value = ''
}

// Carga los datos de una ficha en el formulario para editarla
function iniciarEdicion(ficha: Ficha) {
  statusMsg.value = ''
  errorMsg.value = ''
  editId.value = ficha.id
  titulo.value = ficha.titulo
  url.value = ficha.url
  descripcion.value = ficha.descripcion || ''
}

// Crea una ficha nueva (POST) o actualiza una existente (PUT)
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
  }
}

// Abre la confirmación de borrado para una ficha
function solicitarBorrado(ficha: Ficha) {
  statusMsg.value = ''
  errorMsg.value = ''
  fichaAEliminar.value = ficha
}

// Cancela la eliminación y cierra el cuadro de confirmación
function cancelarBorrado() {
  fichaAEliminar.value = null
}

// Ejecuta el borrado lógico (DELETE -> estado: 'eliminado') tras confirmar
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
  }
}

// Limpia el token y los datos de sesión en el navegador
function cerrarSesion() {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  token.value = null
  user.value = null
  fichas.value = []
}

// Recupera la sesión guardada al cargar la vista en cliente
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

    <!-- Si no hay sesión iniciada -->
    <div v-if="!token">
      <p>No has iniciado sesión.</p>
      <p><NuxtLink to="/login">Ir a iniciar sesión o registrarse</NuxtLink></p>
    </div>

    <!-- Si el usuario está autenticado -->
    <div v-else>
      <p>
        Sesión iniciada como:
        <strong>{{ user ? `${user.nombre} ${user.apellido_1} (${user.email}) [${user.role}]` : 'Usuario autenticado' }}</strong>
        <button type="button" @click="cerrarSesion">Cerrar sesión</button>
      </p>

      <hr>

      <!-- Formulario de alta o edición -->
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
          <button type="submit">
            {{ editId !== null ? 'Guardar cambios' : 'Crear ficha' }}
          </button>
          <button v-if="editId !== null" type="button" @click="resetFormulario">
            Cancelar edición
          </button>
        </form>
      </section>

      <p v-if="statusMsg" style="color: green;">{{ statusMsg }}</p>
      <p v-if="errorMsg" style="color: red;">{{ errorMsg }}</p>

      <hr>

      <!-- Diálogo de confirmación de borrado -->
      <div v-if="fichaAEliminar" role="dialog" aria-modal="true" style="border: 2px solid red; padding: 12px; margin-bottom: 16px;">
        <p><strong>La ficha va a ser eliminada, ¿desea continuar?</strong></p>
        <p>Ficha seleccionada: {{ fichaAEliminar.titulo }}</p>
        <button type="button" @click="confirmarBorrado">Sí, eliminar</button>
        <button type="button" @click="cancelarBorrado">Cancelar</button>
      </div>

      <!-- Tabla de fichas -->
      <section>
        <h2>Listado de fichas</h2>
        <button type="button" :disabled="loading" @click="cargarFichas">
          {{ loading ? 'Cargando...' : 'Recargar listado' }}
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
              <td><a :href="ficha.url" target="_blank" rel="noopener noreferrer">{{ ficha.url }}</a></td>
              <td>{{ ficha.descripcion || '-' }}</td>
              <td>{{ ficha.estado }}</td>
              <td>{{ ficha.last_checked_at || 'Pendiente' }}</td>
              <td>{{ ficha.usuario_id }}</td>
              <td>
                <button type="button" @click="iniciarEdicion(ficha)">Editar</button>
                <button
                  v-if="ficha.estado !== 'eliminado'"
                  type="button"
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