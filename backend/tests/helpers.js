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
    const res = await agente.post('/api/auth/login').send({ correo: `${rol}@aquadata.cl`, password: CLAVE })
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
