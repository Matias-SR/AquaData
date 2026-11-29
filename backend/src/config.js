import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const RAIZ_BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Lee backend/.env y, si existe, el .env de la raíz (claves de Resend y Google Calendar del frontend).
export function cargarEntorno() {
  dotenv.config({ path: path.join(RAIZ_BACKEND, '.env'), quiet: true })
  dotenv.config({ path: path.join(RAIZ_BACKEND, '..', '.env'), quiet: true })
}

export function crearConfig(env = process.env) {
  const produccion = env.NODE_ENV === 'production'
  const jwtSecreto = env.JWT_SECRET ?? ''
  if (jwtSecreto.length < 32) {
    throw new Error('JWT_SECRET debe existir y tener al menos 32 caracteres (ver backend/.env.example).')
  }
  const desdeRaiz = (valor, porDefecto) => path.resolve(RAIZ_BACKEND, valor || porDefecto)
  return {
    produccion,
    puerto: Number(env.PORT) || 3000,
    jwtSecreto,
    cookieSegura: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : produccion,
    origenesCors: (env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((o) => o.trim()).filter(Boolean),
    db: {
      driver: env.DB_DRIVER || (env.DATABASE_URL ? 'postgres' : 'pglite'),
      url: env.DATABASE_URL,
      carpetaDatos: desdeRaiz(env.PGLITE_DIR, '.data/pglite'),
    },
    almacenamiento: {
      driver: env.STORAGE_DRIVER || 'local',
      carpeta: desdeRaiz(env.STORAGE_DIR, 'storage/cvs'),
      supabaseUrl: env.SUPABASE_URL,
      claveServicio: env.SUPABASE_SERVICE_ROLE_KEY,
      bucket: env.SUPABASE_BUCKET || 'cvs',
    },
    ia: { apiKey: env.GEMINI_API_KEY, modelo: env.GEMINI_MODEL || 'gemini-2.5-flash' },
    integraciones: {
      resendApiKey: env.RESEND_API_KEY,
      googleCalendarId: env.GOOGLE_CALENDAR_ID || 'primary',
      googleAccessToken: env.GOOGLE_ACCESS_TOKEN,
    },
    carpetaFrontend: desdeRaiz(env.FRONTEND_DIST, '../dist'),
    maxIntentosLogin: Number(env.MAX_INTENTOS_LOGIN) || 10,
    maxPostulacionesPorHora: Number(env.MAX_POSTULACIONES_HORA) || 20,
  }
}
