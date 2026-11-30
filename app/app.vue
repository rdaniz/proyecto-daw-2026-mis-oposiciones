<template>
  <div>
    <!-- Cabecera de navegación -->
    <header>
      <strong>MisOposiciones</strong>
      <nav>
        <NuxtLink to="/">Mis fichas</NuxtLink> |
        <NuxtLink to="/login">Iniciar sesión</NuxtLink> |
        <NuxtLink to="/registro">Registrarse</NuxtLink>
      </nav>
    </header>

    <hr>

    <!-- Nuxt renderiza la página activa según la ruta en este punto -->
    <main>
      <NuxtPage />
    </main>
  </div>
</template>