<script setup lang="ts">
// Datos reactivos para iniciar sesión.
const email = ref('')
const password = ref('')
const mostrarPassword = ref(false)
const errorMsg = ref('')
const loading = ref(false)

// Envía las credenciales a /api/v1/auth/login y guarda token y usuario en localStorage.
async function handleLogin() {
  errorMsg.value = ''
  loading.value = true

  try {
    const res = await $fetch<{
      token: string
      user: {
        id: number
        email: string
        nombre: string
        apellido_1: string
        apellido_2: string | null
        role: string
      }
    }>('/api/v1/auth/login', {
      method: 'POST',
      body: {
        email: email.value.trim().toLowerCase(),
        password: password.value
      }
    })

    localStorage.setItem('token', res.token)
    localStorage.setItem('user', JSON.stringify(res.user))
    // Notifica a la cabecera que la sesión acaba de iniciarse.
    window.dispatchEvent(new Event('auth-changed'))

    await navigateTo('/')
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'Error al iniciar sesión'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
    <div class="w-full max-w-md bg-white rounded-2xl border border-gray-100 shadow-[0_10px_30px_rgba(15,23,42,0.06)] px-7 py-9 sm:px-10 sm:py-11">
      <!-- Logotipo superior dentro de la tarjeta -->
      <div class="mb-7">
        <NuxtLink to="/" class="inline-flex items-center">
          <img src="/logo.svg" alt="MisOposiciones" class="h-10 w-auto">
        </NuxtLink>
      </div>

      <!-- Encabezado de bienvenida -->
      <div class="mb-7">
        <h1 class="text-2xl sm:text-[28px] font-bold tracking-tight text-[#0F172A]">
          Bienvenido de nuevo
        </h1>
        <p class="mt-1.5 text-sm text-gray-500">
          Accede y mantén tus oposiciones al día.
        </p>
      </div>

      <form class="space-y-5" @submit.prevent="handleLogin">
        <!-- Correo electrónico -->
        <div>
          <label for="login-email" class="block text-sm font-medium text-gray-700 mb-1.5">
            Correo electrónico
          </label>
          <div class="relative">
            <span class="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-gray-400">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                />
              </svg>
            </span>
            <input
              id="login-email"
              v-model="email"
              type="email"
              autocomplete="email"
              placeholder="nombre@ejemplo.com"
              required
              class="w-full pl-10 pr-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0] transition-colors"
            >
          </div>
        </div>

        <!-- Contraseña -->
        <div>
          <label for="login-password" class="block text-sm font-medium text-gray-700 mb-1.5">
            Contraseña
          </label>
          <div class="relative">
            <span class="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-gray-400">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
                />
              </svg>
            </span>
            <input
              id="login-password"
              v-model="password"
              :type="mostrarPassword ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="Introduce tu contraseña"
              required
              class="w-full pl-10 pr-11 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0] transition-colors"
            >
            <button
              type="button"
              class="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
              :aria-label="mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
              @click="mostrarPassword = !mostrarPassword"
            >
              <svg
                v-if="!mostrarPassword"
                class="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                stroke-width="1.8"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                />
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <svg
                v-else
                class="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                stroke-width="1.8"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"
                />
              </svg>
            </button>
          </div>
        </div>

        <!-- Mensaje de error -->
        <p
          v-if="errorMsg"
          role="alert"
          class="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
        >
          {{ errorMsg }}
        </p>

        <!-- Envío -->
        <button
          type="submit"
          :disabled="loading"
          class="w-full py-2.5 px-4 rounded-lg bg-[#1E63F0] hover:bg-[#1552D1] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          {{ loading ? 'Entrando...' : 'Entrar a la plataforma' }}
        </button>
      </form>

      <!-- Enlace a registro -->
      <p class="mt-6 text-center text-sm text-gray-500">
        ¿No tienes cuenta?
        <NuxtLink to="/registro" class="font-medium text-[#1E63F0] hover:underline">
          Regístrate aquí
        </NuxtLink>
      </p>
    </div>
  </section>
</template>