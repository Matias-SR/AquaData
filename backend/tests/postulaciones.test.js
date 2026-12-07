import { beforeAll, describe, expect, it, vi } from 'vitest'
import { crearEntorno, respuestaGemini } from './helpers.js'

const ANALISIS = {
  resumen: 'Profesional con tres años en control de calidad de planta de salmón.',
  fortalezas: ['HACCP', 'Auditorías'],
  brechas: ['No menciona Excel avanzado'],
  preguntas: ['¿Cómo gestionas una no conformidad crítica?'],
  criterios: [
    { nombre: 'Experiencia relacionada con el cargo', cumplimiento: 90, evidencia: '3 años como analista de calidad.' },
    { nombre: 'Requisitos técnicos y formación', cumplimiento: 80, evidencia: 'Ingeniería en Alimentos.' },
    { nombre: 'Competencias transversales para la familia de cargo', cumplimiento: 60, evidencia: 'Trabajo en equipo.' },
  ],
  limitaciones: 'El CV no informa referencias.',
}

describe('Postulaciones, CV privado e IA', () => {
  let entorno
  let analista
  let iaFetch
  let postulacion
  beforeAll(async () => {
    iaFetch = vi.fn(respuestaGemini(ANALISIS))
    entorno = await crearEntorno({ iaFetch })
    analista = await entorno.como('analista')
    const lista = await analista.get('/api/postulaciones')
    postulacion = lista.body.find((p) => p.postulante.nombre === 'Francisca Lagos Bustamante')
  })

  it('lista las postulaciones con oferta, postulante y carpeta del CV', async () => {
    const res = await analista.get('/api/postulaciones')
    expect(res.body).toHaveLength(3)
    expect(postulacion.cv.carpeta).toMatch(/^Francisca_Lagos_Bustamante_/)
    const filtradas = await analista.get('/api/postulaciones').query({ ofertaId: postulacion.oferta.id, estado: 'Recibida' })
    expect(filtradas.body).toHaveLength(2)
    expect((await analista.get('/api/postulaciones').query({ estado: 'Otro' })).status).toBe(400)
  })

  it('descarga el CV solo con sesión y permiso', async () => {
    const res = await analista.get(`/api/postulaciones/${postulacion.id}/cv`)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toBe('application/pdf')
    expect(res.headers['cache-control']).toMatch(/no-store/)
    expect((await entorno.api().get(`/api/postulaciones/${postulacion.id}/cv`)).status).toBe(401)
    const jefatura = await entorno.como('jefatura')
    expect((await jefatura.get(`/api/postulaciones/${postulacion.id}/cv`)).status).toBe(403)
    const evaluador = await entorno.como('evaluador')
    expect((await evaluador.get('/api/postulaciones')).status).toBe(403)
  })

  it('genera el análisis de IA con criterios ponderados y lo deja pendiente de revisión', async () => {
    const res = await analista.post(`/api/postulaciones/${postulacion.id}/analisis-ia`)
    expect(res.status).toBe(201)
    // 40·0,9 + 35·0,8 + 25·0,6 = 36 + 28 + 15 = 79
    expect(res.body.puntaje).toBe(79)
    expect(res.body.revisado).toBe(false)
    expect(res.body.advertencias).toMatch(/revisión humana/)
    expect(res.body.criterios.map((c) => c.peso)).toEqual([40, 35, 25])

    const enviado = JSON.parse(iaFetch.mock.calls[0][1].body).contents[0].parts[0].text
    expect(enviado).not.toMatch(/francisca\.demo@ejemplo\.cl/)
    expect(enviado).toMatch(/\[correo\]/)

    const detalle = await analista.get(`/api/postulaciones/${postulacion.id}`)
    expect(detalle.body.estado).toBe('En revisión')
    expect(detalle.body.analisisIa).toHaveLength(1)
  })

  it('exige un comentario para registrar la revisión humana', async () => {
    const detalle = await analista.get(`/api/postulaciones/${postulacion.id}`)
    const idAnalisis = detalle.body.analisisIa[0].id
    expect((await analista.patch(`/api/analisis-ia/${idAnalisis}/revision`).send({ comentario: 'ok' })).status).toBe(400)
    const res = await analista.patch(`/api/analisis-ia/${idAnalisis}/revision`).send({ comentario: 'Coincido; profundizar Excel en la entrevista.' })
    expect(res.body).toMatchObject({ revisado: true, revisadoPor: 'Carolina Muñoz Paredes' })
    expect((await analista.patch('/api/analisis-ia/00000000-0000-4000-8000-999999999999/revision').send({ comentario: 'Comentario suficientemente largo' })).status).toBe(404)
  })

  it('cambia el estado de la postulación y valida el valor', async () => {
    const res = await analista.patch(`/api/postulaciones/${postulacion.id}/estado`).send({ estado: 'No continúa' })
    expect(res.body.estado).toBe('No continúa')
    expect((await analista.patch(`/api/postulaciones/${postulacion.id}/estado`).send({ estado: 'Contratada' })).status).toBe(400)
    expect((await analista.get('/api/postulaciones/00000000-0000-4000-8000-999999999999')).status).toBe(404)
  })
})

describe('Errores del servicio de IA', () => {
  async function analizarCon(opciones) {
    const entorno = await crearEntorno(opciones)
    const analista = await entorno.como('analista')
    const lista = await analista.get('/api/postulaciones')
    return { res: await analista.post(`/api/postulaciones/${lista.body[0].id}/analisis-ia`), entorno, analista, lista }
  }

  it('responde 503 si falta la clave de Gemini', async () => {
    const { res } = await analizarCon({ conIa: false })
    expect(res.status).toBe(503)
    expect(res.body.mensaje).toMatch(/GEMINI_API_KEY/)
  })

  it('responde 503 si Gemini devuelve error, formato inválido o no hay conexión', async () => {
    expect((await analizarCon({ iaFetch: respuestaGemini({}, 429) })).res.body.mensaje).toMatch(/429/)
    expect((await analizarCon({ iaFetch: respuestaGemini('no es json') })).res.body.mensaje).toMatch(/formato inesperado/)
    expect((await analizarCon({ iaFetch: async () => { throw new Error('red') } })).res.status).toBe(503)
    const lenta = async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }) }
    expect((await analizarCon({ iaFetch: lenta })).res.body.mensaje).toMatch(/tardó demasiado/)
  })

  it('avisa cuando el CV no tiene texto legible', async () => {
    const { entorno, analista, lista } = await analizarCon({})
    const ruta = (await entorno.db.query('select cv_ruta from postulaciones where id = $1', [lista.body[0].id])).rows[0].cv_ruta
    entorno.almacenamiento.archivos.set(ruta, Buffer.from('%PDF-roto'))
    const res = await analista.post(`/api/postulaciones/${lista.body[0].id}/analisis-ia`)
    expect(res.status).toBe(400)
  })
})
