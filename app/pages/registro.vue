<script setup lang="ts">
const EMAIL_REGEX = /^[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 72

// Definir los campos reactivos del formulario de registro.
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const nombre = ref('')
const apellido1 = ref('')
const apellido2 = ref('')
const mostrarPassword = ref(false)
const mostrarConfirmPassword = ref(false)
const successMsg = ref('')
const errorMsg = ref('')
const loading = ref(false)

// Validar campos obligatorios, correo, reglas de contraseña y coincidencia antes de enviar.
function validarFormulario(): string | null {
  const nombreLimpio = nombre.value.trim()
  const apellido1Limpio = apellido1.value.trim()
  const emailNormalizado = email.value.trim().toLowerCase()

  if (!nombreLimpio || !apellido1Limpio) {
    return 'Indica el nombre y el primer apellido.'
  }

  if (emailNormalizado.includes('..') || !EMAIL_REGEX.test(emailNormalizado)) {
    return 'Introduce un correo electrónico válido (por ejemplo, usuario@dominio.es).'
  }

  if (!password.value || !confirmPassword.value) {
    return 'Indica y repite la contraseña.'
  }

  if (password.value.length < PASSWORD_MIN_LENGTH || password.value.length > PASSWORD_MAX_LENGTH) {
    return `La contraseña debe tener entre ${PASSWORD_MIN_LENGTH} y ${PASSWORD_MAX_LENGTH} caracteres.`
  }

  if (
    /\s/.test(password.value) ||
    !/[A-Za-z]/.test(password.value) ||
    !/[0-9]/.test(password.value) ||
    !/[^A-Za-z0-9]/.test(password.value)
  ) {
    return 'La contraseña debe incluir letras, números y al menos un carácter especial, sin espacios.'
  }

  if (password.value !== confirmPassword.value) {
    return 'Las contraseñas no coinciden.'
  }

  return null
}

// Enviar los datos del nuevo usuario a /api/v1/auth/registro.
async function handleRegister() {
  errorMsg.value = ''
  successMsg.value = ''

  // Detener el envío si la validación local detecta errores.
  const errorValidacion = validarFormulario()
  if (errorValidacion) {
    errorMsg.value = errorValidacion
    return
  }

  loading.value = true

  try {
    const emailNormalizado = email.value.trim().toLowerCase()
    const res = await $fetch<{ id: number; email: string }>('/api/v1/auth/registro', {
      method: 'POST',
      body: {
        email: emailNormalizado,
        password: password.value,
        confirmPassword: confirmPassword.value,
        nombre: nombre.value.trim(),
        apellido_1: apellido1.value.trim(),
        apellido_2: apellido2.value.trim() || null
      }
    })

    // Limpiar el formulario tras confirmar el alta.
    successMsg.value = `Cuenta creada para ${res.email}. Ya puedes iniciar sesión.`
    email.value = ''
    password.value = ''
    confirmPassword.value = ''
    nombre.value = ''
    apellido1.value = ''
    apellido2.value = ''
    mostrarPassword.value = false
    mostrarConfirmPassword.value = false
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'Error al registrar el usuario'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
    <div class="w-full max-w-lg bg-white rounded-2xl border border-gray-100 shadow-[0_10px_30px_rgba(15,23,42,0.06)] px-7 py-9 sm:px-10 sm:py-10">
      <!-- Logotipo superior dentro de la tarjeta -->
      <div class="mb-6">
        <NuxtLink to="/" class="inline-flex items-center">
          <img src="/logo.svg" alt="MisOposiciones" class="h-10 w-auto">
        </NuxtLink>
      </div>

      <!-- Encabezado -->
      <div class="mb-6">
        <h1 class="text-2xl sm:text-[28px] font-bold tracking-tight text-[#0F172A]">
          Crea tu cuenta
        </h1>
        <p class="mt-1.5 text-sm text-gray-500">
          Regístrate y mantén tus oposiciones al día.
        </p>
      </div>

      <!-- Renderizar el formulario de registro con validación previa en cliente. -->
      <form class="space-y-4" @submit.prevent="handleRegister">
        <!-- Nombre -->
        <div>
          <label for="reg-nombre" class="block text-sm font-medium text-gray-700 mb-1.5">
            Nombre <span class="text-red-500">*</span>
          </label>
          <input
            id="reg-nombre"
            v-model="nombre"
            type="text"
            autocomplete="given-name"
            placeholder="Tu nombre"
            required
            class="w-full px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0] transition-colors"
          >
        </div>

        <!-- Apellidos en dos columnas -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="reg-apellido1" class="block text-sm font-medium text-gray-700 mb-1.5">
              Apellido 1 <span class="text-red-500">*</span>
            </label>
            <input
              id="reg-apellido1"
              v-model="apellido1"
              type="text"
              autocomplete="family-name"
              placeholder="Tu primer apellido"
              required
              class="w-full px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0] transition-colors"
            >
          </div>

          <div>
            <label for="reg-apellido2" class="block text-sm font-medium text-gray-700 mb-1.5">
              Apellido 2
            </label>
            <input
              id="reg-apellido2"
              v-model="apellido2"
              type="text"
              autocomplete="additional-name"
              placeholder="Tu segundo apellido"
              class="w-full px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0] transition-colors"
            >
          </div>
        </div>

        <!-- Email -->
        <div>
          <label for="reg-email" class="block text-sm font-medium text-gray-700 mb-1.5">
            Email <span class="text-red-500">*</span>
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
              id="reg-email"
              v-model="email"
              type="email"
              autocomplete="email"
              placeholder="nombre@ejemplo.com"
              required
              class="w-full pl-10 pr-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0] transition-colors"
            >
          </div>
        </div>

        <!-- Contraseñas en dos columnas -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="reg-password" class="block text-sm font-medium text-gray-700 mb-1.5">
              Contraseña <span class="text-red-500">*</span>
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
                id="reg-password"
                v-model="password"
                :type="mostrarPassword ? 'text' : 'password'"
                autocomplete="new-password"
                placeholder="Crea tu contraseña"
                minlength="8"
                maxlength="72"
                required
                class="w-full pl-10 pr-10 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0] transition-colors"
              >
              <button
                type="button"
                class="absolute inset-y-0 right-2.5 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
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

          <div>
            <label for="reg-confirm-password" class="block text-sm font-medium text-gray-700 mb-1.5">
              Confirmar contraseña <span class="text-red-500">*</span>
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
                id="reg-confirm-password"
                v-model="confirmPassword"
                :type="mostrarConfirmPassword ? 'text' : 'password'"
                autocomplete="new-password"
                placeholder="Repite tu contraseña"
                minlength="8"
                maxlength="72"
                required
                class="w-full pl-10 pr-10 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E63F0]/20 focus:border-[#1E63F0] transition-colors"
              >
              <button
                type="button"
                class="absolute inset-y-0 right-2.5 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
                :aria-label="mostrarConfirmPassword ? 'Ocultar confirmación' : 'Mostrar confirmación'"
                @click="mostrarConfirmPassword = !mostrarConfirmPassword"
              >
                <svg
                  v-if="!mostrarConfirmPassword"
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
        </div>

        <p class="text-xs text-gray-500">
          Mín. 8 caracteres, sin espacios, con letras, números y al menos un símbolo.
        </p>

        <!-- Mensajes de estado -->
        <div
          v-if="successMsg"
          role="status"
          class="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5"
        >
          {{ successMsg }}
          <NuxtLink to="/login" class="font-semibold underline ml-1">
            Ir a iniciar sesión
          </NuxtLink>
        </div>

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
          {{ loading ? 'Registrando...' : 'Crear cuenta' }}
        </button>
      </form>

      <!-- Enlace a login -->
      <p class="mt-6 text-center text-sm text-gray-500">
        ¿Ya tienes cuenta?
        <NuxtLink to="/login" class="font-medium text-[#1E63F0] hover:underline">
          Inicia sesión
        </NuxtLink>
      </p>
    </div>
  </section>
</template>