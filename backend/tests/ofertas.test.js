import { beforeAll, describe, expect, it } from 'vitest'
import { OFERTAS_DEMO } from '../src/db/semilla.js'
import { crearEntorno, ofertaValida } from './helpers.js'

describe('Administración de ofertas', () => {
  let entorno
  let analista
  beforeAll(async () => {
    entorno = await crearEntorno()
    analista = await entorno.como('analista')
  })

  it('lista todas las ofertas con su total de postulaciones y filtra por publicada', async () => {
    const todas = await analista.get('/api/ofertas')
    expect(todas.body).toHaveLength(OFERTAS_DEMO.length)
    expect(todas.body.find((o) => o.id === OFERTAS_DEMO[0].id).totalPostulaciones).toBe(2)
    const borradores = await analista.get('/api/ofertas').query({ publicada: 'false' })
    expect(borradores.body.every((o) => !o.publicada)).toBe(true)
  })

  it('crea una oferta como borrador y la publica registrando la fecha', async () => {
    const creada = await analista.post('/api/ofertas').send(ofertaValida)
    expect(creada.status).toBe(201)
    expect(creada.body).toMatchObject({ publicada: false, fechaPublicacion: null, totalPostulaciones: 0 })

    const publicada = await analista.patch(`/api/ofertas/${creada.body.id}/publicacion`).send({ publicada: true })
    expect(publicada.body.publicada).toBe(true)
    expect(publicada.body.fechaPublicacion).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const portal = await entorno.api().get(`/api/public/ofertas/${creada.body.id}`)
    expect(portal.status).toBe(200)

    const despublicada = await analista.patch(`/api/ofertas/${creada.body.id}/publicacion`).send({ publicada: false })
    expect(despublicada.body.publicada).toBe(false)
    expect((await entorno.api().get(`/api/public/ofertas/${creada.body.id}`)).status).toBe(404)
  })

  it('puede crearse publicada de inmediato', async () => {
    const res = await analista.post('/api/ofertas').send({ ...ofertaValida, publicada: true })
    expect(res.body.publicada).toBe(true)
    expect(res.body.fechaPublicacion).not.toBeNull()
  })

  it('valida todos los campos obligatorios y el rango de sueldo', async () => {
    const res = await analista.post('/api/ofertas').send({ cargo: 'X', modalidad: 'Mixta', cupos: 0, sueldoMin: 900, sueldoMax: 100, fechaPublicacion: '25-11-2026' })
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.detalles)).toEqual(expect.arrayContaining([
      'cargo', 'familiaCargo', 'ubicacion', 'modalidad', 'cupos', 'descripcion', 'funciones', 'requisitos', 'beneficios', 'sueldoMax', 'fechaPublicacion',
    ]))
    const sinSueldo = await analista.post('/api/ofertas').send({ ...ofertaValida, sueldoMin: 'abc', sueldoMax: null })
    expect(sinSueldo.body.detalles).toHaveProperty('sueldoMin')
    expect(sinSueldo.body.detalles).toHaveProperty('sueldoMax')
  })

  it('edita una oferta y responde 404 si no existe', async () => {
    const id = OFERTAS_DEMO[3].id
    const res = await analista.put(`/api/ofertas/${id}`).send({ ...ofertaValida, cargo: 'Supervisor/a de Turno Noche', cupos: 3 })
    expect(res.body).toMatchObject({ cargo: 'Supervisor/a de Turno Noche', cupos: 3 })
    expect((await analista.get('/api/ofertas/00000000-0000-4000-8000-999999999999')).status).toBe(404)
    expect((await analista.get('/api/ofertas/no-es-uuid')).status).toBe(400)
  })

  it('exige un booleano para publicar', async () => {
    const res = await analista.patch(`/api/ofertas/${OFERTAS_DEMO[0].id}/publicacion`).send({ publicada: 'si' })
    expect(res.status).toBe(400)
  })

  it('no elimina ofertas con postulaciones, pero sí las que no tienen', async () => {
    expect((await analista.delete(`/api/ofertas/${OFERTAS_DEMO[0].id}`)).status).toBe(409)
    const nueva = await analista.post('/api/ofertas').send(ofertaValida)
    expect((await analista.delete(`/api/ofertas/${nueva.body.id}`)).status).toBe(204)
  })

  it('Jefatura también administra ofertas, pero el Evaluador recibe 403', async () => {
    const jefatura = await entorno.como('jefatura')
    expect((await jefatura.get('/api/ofertas')).status).toBe(200)
    const evaluador = await entorno.como('evaluador')
    const res = await evaluador.post('/api/ofertas').send(ofertaValida)
    expect(res.status).toBe(403)
    expect(res.body.codigo).toBe('PROHIBIDO')
  })
})
