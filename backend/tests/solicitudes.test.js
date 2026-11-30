import { beforeAll, describe, expect, it } from 'vitest'
import { CLAVE, crearEntorno } from './helpers.js'

const informeCompleto = (enviar) => ({
  fecha: new Date().toISOString().slice(0, 10),
  categoria: 'Recomendado',
  conclusion: 'Perfil ajustado al cargo y a la familia.',
  competencias: [{ nombre: 'Comunicación', criterio: 'Se expresa con claridad', fortalezas: 'Escucha activa', oportunidades: 'Síntesis escrita' }],
  enviar,
})

describe('Flujo de evaluación psicolaboral', () => {
  let entorno
  let analista
  let evaluador
  let postulacion
  let solicitud
  beforeAll(async () => {
    entorno = await crearEntorno()
    analista = await entorno.como('analista')
    evaluador = await entorno.como('evaluador')
    postulacion = (await analista.get('/api/postulaciones')).body.find((p) => p.postulante.nombre === 'Francisca Lagos Demo')
  })

  it('lista con estado de referencia Pendiente / En proceso / Finalizada y filtra', async () => {
    const todas = await analista.get('/api/solicitudes')
    expect(todas.body).toHaveLength(10)
    const pendientes = await analista.get('/api/solicitudes').query({ estadoGeneral: 'Pendiente' })
    expect(pendientes.body.every((s) => s.etapa === 'Evaluación recibida' && s.estadoGeneral === 'Pendiente')).toBe(true)
    const etapa = await analista.get('/api/solicitudes').query({ etapa: 'Entrevista agendada', evaluadorId: evaluador.usuario.id })
    expect(etapa.body).toHaveLength(2)
    expect((await analista.get('/api/solicitudes').query({ estadoGeneral: 'Cerrada' })).status).toBe(400)
    expect((await analista.get('/api/solicitudes').query({ etapa: 'Otra' })).status).toBe(400)
  })

  it('valida la solicitud y que el responsable sea un evaluador activo', async () => {
    const vacia = await analista.post('/api/solicitudes').send({})
    expect(Object.keys(vacia.body.detalles)).toEqual(expect.arrayContaining(['postulanteId', 'cargo', 'familiaCargo', 'evaluadorId']))
    const base = { postulanteId: postulacion.postulante.id, cargo: 'Analista de Calidad', familiaCargo: 'Profesional B C' }
    const noEvaluador = await analista.post('/api/solicitudes').send({ ...base, evaluadorId: analista.usuario.id })
    expect(noEvaluador.body.detalles.evaluadorId).toMatch(/no existe/)
    const otroPostulante = await analista.post('/api/solicitudes').send({ ...base, evaluadorId: evaluador.usuario.id, postulacionId: postulacion.id, postulanteId: (await analista.get('/api/postulantes')).body.find((p) => p.nombre === 'Diego Muñoz Soto').id })
    expect(otroPostulante.body.detalles.postulacionId).toBeDefined()
    const sinPostulante = await analista.post('/api/solicitudes').send({ ...base, evaluadorId: evaluador.usuario.id, postulanteId: '00000000-0000-4000-8000-999999999999' })
    expect(sinPostulante.body.detalles.postulanteId).toBeDefined()
    expect((await evaluador.post('/api/solicitudes').send(base)).status).toBe(403)
  })

  it('crea la solicitud desde la postulación (queda Pendiente) y deriva la postulación', async () => {
    const res = await analista.post('/api/solicitudes').send({
      postulanteId: postulacion.postulante.id, postulacionId: postulacion.id, cargo: 'Analista de Calidad',
      familiaCargo: 'Profesional B C', evaluadorId: evaluador.usuario.id, observaciones: 'Viene del portal.',
    })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ etapa: 'Evaluación recibida', estadoGeneral: 'Pendiente', evaluador: 'Profesional Evaluador' })
    solicitud = res.body
    const pos = await analista.get(`/api/postulaciones/${postulacion.id}`)
    expect(pos.body).toMatchObject({ estado: 'Derivada a evaluación', solicitudId: solicitud.id })
  })

  it('el Analista puede editar la solicitud antes del informe', async () => {
    const res = await analista.put(`/api/solicitudes/${solicitud.id}`).send({ cargo: 'Analista de Calidad Senior', familiaCargo: 'Profesional B C', evaluadorId: evaluador.usuario.id, observaciones: '' })
    expect(res.body.cargo).toBe('Analista de Calidad Senior')
  })

  it('el Evaluador asignado agenda la entrevista con validaciones', async () => {
    expect((await evaluador.patch(`/api/solicitudes/${solicitud.id}/entrevista`).send({ fecha: '2026-12-01' })).body.detalles.hora).toBeDefined()
    expect((await evaluador.patch(`/api/solicitudes/${solicitud.id}/entrevista`).send({ fecha: '2020-01-01', hora: '10:30' })).body.detalles.fecha).toMatch(/anterior/)
    expect((await analista.patch(`/api/solicitudes/${solicitud.id}/entrevista`).send({ fecha: '2099-01-01', hora: '10:30' })).status).toBe(403)
    const res = await evaluador.patch(`/api/solicitudes/${solicitud.id}/entrevista`).send({ fecha: '2099-01-01', hora: '10:30' })
    expect(res.body).toMatchObject({ etapa: 'Entrevista agendada', estadoGeneral: 'En proceso', entrevista: { fecha: '2099-01-01', hora: '10:30' } })
  })

  it('no permite redactar el informe antes de realizar la entrevista', async () => {
    const res = await evaluador.put(`/api/solicitudes/${solicitud.id}/informe`).send(informeCompleto(false))
    expect(res.status).toBe(409)
    expect((await evaluador.patch(`/api/solicitudes/${solicitud.id}/etapa`).send({ etapa: 'Informe enviado' })).status).toBe(409)
  })

  it('marca la entrevista realizada, guarda borrador y luego envía el informe completo', async () => {
    const realizada = await evaluador.patch(`/api/solicitudes/${solicitud.id}/etapa`).send({ etapa: 'Entrevista realizada' })
    expect(realizada.body.etapa).toBe('Entrevista realizada')
    expect((await evaluador.patch(`/api/solicitudes/${solicitud.id}/entrevista`).send({ fecha: '2099-01-02', hora: '11:00' })).status).toBe(409)

    const borrador = await evaluador.put(`/api/solicitudes/${solicitud.id}/informe`).send({ categoria: '', competencias: [] })
    expect(borrador.body.informe).toMatchObject({ informeEnviado: false })
    expect((await evaluador.put(`/api/solicitudes/${solicitud.id}/informe`).send({ competencias: 'texto' })).status).toBe(400)

    const incompleto = await evaluador.put(`/api/solicitudes/${solicitud.id}/informe`).send({ enviar: true, competencias: [] })
    expect(Object.keys(incompleto.body.detalles)).toEqual(expect.arrayContaining(['categoria', 'conclusion', 'competencias']))

    const enviado = await evaluador.put(`/api/solicitudes/${solicitud.id}/informe`).send(informeCompleto(true))
    expect(enviado.body).toMatchObject({ etapa: 'Informe enviado', estadoGeneral: 'Finalizada', informeRecibido: false })
    expect(enviado.body.fechaEnvio).not.toBeNull()
    expect((await analista.put(`/api/solicitudes/${solicitud.id}`).send({ cargo: 'Otro cargo', familiaCargo: 'Profesional B C', evaluadorId: evaluador.usuario.id })).status).toBe(409)
  })

  it('el Evaluador puede reabrir el informe mientras el Analista no lo reciba', async () => {
    const reabierta = await evaluador.patch(`/api/solicitudes/${solicitud.id}/etapa`).send({ etapa: 'Entrevista realizada' })
    expect(reabierta.body.informe.informeEnviado).toBe(false)
    expect((await analista.patch(`/api/solicitudes/${solicitud.id}/recibido`)).status).toBe(409)
    await evaluador.put(`/api/solicitudes/${solicitud.id}/informe`).send(informeCompleto(true))
  })

  it('el Analista confirma la recepción y ya no se puede reabrir', async () => {
    const res = await analista.patch(`/api/solicitudes/${solicitud.id}/recibido`)
    expect(res.body.informeRecibido).toBe(true)
    const reabrir = await evaluador.patch(`/api/solicitudes/${solicitud.id}/etapa`).send({ etapa: 'Entrevista realizada' })
    expect(reabrir.body.mensaje).toMatch(/ya recibió/)
  })

  it('registra el historial de etapas con el usuario que hizo cada cambio', async () => {
    const res = await analista.get(`/api/solicitudes/${solicitud.id}/historial`)
    expect(res.body.map((h) => h.hacia)).toEqual(['Entrevista agendada', 'Entrevista realizada', 'Informe enviado', 'Entrevista realizada', 'Informe enviado'])
    expect(res.body.every((h) => h.usuario === 'Profesional Evaluador')).toBe(true)
  })

  it('el Evaluador asignado abre el CV desde la solicitud', async () => {
    const res = await evaluador.get(`/api/solicitudes/${solicitud.id}/cv`)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toBe('application/pdf')
    const sinCv = (await analista.get('/api/solicitudes')).body.find((s) => s.candidato.nombre === 'Diego Muñoz Soto')
    expect((await analista.get(`/api/solicitudes/${sinCv.id}/cv`)).status).toBe(404)
    const jefatura = await entorno.como('jefatura')
    expect((await jefatura.get(`/api/solicitudes/${solicitud.id}/cv`)).status).toBe(403)
  })

  it('cada Evaluador ve solo sus solicitudes y Jefatura no recibe datos de contacto', async () => {
    const jefatura = await entorno.como('jefatura')
    await jefatura.post('/api/usuarios').send({ nombre: 'Segunda Evaluadora', correo: 'evaluadora2@aquadata.cl', rol: 'evaluador', password: CLAVE })
    const otra = await entorno.como('evaluadora2')
    expect((await otra.get('/api/solicitudes')).body).toHaveLength(0)
    expect((await otra.get(`/api/solicitudes/${solicitud.id}`)).status).toBe(403)
    expect((await otra.patch(`/api/solicitudes/${solicitud.id}/entrevista`).send({ fecha: '2099-01-01', hora: '10:00' })).status).toBe(403)

    const vista = await jefatura.get(`/api/solicitudes/${solicitud.id}`)
    expect(vista.body.candidato).toEqual({ nombre: 'Francisca Lagos Demo' })
    expect(vista.body.analistaCorreo).toBe('')
    expect((await analista.get(`/api/solicitudes/${solicitud.id}`)).body.candidato.rut).toBe('15.678.901-1')
    expect((await analista.get('/api/solicitudes/00000000-0000-4000-8000-999999999999')).status).toBe(404)
  })
})
