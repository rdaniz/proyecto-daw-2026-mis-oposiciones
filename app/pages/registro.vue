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
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.message || 'Error al registrar el usuario'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div>
    <h1>Crear cuenta</h1>

    <!-- Renderizar el formulario de registro con validación previa en cliente. -->
    <form @submit.prevent="handleRegister">
      <div>
        <label for="reg-email">Correo electrónico*:</label><br>
        <input id="reg-email" v-model="email" type="email" autocomplete="email" required>
      </div>
      <br>
      <div>
        <label for="reg-password">Contraseña* (mín. 8 caracteres, letra, número y símbolo):</label><br>
        <input
          id="reg-password"
          v-model="password"
          type="password"
          autocomplete="new-password"
          minlength="8"
          maxlength="72"
          required
        >
      </div>
      <br>
      <div>
        <label for="reg-confirm-password">Repetir contraseña*:</label><br>
        <input
          id="reg-confirm-password"
          v-model="confirmPassword"
          type="password"
          autocomplete="new-password"
          minlength="8"
          maxlength="72"
          required
        >
      </div>
      <br>
      <div>
        <label for="reg-nombre">Nombre*:</label><br>
        <input id="reg-nombre" v-model="nombre" type="text" autocomplete="given-name" required>
      </div>
      <br>
      <div>
        <label for="reg-apellido1">Primer apellido*:</label><br>
        <input id="reg-apellido1" v-model="apellido1" type="text" autocomplete="family-name" required>
      </div>
      <br>
      <div>
        <label for="reg-apellido2">Segundo apellido:</label><br>
        <input id="reg-apellido2" v-model="apellido2" type="text" autocomplete="additional-name">
      </div>
      <br>
      <button type="submit" :disabled="loading">
        {{ loading ? 'Registrando...' : 'Registrarse' }}
      </button>
    </form>

    <p v-if="successMsg" style="color: green;">
      {{ successMsg }} <NuxtLink to="/login">Ir a iniciar sesión</NuxtLink>
    </p>
    <p v-if="errorMsg" style="color: red;">{{ errorMsg }}</p>

    <p>
      ¿Ya tienes cuenta? <NuxtLink to="/login">Iniciar sesión</NuxtLink>
    </p>
  </div>
</template>