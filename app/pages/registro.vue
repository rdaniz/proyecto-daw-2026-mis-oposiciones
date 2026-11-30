<script setup lang="ts">
// Datos reactivos para el formulario de registro
const email = ref('')
const password = ref('')
const nombre = ref('')
const apellido1 = ref('')
const apellido2 = ref('')
const successMsg = ref('')
const errorMsg = ref('')
const loading = ref(false)

// Envía los datos del nuevo usuario a /api/v1/auth/registro
async function handleRegister() {
  errorMsg.value = ''
  successMsg.value = ''
  loading.value = true

  try {
    const res = await $fetch<{ id: number; email: string }>('/api/v1/auth/registro', {
      method: 'POST',
      body: {
        email: email.value,
        password: password.value,
        nombre: nombre.value,
        apellido_1: apellido1.value,
        apellido_2: apellido2.value || null
      }
    })

    successMsg.value = `Cuenta creada para ${res.email}. Ya puedes iniciar sesión.`
    email.value = ''
    password.value = ''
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

    <form @submit.prevent="handleRegister">
      <div>
        <label for="reg-email">Correo electrónico*:</label><br>
        <input id="reg-email" v-model="email" type="email" required>
      </div>
      <br>
      <div>
        <label for="reg-password">Contraseña*:</label><br>
        <input id="reg-password" v-model="password" type="password" required>
      </div>
      <br>
      <div>
        <label for="reg-nombre">Nombre*:</label><br>
        <input id="reg-nombre" v-model="nombre" type="text" required>
      </div>
      <br>
      <div>
        <label for="reg-apellido1">Primer apellido*:</label><br>
        <input id="reg-apellido1" v-model="apellido1" type="text" required>
      </div>
      <br>
      <div>
        <label for="reg-apellido2">Segundo apellido:</label><br>
        <input id="reg-apellido2" v-model="apellido2" type="text">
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