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
const menuAbierto = ref(false)
const menuContainerRef = ref<HTMLElement | null>(null)

// Detecta si la ruta actual es una pantalla de acceso (login o registro).
const esRutaAuth = computed(() => route.path === '/login' || route.path === '/registro')

// Sincroniza el estado de sesión desde localStorage en el navegador.
function sincronizarSesion() {
  if (!import.meta.client) return

  const token = localStorage.getItem('token')
  const rawUser = localStorage.getItem('user')

  estaAutenticado.value = Boolean(token)

  if (!token || !rawUser) {
    usuario.value = null
    menuAbierto.value = false
    return
  }

  try {
    usuario.value = JSON.parse(rawUser)
  } catch {
    usuario.value = null
  }
}

// Alterna la visibilidad del desplegable de usuario.
function toggleMenu() {
  menuAbierto.value = !menuAbierto.value
}

// Cierra el desplegable si el clic ocurre fuera del contenedor del menú.
function manejarClickFuera(event: MouseEvent) {
  if (!menuAbierto.value || !menuContainerRef.value) return
  if (!menuContainerRef.value.contains(event.target as Node)) {
    menuAbierto.value = false
  }
}

// Elimina la sesión local, notifica el cambio y redirige a /login.
async function cerrarSesionHeader() {
  if (!import.meta.client) return

  menuAbierto.value = false
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  window.dispatchEvent(new Event('auth-changed'))
  sincronizarSesion()
  await navigateTo('/login')
}

onMounted(() => {
  sincronizarSesion()
  window.addEventListener('storage', sincronizarSesion)
  window.addEventListener('auth-changed', sincronizarSesion)
  window.addEventListener('click', manejarClickFuera)
})

onBeforeUnmount(() => {
  window.removeEventListener('storage', sincronizarSesion)
  window.removeEventListener('auth-changed', sincronizarSesion)
  window.removeEventListener('click', manejarClickFuera)
})

// Revalida la cabecera y cierra el desplegable cada vez que cambia la ruta.
watch(() => route.fullPath, () => {
  menuAbierto.value = false
  sincronizarSesion()
})
</script>

<template>
  <div class="min-h-screen flex flex-col bg-[#F5F6F8] text-[#111827] font-sans antialiased overflow-x-clip">
    <!-- Cabecera mínima para pantallas de autenticación -->
    <header v-if="esRutaAuth" class="w-full px-4 sm:px-10 py-5 sm:py-6">
      <NuxtLink to="/" class="inline-flex items-center gap-3 group">
        <img src="/logo.svg" alt="MisOposiciones" class="h-7 sm:h-8 w-auto max-w-[180px] sm:max-w-none object-contain object-left">
      </NuxtLink>
    </header>

    <!-- Cabecera completa para el resto de la aplicación -->
    <header v-else class="w-full bg-white border-b border-gray-200 sticky top-0 z-30">
      <div class="max-w-7xl mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        <div class="flex items-center gap-3 sm:gap-10 h-full min-w-0">
          <NuxtLink to="/" class="inline-flex items-center shrink-0">
            <img
              src="/logo.svg"
              alt="MisOposiciones"
              class="h-7 sm:h-8 w-auto max-w-[120px] sm:max-w-none object-contain object-left"
            >
          </NuxtLink>

          <nav class="flex items-center gap-3 sm:gap-6 h-full shrink-0">
            <NuxtLink
              to="/"
              class="inline-flex items-center h-full text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors"
              :class="
                route.path === '/'
                  ? 'border-[#1E63F0] text-[#1E63F0]'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              "
            >
              Seguimiento
            </NuxtLink>
          </nav>
        </div>

        <!-- Enlaces de acceso cuando no hay sesión activa -->
        <div v-if="!estaAutenticado" class="flex items-center gap-2 sm:gap-4 shrink-0">
          <NuxtLink
            to="/login"
            class="text-xs sm:text-sm font-medium text-gray-700 hover:text-[#1E63F0] whitespace-nowrap transition-colors"
          >
            Iniciar sesión
          </NuxtLink>
          <NuxtLink
            to="/registro"
            class="px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-[#1E63F0] hover:bg-[#1552D1] text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
          >
            Registrarse
          </NuxtLink>
        </div>

        <!-- Menú desplegable de usuario cuando hay sesión activa -->
        <div v-else ref="menuContainerRef" class="relative pl-2 sm:pl-5 border-l border-gray-200 shrink-0">
          <button
            type="button"
            class="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-gray-700 hover:text-gray-900 py-1.5 px-1.5 sm:px-2 rounded-lg hover:bg-gray-50 transition-colors"
            @click="toggleMenu"
          >
            <span class="truncate max-w-[100px] sm:max-w-none">Hola, {{ usuario?.nombre || 'Usuario' }}</span>
            <svg
              class="w-4 h-4 text-gray-500 shrink-0 transition-transform"
              :class="{ 'rotate-180': menuAbierto }"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          <div
            v-if="menuAbierto"
            class="absolute right-0 mt-2 w-56 bg-white border border-gray-200 rounded-xl shadow-lg py-2 z-40"
          >
            <div class="px-4 py-2 border-b border-gray-100">
              <p class="text-xs text-gray-500 truncate">{{ usuario?.email }}</p>
              <span
                class="inline-block mt-1 px-2 py-0.5 text-[11px] font-medium rounded-full"
                :class="
                  usuario?.role === 'admin'
                    ? 'bg-purple-50 text-purple-700 border border-purple-200'
                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                "
              >
                {{ usuario?.role === 'admin' ? 'Administrador' : 'Usuario' }}
              </span>
            </div>

            <button
              type="button"
              class="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 font-medium transition-colors"
              @click="cerrarSesionHeader"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    </header>

    <!-- Contenido de la página activa -->
    <main class="flex-1 flex flex-col min-w-0">
      <NuxtPage />
    </main>

    <!-- Pie de página común -->
    <footer class="w-full py-6 px-4 sm:px-10 text-xs text-gray-400">
      <div class="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p>Proyecto DAW - Curso 2026-2027</p>
          <p class="italic">Aplicación web de monitorización y alertas de convocatorias de oposiciones</p>
        </div>
        <div class="inline-flex items-center gap-1.5 text-gray-500">
          <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
            />
          </svg>
          <span>Daniel Ponz Martínez</span>
        </div>
      </div>
    </footer>
  </div>
</template>