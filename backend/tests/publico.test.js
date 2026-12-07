import { beforeAll, describe, expect, it } from 'vitest'
import { OFERTAS_DEMO } from '../src/db/semilla.js'
import { crearEntorno, pdfDePrueba } from './helpers.js'

const OFERTA = OFERTAS_DEMO[0].id
const BORRADOR = OFERTAS_DEMO.find((o) => !o.publicada).id

function postular(entorno, campos = {}, archivo = { buffer: pdfDePrueba(), nombre: 'mi_cv.pdf', tipo: 'application/pdf' }, oferta = OFERTA) {
  const datos = {
    nombre: 'Catalina Fuentes Barría', rut: '17.234.567-0', correo: 'catalina.fuentes@ejemplo.cl',
    telefono: '+56 9 8765 4321', consentimiento: 'true', ...campos,
  }
  const req = entorno.api().post(`/api/public/ofertas/${oferta}/postulaciones`)
  Object.entries(datos).forEach(([k, v]) => { if (v !== undefined) req.field(k, v) })
  if (archivo) req.attach('cv', archivo.buffer, { filename: archivo.nombre, contentType: archivo.tipo })
  return req
}

describe('Portal público de ofertas', () => {
  let entorno
  beforeAll(async () => { entorno = await crearEntorno() })

  it('lista solo las ofertas publicadas, sin datos internos', async () => {
    const res = await entorno.api().get('/api/public/ofertas')
    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(OFERTAS_DEMO.filter((o) => o.publicada).length)
    expect(res.body[0]).not.toHaveProperty('totalPostulaciones')
    expect(res.body[0]).toHaveProperty('sueldoMin')
  })

  it('busca por texto y filtra por familia y modalidad', async () => {
    const texto = await entorno.api().get('/api/public/ofertas').query({ q: 'calidad' })
    expect(texto.body.map((o) => o.cargo)).toContain('Analista de Calidad')
    const familia = await entorno.api().get('/api/public/ofertas').query({ familia: 'Técnico A' })
    expect(familia.body.every((o) => o.familiaCargo === 'Técnico A')).toBe(true)
    const modalidad = await entorno.api().get('/api/public/ofertas').query({ modalidad: 'Híbrida' })
    expect(modalidad.body).toHaveLength(1)
  })

  it('rechaza filtros con valores inexistentes', async () => {
    expect((await entorno.api().get('/api/public/ofertas').query({ familia: 'Otra' })).status).toBe(400)
    expect((await entorno.api().get('/api/public/ofertas').query({ modalidad: 'Mixta' })).status).toBe(400)
  })

  it('muestra el detalle de una oferta publicada y oculta los borradores', async () => {
    const detalle = await entorno.api().get(`/api/public/ofertas/${OFERTA}`)
    expect(detalle.body.requisitos).toMatch(/Ingeniería/)
    expect((await entorno.api().get(`/api/public/ofertas/${BORRADOR}`)).status).toBe(404)
  })
})

describe('Postulación con CV', () => {
  let entorno
  beforeAll(async () => { entorno = await crearEntorno() })

  it('registra la postulación y guarda el CV en una carpeta privada con nombre e id único', async () => {
    const res = await postular(entorno)
    expect(res.status).toBe(201)
    expect(res.body.folio).toMatch(/[0-9a-f-]{36}/)
    const { rows } = await entorno.db.query('select * from postulaciones where id = $1', [res.body.folio])
    expect(rows[0].cv_carpeta).toBe(`Catalina_Fuentes_Barria_${res.body.folio}`)
    expect(entorno.almacenamiento.archivos.has(rows[0].cv_ruta)).toBe(true)
    const { rows: postulantes } = await entorno.db.query('select origen, rut from postulantes where id = $1', [rows[0].postulante_id])
    expect(postulantes[0]).toEqual({ origen: 'Externo', rut: '17.234.567-0' })
  })

  it('no permite postular dos veces a la misma oferta con el mismo RUT', async () => {
    const res = await postular(entorno, { rut: '17234567-0' })
    expect(res.status).toBe(409)
  })

  it('reutiliza al postulante existente si postula a otra oferta', async () => {
    const res = await postular(entorno, {}, undefined, OFERTAS_DEMO[1].id)
    expect(res.status).toBe(201)
    const { rows } = await entorno.db.query("select count(*)::int as n from postulantes where rut = '17.234.567-0'")
    expect(rows[0].n).toBe(1)
  })

  it('valida datos, consentimiento y adjunto obligatorio', async () => {
    const res = await postular(entorno, { rut: '11.111.111-2', correo: 'malo', telefono: '123', nombre: 'A', consentimiento: undefined }, null)
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.detalles)).toEqual(expect.arrayContaining(['rut', 'correo', 'telefono', 'nombre', 'consentimiento', 'cv']))
  })

  it('rechaza archivos que no son PDF (415) aunque digan .pdf', async () => {
    const falso = await postular(entorno, { rut: '15.234.871-1' }, { buffer: Buffer.from('hola'), nombre: 'cv.pdf', tipo: 'application/pdf' })
    expect(falso.status).toBe(415)
    const word = await postular(entorno, { rut: '15.234.871-1' }, { buffer: Buffer.from('PK..'), nombre: 'cv.docx', tipo: 'application/msword' })
    expect(word.status).toBe(415)
  })

  it('rechaza CV de más de 5 MB (413)', async () => {
    const grande = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024 + 10)])
    const res = await postular(entorno, { rut: '15.234.871-1' }, { buffer: grande, nombre: 'cv.pdf', tipo: 'application/pdf' })
    expect(res.status).toBe(413)
  })

  it('no acepta postulaciones a ofertas no publicadas', async () => {
    const res = await postular(entorno, {}, undefined, OFERTAS_DEMO.find((o) => !o.publicada).id)
    expect(res.status).toBe(404)
  })

  it('si falla el guardado del CV, revierte la postulación', async () => {
    const original = entorno.almacenamiento.guardar
    entorno.almacenamiento.guardar = async () => { throw new Error('disco lleno') }
    const res = await postular(entorno, { nombre: 'Prueba Reversa', rut: '15.678.901-1', correo: 'reversa@ejemplo.cl' }, undefined, OFERTAS_DEMO[2].id)
    entorno.almacenamiento.guardar = original
    expect(res.status).toBe(500)
    const { rows } = await entorno.db.query("select count(*)::int as n from postulaciones where oferta_id = $1", [OFERTAS_DEMO[2].id])
    expect(rows[0].n).toBe(0)
  })
})
