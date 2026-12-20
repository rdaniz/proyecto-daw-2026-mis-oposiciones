<script setup lang="ts">
// Define los datos mínimos del usuario mostrados en la cabecera.
interface UsuarioCabecera {
  email: string
  nombre: string
  apellido_1: string
  role: string
}

const route = useRoute()
const estaAutenticado = ref(false)
const usuario = ref<UsuarioCabecera | null>(null)

// Sincroniza el estado de sesión desde localStorage en el navegador.
function sincronizarSesion() {
  if (!import.meta.client) return

  const token = localStorage.getItem('token')
  const rawUser = localStorage.getItem('user')

  estaAutenticado.value = Boolean(token)

  if (!token || !rawUser) {
    usuario.value = null
    return
  }

  try {
    usuario.value = JSON.parse(rawUser)
  } catch {
    usuario.value = null
  }
}

// Elimina la sesión local, notifica el cambio y redirige a /login.
async function cerrarSesionHeader() {
  if (!import.meta.client) return

  localStorage.removeItem('token')
  localStorage.removeItem('user')
  window.dispatchEvent(new Event('auth-changed'))
  sincronizarSesion()
  await navigateTo('/login')
}

onMounted(() => {
  // Carga la sesión inicial y registra los oyentes de cambio de sesión.
  sincronizarSesion()
  window.addEventListener('storage', sincronizarSesion)
  window.addEventListener('auth-changed', sincronizarSesion)
})

onBeforeUnmount(() => {
  // Elimina los oyentes al desmontar el componente raíz.
  window.removeEventListener('storage', sincronizarSesion)
  window.removeEventListener('auth-changed', sincronizarSesion)
})

// Revalida la cabecera cada vez que cambia la ruta activa.
watch(() => route.fullPath, () => {
  sincronizarSesion()
})
</script>

<template>
  <div>
    <!-- Cabecera de navegación -->
    <header>
      <strong>MisOposiciones</strong>
      <nav>
        <NuxtLink to="/">Mis fichas</NuxtLink>

        <!-- Muestra los enlaces de acceso cuando no hay sesión activa. -->
        <template v-if="!estaAutenticado">
          | <NuxtLink to="/login">Iniciar sesión</NuxtLink>
          | <NuxtLink to="/registro">Registrarse</NuxtLink>
        </template>

        <!-- Muestra el usuario autenticado y el cierre de sesión cuando hay token. -->
        <template v-else>
          |
          <span>
            {{ usuario ? `${usuario.email} [${usuario.role}]` : 'Sesión activa' }}
          </span>
          |
          <button type="button" @click="cerrarSesionHeader">Cerrar sesión</button>
        </template>
      </nav>
    </header>

    <hr>

    <!-- Nuxt renderiza la página activa según la ruta en este punto -->
    <main>
      <NuxtPage />
    </main>
  </div>
</template>