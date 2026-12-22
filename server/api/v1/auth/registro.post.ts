import { db } from '../../../../prisma/db'
import { hashPassword } from '../../../utils/auth'

const EMAIL_REGEX = /^[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 72

// Registrar un nuevo usuario tras validar campos, correo y política de contraseña.
export default defineEventHandler(async (event) => {
  // Leer el cuerpo JSON enviado en la petición POST.
  const body = await readBody(event)
  const {
    email,
    password,
    confirmPassword,
    passwordConfirm,
    nombre,
    apellido_1,
    apellido_2
  } = body || {}

  const confirmacion = confirmPassword ?? passwordConfirm

  // Validar que estén presentes todos los campos obligatorios.
  if (!email || !password || !confirmacion || !nombre || !apellido_1) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Faltan campos obligatorios (email, password, confirmPassword, nombre, apellido_1)'
    })
  }

  // Normalizar campos de texto para evitar duplicados o espacios residuales.
  const emailNormalizado = String(email).trim().toLowerCase()
  const nombreLimpio = String(nombre).trim()
  const apellido1Limpio = String(apellido_1).trim()
  const apellido2Limpio = apellido_2 ? String(apellido_2).trim() : null

  if (!nombreLimpio || !apellido1Limpio) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Debes indicar el nombre y el primer apellido'
    })
  }

  // Validar el formato del correo permitiendo separadores habituales y subdominios.
  if (emailNormalizado.includes('..') || !EMAIL_REGEX.test(emailNormalizado)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Introduce un correo electrónico válido (por ejemplo, usuario@dominio.es)'
    })
  }

  const passwordStr = String(password)
  const confirmStr = String(confirmacion)

  // Comprobar que la contraseña y su repetición coincidan exactamente.
  if (passwordStr !== confirmStr) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Las contraseñas no coinciden'
    })
  }

  // Validar longitud mínima y máxima compatible con bcrypt.
  if (passwordStr.length < PASSWORD_MIN_LENGTH || passwordStr.length > PASSWORD_MAX_LENGTH) {
    throw createError({
      statusCode: 400,
      statusMessage: `La contraseña debe tener entre ${PASSWORD_MIN_LENGTH} y ${PASSWORD_MAX_LENGTH} caracteres`
    })
  }

  // Exigir letras, números, carácter especial y ausencia de espacios.
  if (
    /\s/.test(passwordStr) ||
    !/[A-Za-z]/.test(passwordStr) ||
    !/[0-9]/.test(passwordStr) ||
    !/[^A-Za-z0-9]/.test(passwordStr)
  ) {
    throw createError({
      statusCode: 400,
      statusMessage:
        'La contraseña debe incluir letras, números y al menos un carácter especial, sin espacios'
    })
  }

  // Acceder a la colección de usuarios en el esquema public.
  const usuariosCol = db.orm.public?.usuarios
  if (!usuariosCol) {
    throw createError({
      statusCode: 500,
      statusMessage: 'No se pudo acceder a la colección de usuarios'
    })
  }

  // Comprobar si ya existe un usuario con ese correo.
  const existente = await usuariosCol
    .where({ email: emailNormalizado })
    .first()

  // Rechazar el registro con HTTP 400 si el correo ya existe.
  if (existente) {
    throw createError({
      statusCode: 400,
      statusMessage: 'El correo electrónico ya está registrado'
    })
  }

  // Cifrar la contraseña con bcrypt antes de persistir.
  const passwordHash = await hashPassword(passwordStr)

  // Insertar el nuevo usuario pasando los campos normalizados a .create().
  const nuevoUsuario = await usuariosCol.create({
    email: emailNormalizado,
    password_hash: passwordHash,
    nombre: nombreLimpio,
    apellido_1: apellido1Limpio,
    apellido_2: apellido2Limpio || null,
    role: 'user'
  })

  // Devolver los datos del usuario sin exponer password_hash.
  return {
    id: nuevoUsuario.id,
    email: nuevoUsuario.email,
    nombre: nuevoUsuario.nombre,
    apellido_1: nuevoUsuario.apellido_1,
    apellido_2: nuevoUsuario.apellido_2,
    role: nuevoUsuario.role
  }
})