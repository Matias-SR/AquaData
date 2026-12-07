import request from 'supertest'
import { crearDb, prepararEsquemaLocal } from '../src/db/index.js'
import { crearAlmacenamientoMemoria } from '../src/services/almacenamiento.js'
import { crearServicioIa } from '../src/services/ia.js'
import { sembrarDemo } from '../src/db/semilla.js'
import { crearConfig } from '../src/config.js'
import { crearApp } from '../src/app.js'
import { crearPdfTexto } from '../src/utils/pdfSimple.js'

export const CLAVE = 'ClaveDePrueba2026'
export const SECRETO = 'secreto-de-pruebas-con-mas-de-32-caracteres-123'

// Respuesta simulada de Gemini.
export function respuestaGemini(datos, status = 200) {
  return async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => (status === 200
      ? { candidates: [{ content: { parts: [{ text: typeof datos === 'string' ? datos : JSON.stringify(datos) }] } }] }
      : { error: { message: 'cuota excedida' } }),
  })
}

export async function crearEntorno({ env = {}, fetchImpl, iaFetch, conIa = true } = {}) {
  const db = await crearDb({ driver: 'pglite' })
  await prepararEsquemaLocal(db)
  const almacenamiento = crearAlmacenamientoMemoria()
  await sembrarDemo(db, almacenamiento, { password: CLAVE })
  const config = crearConfig({ JWT_SECRET: SECRETO, FRONTEND_DIST: 'no-existe', ...env })
  const ia = crearServicioIa({ apiKey: conIa ? 'clave-falsa' : undefined, fetchImpl: iaFetch ?? respuestaGemini({}) })
  const app = crearApp({ db, almacenamiento, ia, config, fetchImpl })

  const agentes = {}
  async function como(rol) {
    if (agentes[rol]) return agentes[rol]
    const agente = request.agent(app)
    const res = await agente.post('/api/auth/login').send({ correo: `${rol}@aquachile.cl`, password: CLAVE })
    if (res.status !== 200) throw new Error(`No se pudo iniciar sesión como ${rol}: ${res.status}`)
    agente.token = res.body.token
    agente.usuario = res.body.usuario
    agentes[rol] = agente
    return agente
  }

  return { db, almacenamiento, app, config, como, api: () => request(app) }
}

export const pdfDePrueba = (lineas = ['CV de prueba', 'Experiencia en control de calidad durante tres años en planta.']) => crearPdfTexto(lineas)

export const ofertaValida = {
  cargo: 'Técnico/a de Laboratorio', familiaCargo: 'Técnico B C', ubicacion: 'Planta Calbuco', modalidad: 'Presencial',
  cupos: 1, descripcion: 'Técnico para análisis microbiológicos en el laboratorio de planta.',
  funciones: 'Análisis de muestras y registros.', requisitos: 'Técnico en laboratorio químico.',
  beneficios: 'Casino y bus.', sueldoMin: 800000, sueldoMax: 950000,
}

// Doble de prueba para Resend y Google Calendar (OAuth + eventos con Meet). Registra cada llamada.
export function crearServiciosFalsos({ resendFalla = false, googleFalla = false, meetPendiente = false } = {}) {
  const eventos = new Map()
  const llamadas = []
  let n = 0
  const responder = (status, cuerpo) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } })
  const fetchImpl = async (url, opciones = {}) => {
    const cuerpo = typeof opciones.body === 'string' && opciones.body.startsWith('{') ? JSON.parse(opciones.body) : opciones.body
    llamadas.push({ url, metodo: opciones.method ?? 'GET', cuerpo, headers: opciones.headers })
    if (url === 'https://api.resend.com/emails') {
      if (resendFalla === 'red') throw new Error('sin conexión')
      if (resendFalla) return responder(403, { message: 'You can only send testing emails to your own email address' })
      n += 1
      return responder(200, { id: `correo-${n}` })
    }
    if (url === 'https://oauth2.googleapis.com/token') {
      if (googleFalla === 'token') return responder(400, { error: 'invalid_grant' })
      return responder(200, { access_token: 'ya29.falso', expires_in: 3600 })
    }
    if (url.startsWith('https://www.googleapis.com/calendar/v3/')) {
      if (googleFalla === true) return responder(500, { error: { message: 'Backend Error' } })
      const metodo = opciones.method ?? 'GET'
      const idEvento = decodeURIComponent(url.split('/events/')[1]?.split('?')[0] ?? '')
      if (metodo === 'POST') {
        n += 1
        const evento = {
          id: `evento${n}`, status: 'confirmed', htmlLink: `https://calendar.google.com/event?eid=evento${n}`,
          start: { dateTime: `${cuerpo.start.dateTime}-03:00` }, attendees: cuerpo.attendees.map((a) => ({ email: a.email, responseStatus: 'needsAction' })),
          ...(meetPendiente ? {} : { hangoutLink: `https://meet.google.com/abc-${n}` }),
        }
        eventos.set(evento.id, evento)
        return responder(200, evento)
      }
      const evento = eventos.get(idEvento)
      if (!evento) return responder(404, { error: { message: 'Not Found' } })
      if (metodo === 'PATCH') evento.start = { dateTime: `${cuerpo.start.dateTime}-03:00` }
      if (metodo === 'GET' && meetPendiente) evento.hangoutLink = 'https://meet.google.com/tarde-1'
      return responder(200, evento)
    }
    throw new Error(`URL no simulada: ${url}`)
  }
  return { fetchImpl, llamadas, eventos }
}

export const ENV_INTEGRACIONES = {
  RESEND_API_KEY: 're_prueba', CORREO_PRUEBA: 'aquadata26@gmail.com',
  GOOGLE_CLIENT_ID: 'cliente', GOOGLE_CLIENT_SECRET: 'secreto', GOOGLE_REFRESH_TOKEN: '1//refresh',
  APP_URL: 'https://aquadata.test',
}
