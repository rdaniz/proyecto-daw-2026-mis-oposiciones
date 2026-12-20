<script setup lang="ts">
// Datos reactivos para iniciar sesión
const email = ref('')
const password = ref('')
const errorMsg = ref('')
const loading = ref(false)

// Envía las credenciales a /api/v1/auth/login y guarda token y usuario en localStorage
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
        email: email.value,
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
  <div>
    <h1>Iniciar sesión</h1>

    <form @submit.prevent="handleLogin">
      <div>
        <label for="login-email">Correo electrónico:</label><br>
        <input id="login-email" v-model="email" type="email" required>
      </div>
      <br>
      <div>
        <label for="login-password">Contraseña:</label><br>
        <input id="login-password" v-model="password" type="password" required>
      </div>
      <br>
      <button type="submit" :disabled="loading">
        {{ loading ? 'Entrando...' : 'Iniciar sesión' }}
      </button>
    </form>

    <p v-if="errorMsg" style="color: red;">{{ errorMsg }}</p>

    <p>
      ¿Aún no tienes cuenta? <NuxtLink to="/registro">Crear cuenta</NuxtLink>
    </p>
  </div>
</template>