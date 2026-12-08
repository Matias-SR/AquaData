import { beforeAll, describe, expect, it } from 'vitest'
import { CLAVE, ENV_INTEGRACIONES, crearEntorno, crearServiciosFalsos, ofertaValida, pdfDePrueba } from './helpers.js'
import { hoyChile, sumarDias } from '../src/utils/validaciones.js'

const enTresDias = sumarDias(hoyChile(), 3)
const enCuatroDias = sumarDias(hoyChile(), 4)
const correosA = (llamadas) => llamadas.filter((l) => l.url === 'https://api.resend.com/emails')

const postular = (entorno, ofertaId, datos = {}) => entorno.api()
  .post(`/api/public/ofertas/${ofertaId}/postulaciones`)
  .field('nombre', datos.nombre ?? 'Martina Cárcamo Leiva')
  .field('rut', datos.rut ?? '18.765.432-7')
  .field('correo', datos.correo ?? 'martina.carcamo@ejemplo.cl')
  .field('telefono', '+56 9 8765 4321')
  .field('consentimiento', 'true')
  .attach('cv', pdfDePrueba(['CV ficticio', 'Técnica en acuicultura con 4 años de experiencia.']), { filename: 'CV.pdf', contentType: 'application/pdf' })

describe('EFT · Postulación, carpeta privada y correos con Resend', () => {
  let entorno
  let falsos
  let analista
  beforeAll(async () => {
    falsos = crearServiciosFalsos()
    entorno = await crearEntorno({ fetchImpl: falsos.fetchImpl, env: ENV_INTEGRACIONES })
    analista = await entorno.como('analista')
  })

  it('al postular crea la carpeta con el CV y envía confirmación al postulante y aviso al analista', async () => {
    const res = await postular(entorno, '00000000-0000-4000-8000-000000000004')
    expect(res.status).toBe(201)
    const correos = correosA(falsos.llamadas)
    expect(correos).toHaveLength(2)
    // Modo prueba: todo llega al destinatario autorizado, con la dirección original indicada en el correo.
    expect(correos.every((c) => c.cuerpo.to[0] === 'aquadata26@gmail.com')).toBe(true)
    expect(correos[0].cuerpo.subject).toBe('[Prueba] Recibimos tu postulación a Supervisor/a de Turno')
    expect(correos[0].cuerpo.html).toMatch(/martina\.carcamo@ejemplo\.cl/)
    expect(correos[1].cuerpo.html).toMatch(/https:\/\/aquadata\.test\/postulaciones\//)
    expect(correos.every((c) => !c.cuerpo.attachments)).toBe(true)
    expect(correos[0].headers.Authorization).toBe('Bearer re_prueba')
    // Resend rechaza etiquetas con tildes o espacios.
    expect(correos.map((c) => c.cuerpo.tags[0].value)).toEqual(['Confirmacion_de_postulacion', 'Nueva_postulacion'])

    const { rows } = await entorno.db.query('select * from notificaciones order by created_at')
    expect(rows.map((r) => [r.evento, r.estado])).toEqual([['Confirmación de postulación', 'Enviado'], ['Nueva postulación', 'Enviado']])
    expect(rows[0]).toMatchObject({ destinatario: 'martina.carcamo@ejemplo.cl', enviado_a: 'aquadata26@gmail.com', proveedor_id: 'correo-1' })

    const detalle = await analista.get(`/api/postulaciones/${res.body.folio}`)
    expect(detalle.body.archivos).toEqual([expect.objectContaining({ tipo: 'CV', carpeta: `Martina_Carcamo_Leiva_${res.body.folio}` })])
  })

  it('el registro de notificaciones lo consultan Analista y Jefatura, no el Evaluador', async () => {
    const lista = await analista.get('/api/notificaciones')
    expect(lista.body.configuracion).toEqual({ resend: true, modoPrueba: true })
    expect(lista.body.notificaciones.length).toBeGreaterThanOrEqual(2)
    expect((await analista.get('/api/notificaciones').query({ estado: 'Error' })).body.notificaciones).toHaveLength(0)
    expect((await analista.get('/api/notificaciones').query({ estado: 'Raro' })).status).toBe(400)
    expect((await (await entorno.como('jefatura')).get('/api/notificaciones')).status).toBe(200)
    expect((await (await entorno.como('evaluador')).get('/api/notificaciones')).status).toBe(403)
  })

  it('al descartar una postulación avisa con respeto y no permite revertir una derivada', async () => {
    const postulacion = (await analista.get('/api/postulaciones')).body.find((p) => p.postulante.nombre === 'Rodrigo Saavedra Ulloa')
    const antes = correosA(falsos.llamadas).length
    const res = await analista.patch(`/api/postulaciones/${postulacion.id}/estado`).send({ estado: 'No continúa' })
    expect(res.body.estado).toBe('No continúa')
    const correo = correosA(falsos.llamadas)[antes]
    expect(correo.cuerpo.subject).toMatch(/Resultado de tu postulación/)
    expect(correo.cuerpo.text).toMatch(/agradecer sinceramente/)
    // Repetir el mismo estado no reenvía el correo.
    await analista.patch(`/api/postulaciones/${postulacion.id}/estado`).send({ estado: 'No continúa' })
    expect(correosA(falsos.llamadas)).toHaveLength(antes + 1)

    const otra = (await analista.get('/api/postulaciones')).body.find((p) => p.postulante.nombre === 'Francisca Lagos Bustamante')
    const evaluador = (await analista.get('/api/usuarios/directorio')).body.find((u) => u.rol === 'evaluador')
    await analista.post('/api/solicitudes').send({
      postulanteId: otra.postulante.id, postulacionId: otra.id, cargo: 'Analista de Calidad', familiaCargo: 'Profesional B C', evaluadorId: evaluador.id,
    })
    expect((await analista.patch(`/api/postulaciones/${otra.id}/estado`).send({ estado: 'Recibida' })).status).toBe(409)
  })
})

describe('EFT · Errores de Resend', () => {
  it('si Resend rechaza el envío, la postulación se guarda igual y el error queda registrado', async () => {
    const falsos = crearServiciosFalsos({ resendFalla: true })
    const entorno = await crearEntorno({ fetchImpl: falsos.fetchImpl, env: ENV_INTEGRACIONES })
    expect((await postular(entorno, '00000000-0000-4000-8000-000000000003')).status).toBe(201)
    const { rows } = await entorno.db.query("select estado, error from notificaciones where evento = 'Confirmación de postulación'")
    expect(rows[0]).toMatchObject({ estado: 'Error', error: expect.stringMatching(/testing emails/) })
  })

  it('registra la falta de conexión y omite el envío si Resend no está configurado', async () => {
    const sinRed = await crearEntorno({ fetchImpl: crearServiciosFalsos({ resendFalla: 'red' }).fetchImpl, env: ENV_INTEGRACIONES })
    await postular(sinRed, '00000000-0000-4000-8000-000000000003')
    expect((await sinRed.db.query('select error from notificaciones limit 1')).rows[0].error).toMatch(/conectar con Resend/)

    const sinClave = await crearEntorno()
    await postular(sinClave, '00000000-0000-4000-8000-000000000003')
    const { rows } = await sinClave.db.query('select estado, error from notificaciones limit 1')
    expect(rows[0]).toMatchObject({ estado: 'Omitido', error: expect.stringMatching(/RESEND_API_KEY/) })
    expect((await sinClave.api().get('/api/salud')).body).toMatchObject({ correo: 'sin configurar', calendario: 'sin configurar' })
  })
})

describe('EFT · Reserva en Google Calendar con Meet, bitácora y carpeta', () => {
  let entorno
  let falsos
  let analista
  let evaluador
  let solicitud
  beforeAll(async () => {
    falsos = crearServiciosFalsos()
    entorno = await crearEntorno({ fetchImpl: falsos.fetchImpl, env: ENV_INTEGRACIONES })
    analista = await entorno.como('analista')
    evaluador = await entorno.como('evaluador')
    const postulacion = (await analista.get('/api/postulaciones')).body.find((p) => p.postulante.nombre === 'Francisca Lagos Bustamante')
    const creada = await analista.post('/api/solicitudes').send({
      postulanteId: postulacion.postulante.id, postulacionId: postulacion.id, cargo: 'Analista de Calidad',
      familiaCargo: 'Profesional B C', evaluadorId: evaluador.usuario.id, fechaLimite: sumarDias(hoyChile(), 12),
    })
    solicitud = creada.body
  })

  it('al crear la solicitud fija el plazo, deja traza en la bitácora y avisa al evaluador', async () => {
    expect(solicitud).toMatchObject({ fechaLimite: sumarDias(hoyChile(), 12), diasRestantes: 12, atrasada: false, reserva: null })
    const aviso = correosA(falsos.llamadas).at(-1)
    expect(aviso.cuerpo.subject).toBe('[Prueba] Nueva evaluación asignada: Analista de Calidad')
    expect(aviso.cuerpo.html).toMatch(/evaluador@aquachile\.cl/)
    const bitacora = await analista.get(`/api/solicitudes/${solicitud.id}/bitacora`)
    expect(bitacora.body[0]).toMatchObject({ tipo: 'Cambio de estado', autor: 'Carolina Muñoz Paredes' })
    const pasado = await analista.post('/api/solicitudes').send({ postulanteId: solicitud.postulanteId, cargo: 'X cargo', familiaCargo: 'Técnico A', evaluadorId: evaluador.usuario.id, fechaLimite: '2020-01-01' })
    expect(pasado.body.detalles.fechaLimite).toMatch(/pasado/)
  })

  it('agenda la entrevista creando el evento con Meet e invitados de prueba, y lo guarda en la base', async () => {
    const res = await analista.post(`/api/solicitudes/${solicitud.id}/reserva`).send({ fecha: enTresDias, hora: '10:00', duracionMin: 60 })
    expect(res.status).toBe(201)
    expect(res.body.etapa).toBe('Entrevista agendada')
    expect(res.body.reserva).toMatchObject({
      estado: 'Agendada', fecha: enTresDias, hora: '10:00', duracionMin: 60, sincronizada: true,
      meetUrl: expect.stringMatching(/^https:\/\/meet\.google\.com\//), googleEventId: expect.any(String),
    })
    expect(res.body.reserva.invitados.map((i) => i.correo)).toEqual(['aquadata26+candidato@gmail.com', 'aquadata26+evaluador@gmail.com'])

    const token = falsos.llamadas.find((l) => l.url.includes('oauth2'))
    expect(token.cuerpo).toMatch(/grant_type=refresh_token/)
    const creacion = falsos.llamadas.find((l) => l.metodo === 'POST' && l.url.includes('/events'))
    expect(creacion.url).toMatch(/conferenceDataVersion=1&sendUpdates=all/)
    expect(creacion.cuerpo.conferenceData.createRequest.conferenceSolutionKey.type).toBe('hangoutsMeet')
    expect(creacion.cuerpo.start).toEqual({ dateTime: `${enTresDias}T10:00:00`, timeZone: 'America/Santiago' })
    expect(creacion.cuerpo.end.dateTime).toBe(`${enTresDias}T11:00:00`)
    expect(creacion.cuerpo.description).not.toMatch(/15\.678\.901/)

    const correo = correosA(falsos.llamadas).at(-1)
    expect(correo.cuerpo.subject).toMatch(/Tu entrevista para Analista de Calidad fue agendada/)
    expect(correo.cuerpo.html).toMatch(/meet\.google\.com/)
  })

  it('consulta la reserva y comprueba que coincide con Google Calendar', async () => {
    const res = await evaluador.get(`/api/solicitudes/${solicitud.id}/reserva`).query({ sincronizar: 'true' })
    expect(res.body.consistente).toBe(true)
    expect(res.body.google.meetUrl).toBe(res.body.reserva.meetUrl)
    expect((await evaluador.get(`/api/solicitudes/${solicitud.id}/reserva`)).body.google).toBeNull()
  })

  it('reprograma el mismo evento (sin duplicarlo) y mantiene la consistencia', async () => {
    expect((await analista.put(`/api/solicitudes/${solicitud.id}/reserva`).send({ fecha: enTresDias, hora: '10:00', duracionMin: 60 })).status).toBe(409)
    const res = await evaluador.put(`/api/solicitudes/${solicitud.id}/reserva`).send({ fecha: enCuatroDias, hora: '15:30' })
    expect(res.status).toBe(200)
    expect(res.body.reserva).toMatchObject({ estado: 'Reprogramada', fecha: enCuatroDias, hora: '15:30', reprogramaciones: 1, duracionMin: 60 })
    expect(res.body.entrevista).toEqual({ fecha: enCuatroDias, hora: '15:30' })
    expect(falsos.eventos.size).toBe(1)
    expect(falsos.llamadas.some((l) => l.metodo === 'PATCH')).toBe(true)
    expect(correosA(falsos.llamadas).at(-1).cuerpo.subject).toMatch(/Reprogramamos/)
    const consulta = await analista.get(`/api/solicitudes/${solicitud.id}/reserva`).query({ sincronizar: 'true' })
    expect(consulta.body.consistente).toBe(true)
    const bitacora = (await analista.get(`/api/solicitudes/${solicitud.id}/bitacora`)).body
    expect(bitacora.filter((b) => b.tipo === 'Agenda').map((b) => b.texto.split(' para')[0])).toEqual(['Entrevista reprogramada', 'Entrevista agendada'])
  })

  it('la agenda lista las reservas según el rol y oculta el enlace a Jefatura', async () => {
    const delAnalista = await analista.get('/api/reservas').query({ desde: hoyChile() })
    expect(delAnalista.body.find((r) => r.solicitudId === solicitud.id)).toMatchObject({ candidato: 'Francisca Lagos Bustamante', meetUrl: expect.any(String) })
    const deJefatura = await (await entorno.como('jefatura')).get('/api/reservas')
    expect(deJefatura.body.every((r) => r.meetUrl === null && r.invitados.length === 0)).toBe(true)
    const otraEvaluadora = await entorno.como('evaluador2')
    expect((await otraEvaluadora.get('/api/reservas')).body.every((r) => r.solicitudId !== solicitud.id)).toBe(true)
    expect((await analista.get('/api/reservas').query({ hasta: 'mañana' })).status).toBe(400)
  })

  it('la bitácora admite observaciones de analista y evaluador asignado, no de Jefatura', async () => {
    const nueva = await evaluador.post(`/api/solicitudes/${solicitud.id}/bitacora`).send({ texto: 'Candidata confirma asistencia por correo.' })
    expect(nueva.status).toBe(201)
    expect(nueva.body).toMatchObject({ tipo: 'Observación', autor: 'Patricio Soto Venegas' })
    expect((await analista.post(`/api/solicitudes/${solicitud.id}/bitacora`).send({ texto: 'ok' })).status).toBe(400)
    expect((await (await entorno.como('jefatura')).post(`/api/solicitudes/${solicitud.id}/bitacora`).send({ texto: 'Intento de Jefatura' })).status).toBe(403)
    const jefaturaLee = await (await entorno.como('jefatura')).get(`/api/solicitudes/${solicitud.id}/bitacora`)
    expect(jefaturaLee.body.length).toBeGreaterThanOrEqual(4)
  })

  it('el evaluador toma notas en tiempo real; la transcripción exige autorización y queda como PDF en la carpeta', async () => {
    const sinPermiso = await evaluador.put(`/api/solicitudes/${solicitud.id}/notas`).send({ texto: 'Dictado...', incluyeTranscripcion: true })
    expect(sinPermiso.body.detalles.consentimiento).toBeDefined()
    expect((await evaluador.put(`/api/solicitudes/${solicitud.id}/notas`).send({ texto: '   ' })).status).toBe(400)
    expect((await analista.put(`/api/solicitudes/${solicitud.id}/notas`).send({ texto: 'Nota del analista' })).status).toBe(403)
    const ok = await evaluador.put(`/api/solicitudes/${solicitud.id}/notas`).send({ texto: 'Se presenta puntual.\nRelata experiencia en HACCP.', incluyeTranscripcion: true, consentimiento: true })
    expect(ok.status).toBe(200)
    await evaluador.put(`/api/solicitudes/${solicitud.id}/notas`).send({ texto: 'Se presenta puntual.\nRelata experiencia en HACCP.\nCierre cordial.' })
    expect((await analista.get(`/api/solicitudes/${solicitud.id}/notas`)).body.texto).toMatch(/Cierre cordial/)

    const carpeta = await analista.get(`/api/solicitudes/${solicitud.id}/archivos`)
    expect(carpeta.body.carpeta).toMatch(/^Francisca_Lagos_Bustamante_/)
    expect(carpeta.body.archivos.map((a) => a.tipo)).toEqual(['CV', 'Notas de entrevista'])
    const notas = carpeta.body.archivos[1]
    const descarga = await analista.get(`/api/solicitudes/${solicitud.id}/archivos/${notas.id}`)
    expect(descarga.headers['content-type']).toBe('application/pdf')
    expect(descarga.headers['cache-control']).toMatch(/no-store/)
    expect((await analista.get(`/api/solicitudes/${solicitud.id}/archivos/00000000-0000-4000-8000-999999999999`)).status).toBe(404)
    expect((await (await entorno.como('jefatura')).get(`/api/solicitudes/${solicitud.id}/archivos`)).status).toBe(403)
    expect((await entorno.api().get(`/api/solicitudes/${solicitud.id}/archivos/${notas.id}`)).status).toBe(401)
  })

  it('sube una transcripción validando formato, tamaño y autorización', async () => {
    const subir = (agente, { tipo = 'Transcripción', consentimiento = 'true', contenido = Buffer.from('Entrevistadora: Buenos días.\nCandidata: Hola.'), nombre = 'transcripcion.txt', mime = 'text/plain' } = {}) => {
      const req = agente.post(`/api/solicitudes/${solicitud.id}/archivos`).field('tipo', tipo)
      if (consentimiento) req.field('consentimiento', consentimiento)
      return req.attach('archivo', contenido, { filename: nombre, contentType: mime })
    }
    expect((await subir(evaluador, { consentimiento: null })).body.detalles.consentimiento).toBeDefined()
    expect((await subir(evaluador, { tipo: 'Otro' })).body.detalles.tipo).toBeDefined()
    expect((await subir(evaluador, { nombre: 'virus.exe', mime: 'application/octet-stream' })).status).toBe(415)
    expect((await subir(analista)).status).toBe(403)
    const txt = await subir(evaluador)
    expect(txt.status).toBe(201)
    expect(txt.body).toMatchObject({ tipo: 'Transcripción', tipoMime: 'application/pdf', subidoPor: 'Patricio Soto Venegas' })
    const pdf = await subir(evaluador, { tipo: 'Notas de entrevista', contenido: pdfDePrueba(['Notas escaneadas']), nombre: 'notas.pdf', mime: 'application/pdf' })
    expect(pdf.status).toBe(201)
    const sinArchivo = await evaluador.post(`/api/solicitudes/${solicitud.id}/archivos`).field('tipo', 'Transcripción').field('consentimiento', 'true')
    expect(sinArchivo.body.detalles.archivo).toMatch(/Adjunta/)
  })

  it('al realizar la entrevista y enviar el informe: avisos por correo y el informe queda en la carpeta', async () => {
    await evaluador.patch(`/api/solicitudes/${solicitud.id}/etapa`).send({ etapa: 'Entrevista realizada' })
    expect(correosA(falsos.llamadas).at(-1).cuerpo.subject).toMatch(/sigue avanzando/)
    const res = await evaluador.put(`/api/solicitudes/${solicitud.id}/informe`).send({
      enviar: true, fecha: hoyChile(), categoria: 'Recomendado', conclusion: 'Perfil ajustado a las exigencias del cargo.',
      competencias: [{ criterio: 'Orientación a la calidad', fortalezas: 'Conoce HACCP en detalle', oportunidades: 'Excel avanzado' }],
    })
    expect(res.body.etapa).toBe('Informe enviado')
    const aviso = correosA(falsos.llamadas).at(-1)
    expect(aviso.cuerpo.subject).toBe('[Prueba] Informe psicolaboral listo: Francisca Lagos Bustamante')
    expect(aviso.cuerpo.attachments).toBeUndefined()
    const carpeta = await analista.get(`/api/solicitudes/${solicitud.id}/archivos`)
    expect(carpeta.body.archivos.map((a) => a.tipo)).toContain('Informe psicolaboral')
    const reserva = await entorno.db.query('select estado from reservas where solicitud_id = $1', [solicitud.id])
    expect(reserva.rows[0].estado).toBe('Realizada')
    const notificaciones = await analista.get(`/api/solicitudes/${solicitud.id}/notificaciones`)
    expect(notificaciones.body.map((n) => n.evento)).toEqual(expect.arrayContaining(['Asignación de evaluación', 'Entrevista agendada', 'Entrevista reprogramada', 'Avance del proceso', 'Informe enviado']))
    expect((await analista.patch(`/api/solicitudes/${solicitud.id}/recibido`)).body.informeRecibido).toBe(true)
  })

  it('no reasigna una solicitud con entrevista agendada y avisa al nuevo evaluador al reasignar', async () => {
    const diego = (await analista.get('/api/solicitudes')).body.find((s) => s.candidato.nombre === 'Diego Muñoz Soto')
    const evaluadora2 = await entorno.como('evaluador2')
    const conAgenda = await analista.put(`/api/solicitudes/${diego.id}`).send({ cargo: diego.cargo, familiaCargo: diego.familiaCargo, evaluadorId: evaluadora2.usuario.id })
    expect(conAgenda.status).toBe(409)
    const tomas = (await analista.get('/api/solicitudes')).body.find((s) => s.candidato.nombre === 'Sebastián Pino Araya')
    expect(tomas.atrasada).toBe(true)
    const res = await analista.put(`/api/solicitudes/${tomas.id}`).send({
      cargo: tomas.cargo, familiaCargo: tomas.familiaCargo, evaluadorId: evaluadora2.usuario.id, fechaLimite: sumarDias(hoyChile(), 5),
    })
    expect(res.body).toMatchObject({ evaluador: 'Daniela Ruiz Ortega', atrasada: false, diasRestantes: 5 })
    expect(correosA(falsos.llamadas).at(-1).cuerpo.subject).toMatch(/Nueva evaluación asignada/)
    // Mantener el plazo vencido sin cambiarlo es válido.
    const mismo = await analista.put(`/api/solicitudes/${diego.id}`).send({ cargo: diego.cargo, familiaCargo: diego.familiaCargo, evaluadorId: diego.evaluadorId, fechaLimite: diego.fechaLimite })
    expect(mismo.status).toBe(200)
  })
})

describe('EFT · Consistencia cuando Google Calendar falla', () => {
  it('si Google falla no se guarda la reserva ni cambia la etapa', async () => {
    const falsos = crearServiciosFalsos({ googleFalla: true })
    const entorno = await crearEntorno({ fetchImpl: falsos.fetchImpl, env: ENV_INTEGRACIONES })
    const evaluador = await entorno.como('evaluador')
    const pendiente = (await evaluador.get('/api/solicitudes')).body.find((s) => s.etapa === 'Evaluación recibida')
    const res = await evaluador.post(`/api/solicitudes/${pendiente.id}/reserva`).send({ fecha: enTresDias, hora: '09:00' })
    expect(res.status).toBe(503)
    expect(res.body.mensaje).toMatch(/Google Calendar rechazó/)
    const despues = await evaluador.get(`/api/solicitudes/${pendiente.id}`)
    expect(despues.body).toMatchObject({ etapa: 'Evaluación recibida', reserva: null })
    expect((await evaluador.put(`/api/solicitudes/${pendiente.id}/reserva`).send({ fecha: enTresDias, hora: '09:00' })).status).toBe(409)
    expect((await evaluador.get(`/api/solicitudes/${pendiente.id}/reserva`)).status).toBe(404)
  })

  it('informa si la autorización de Google expiró', async () => {
    const entorno = await crearEntorno({ fetchImpl: crearServiciosFalsos({ googleFalla: 'token' }).fetchImpl, env: ENV_INTEGRACIONES })
    const analista = await entorno.como('analista')
    const pendiente = (await analista.get('/api/solicitudes')).body.find((s) => s.etapa === 'Evaluación recibida')
    const res = await analista.post(`/api/solicitudes/${pendiente.id}/reserva`).send({ fecha: enTresDias, hora: '09:00' })
    expect(res.body.mensaje).toMatch(/GOOGLE_REFRESH_TOKEN/)
  })

  it('la reserva de demostración se sincroniza con Google al reprogramarla', async () => {
    const falsos = crearServiciosFalsos({ meetPendiente: true })
    const entorno = await crearEntorno({ fetchImpl: falsos.fetchImpl, env: ENV_INTEGRACIONES })
    const analista = await entorno.como('analista')
    const agendada = (await analista.get('/api/solicitudes')).body.find((s) => s.etapa === 'Entrevista agendada')
    expect(agendada.reserva).toMatchObject({ sincronizada: false, googleEventId: null })
    const res = await analista.put(`/api/solicitudes/${agendada.id}/reserva`).send({ fecha: enCuatroDias, hora: '11:00' })
    // Meet se creó un instante después: el backend volvió a consultar el evento.
    expect(res.body.reserva).toMatchObject({ sincronizada: true, meetUrl: 'https://meet.google.com/tarde-1', reprogramaciones: 1 })
  })
})

describe('EFT · Cierre de ofertas', () => {
  let entorno
  let falsos
  let analista
  beforeAll(async () => {
    falsos = crearServiciosFalsos()
    entorno = await crearEntorno({ fetchImpl: falsos.fetchImpl, env: ENV_INTEGRACIONES })
    analista = await entorno.como('analista')
  })

  it('muestra fechas, vacantes y estado; Jefatura solo consulta', async () => {
    const ofertas = (await analista.get('/api/ofertas')).body
    expect(ofertas.map((o) => o.estado).sort()).toEqual(['Borrador', 'Cerrada', 'Publicada', 'Publicada', 'Publicada', 'Publicada', 'Publicada'])
    const publica = (await entorno.api().get('/api/public/ofertas')).body[0]
    expect(publica).toMatchObject({ vacantes: expect.any(Number), fechaCierre: expect.stringMatching(/^\d{4}-/) })
    const jefatura = await entorno.como('jefatura')
    expect((await jefatura.get('/api/ofertas')).status).toBe(200)
    expect((await jefatura.post('/api/ofertas').send(ofertaValida)).status).toBe(403)
    expect((await analista.get('/api/ofertas').query({ cerrada: 'true' })).body).toHaveLength(1)
  })

  it('valida la fecha de cierre de postulaciones', async () => {
    const pasada = await analista.post('/api/ofertas').send({ ...ofertaValida, fechaCierre: '2020-01-01' })
    expect(pasada.body.detalles.fechaCierre).toMatch(/pasado/)
    const antes = await analista.post('/api/ofertas').send({ ...ofertaValida, fechaPublicacion: sumarDias(hoyChile(), 10), fechaCierre: sumarDias(hoyChile(), 5) })
    expect(antes.body.detalles.fechaCierre).toMatch(/anterior a la publicación/)
    const ok = await analista.post('/api/ofertas').send({ ...ofertaValida, fechaCierre: sumarDias(hoyChile(), 15), publicada: true })
    expect(ok.body).toMatchObject({ estado: 'Publicada', fechaCierre: sumarDias(hoyChile(), 15) })
    // Una oferta cuya fecha de cierre ya pasó sale del portal y no recibe postulaciones.
    await entorno.db.query("update ofertas set fecha_cierre = current_date - 1 where id = $1", [ok.body.id])
    expect((await entorno.api().get(`/api/public/ofertas/${ok.body.id}`)).status).toBe(404)
    expect((await postular(entorno, ok.body.id)).status).toBe(404)
  })

  it('cierra por falta de cupos, avisa a quienes seguían en revisión y no se vuelve a publicar', async () => {
    const id = '00000000-0000-4000-8000-000000000001'
    expect((await analista.patch(`/api/ofertas/${id}/cierre`).send({ motivo: 'Porque sí' })).status).toBe(400)
    const res = await analista.patch(`/api/ofertas/${id}/cierre`).send({ motivo: 'Falta de cupos' })
    expect(res.body).toMatchObject({ estado: 'Cerrada', motivoCierre: 'Falta de cupos', publicada: false, postulantesNotificados: 2 })
    const correos = correosA(falsos.llamadas).slice(-2)
    expect(correos.every((c) => /Cierre del proceso/.test(c.cuerpo.subject))).toBe(true)
    expect(correos[0].cuerpo.text).toMatch(/vacantes ya fueron cubiertas/)
    const postulaciones = (await analista.get('/api/postulaciones').query({ ofertaId: id })).body
    expect(postulaciones.every((p) => p.estado === 'No continúa')).toBe(true)
    expect((await entorno.api().get(`/api/public/ofertas/${id}`)).status).toBe(404)
    expect((await analista.patch(`/api/ofertas/${id}/publicacion`).send({ publicada: true })).status).toBe(409)
    expect((await analista.put(`/api/ofertas/${id}`).send(ofertaValida)).status).toBe(409)
    expect((await analista.patch(`/api/ofertas/${id}/cierre`).send({ motivo: 'Decisión administrativa' })).status).toBe(409)
  })

  it('el cierre por decisión administrativa usa un texto distinto', async () => {
    const id = '00000000-0000-4000-8000-000000000002'
    await analista.patch(`/api/ofertas/${id}/cierre`).send({ motivo: 'Decisión administrativa' })
    expect(correosA(falsos.llamadas).at(-1).cuerpo.text).toMatch(/decisión administrativa/)
  })
})

describe('EFT · Dominio corporativo y Microsoft Entra ID (simulado)', () => {
  let entorno
  beforeAll(async () => { entorno = await crearEntorno({ env: { MAX_INTENTOS_LOGIN: '50' } }) })

  it('el login solo acepta cuentas @aquachile.cl', async () => {
    const res = await entorno.api().post('/api/auth/login').send({ correo: 'analista@gmail.com', password: CLAVE })
    expect(res.status).toBe(400)
    expect(res.body.detalles.correo).toMatch(/@aquachile\.cl/)
  })

  it('emite un id_token simulado y AquaData lo valida para abrir la sesión', async () => {
    const autorizar = await entorno.api().post('/api/auth/entra/autorizar').send({ correo: 'evaluador@aquachile.cl', password: CLAVE })
    expect(autorizar.status).toBe(200)
    expect(autorizar.body.emisor).toMatch(/login\.microsoftonline\.com/)
    const agente = (await import('supertest')).default.agent(entorno.app)
    const callback = await agente.post('/api/auth/entra/callback').send({ idToken: autorizar.body.idToken })
    expect(callback.status).toBe(200)
    expect(callback.body).toMatchObject({ metodo: 'entra-id-simulado', usuario: { rol: 'evaluador', correo: 'evaluador@aquachile.cl' } })
    expect((await agente.get('/api/auth/me')).body.usuario.nombre).toBe('Patricio Soto Venegas')
  })

  it('rechaza dominios externos, claves incorrectas, tokens adulterados y cuentas sin perfil', async () => {
    const externo = await entorno.api().post('/api/auth/entra/autorizar').send({ correo: 'ana@gmail.com', password: 'x' })
    expect(externo.body.detalles.correo).toBeDefined()
    expect((await entorno.api().post('/api/auth/entra/autorizar').send({ correo: 'analista@aquachile.cl', password: 'mala' })).status).toBe(401)
    expect((await entorno.api().post('/api/auth/entra/callback').send({ idToken: 'abc.def.ghi' })).status).toBe(401)
    const jwt = (await import('jsonwebtoken')).default
    const { ENTRA_CLIENTE, ENTRA_EMISOR } = await import('../src/routes/auth.js')
    const secreto = `${entorno.config.jwtSecreto}:entra-simulado`
    const firmar = (datos) => jwt.sign(datos, secreto, { issuer: ENTRA_EMISOR, audience: ENTRA_CLIENTE })
    expect((await entorno.api().post('/api/auth/entra/callback').send({ idToken: firmar({ tid: 'otro', preferred_username: 'analista@aquachile.cl' }) })).status).toBe(401)
    const { ENTRA_TENANT_SIMULADO } = await import('../src/routes/auth.js')
    expect((await entorno.api().post('/api/auth/entra/callback').send({ idToken: firmar({ tid: ENTRA_TENANT_SIMULADO, preferred_username: 'x@gmail.com' }) })).status).toBe(403)
    const sinPerfil = await entorno.api().post('/api/auth/entra/callback').send({ idToken: firmar({ tid: ENTRA_TENANT_SIMULADO, preferred_username: 'nuevo@aquachile.cl' }) })
    expect(sinPerfil.body.mensaje).toMatch(/no tiene un perfil/)
    await entorno.db.query("update perfiles set activo = false where correo = 'evaluador2@aquachile.cl'")
    const inactivo = await entorno.api().post('/api/auth/entra/callback').send({ idToken: firmar({ tid: ENTRA_TENANT_SIMULADO, preferred_username: 'evaluador2@aquachile.cl' }) })
    expect(inactivo.body.mensaje).toMatch(/desactivado/)
  })

  it('se puede desactivar la simulación', async () => {
    const otro = await crearEntorno({ env: { ENTRA_SIMULADO: 'false' } })
    expect((await otro.api().post('/api/auth/entra/autorizar').send({})).status).toBe(404)
  })
})

describe('EFT · Servicios de correo, calendario y PDF (unitarias)', () => {
  it('la plantilla escapa HTML y el modo real envía al destinatario salvo cuentas internas', async () => {
    const { crearServicioCorreo, plantillaCorreo, MENSAJES } = await import('../src/services/correo.js')
    expect(plantillaCorreo({ titulo: '<script>x</script>' }).html).not.toMatch(/<script>x/)
    const llamadas = []
    const db = { query: async (_sql, p) => ({ rows: [{ estado: p[4], enviado_a: p[2], error: p[6] }] }) }
    const fetchImpl = async (url, op) => { llamadas.push(JSON.parse(op.body)); return new Response('{"id":"x"}', { status: 200 }) }
    const config = (extra) => ({ dominioCorporativo: 'aquachile.cl', integraciones: { resendApiKey: 'k', correoRemitente: 'A <a@b.cl>', correoPrueba: 'prueba@gmail.com', modoPrueba: false, ...extra } })
    const real = crearServicioCorreo({ db, config: config(), fetchImpl })
    const mensaje = MENSAJES.postulacionNoContinua({ nombre: 'Ana Pérez', cargo: 'Operaria' })
    await real.enviar({ evento: 'x', para: 'ana@correo.cl', mensaje })
    await real.enviar({ evento: 'x', para: 'analista@aquachile.cl', mensaje })
    expect(llamadas.map((l) => l.to[0])).toEqual(['ana@correo.cl', 'prueba@gmail.com'])
    expect(llamadas[0].subject).not.toMatch(/Prueba/)
    expect((await real.enviar({ evento: 'x', para: '', mensaje })).estado).toBe('Omitido')
    const sinDestino = crearServicioCorreo({ db, config: config({ modoPrueba: true, correoPrueba: '' }), fetchImpl })
    expect((await sinDestino.enviar({ evento: 'x', para: 'ana@correo.cl', mensaje })).error).toMatch(/CORREO_PRUEBA/)
    const lento = crearServicioCorreo({ db, config: config(), fetchImpl: async () => { const e = new Error('t'); e.name = 'TimeoutError'; throw e } })
    expect((await lento.enviar({ evento: 'x', para: 'ana@correo.cl', mensaje })).error).toMatch(/a tiempo/)
    const dbRota = { query: async () => { throw new Error('sin base') } }
    expect(await crearServicioCorreo({ db: dbRota, config: config(), fetchImpl }).enviar({ evento: 'x', para: 'a@b.cl', mensaje })).toBeNull()
  })

  it('el calendario renueva y reutiliza el token, acepta un access token directo y avisa si no está configurado', async () => {
    const { crearServicioCalendario, aliasDePrueba } = await import('../src/services/calendario.js')
    expect(aliasDePrueba('equipo+x@gmail.com', 'candidato')).toBe('equipo+candidato@gmail.com')
    expect(aliasDePrueba('sin-arroba', 'x')).toBeNull()
    const base = { dominioCorporativo: 'aquachile.cl' }
    const falsos = crearServiciosFalsos()
    const cal = crearServicioCalendario({ config: { ...base, integraciones: { googleCalendarId: 'primary', googleClientId: 'a', googleClientSecret: 'b', googleRefreshToken: 'c', correoPrueba: '', modoPrueba: true, zonaHoraria: 'America/Santiago' } }, fetchImpl: falsos.fetchImpl })
    const invitados = cal.invitadosDePrueba({ candidato: { nombre: 'Ana', correo: 'ana@correo.cl' }, evaluador: { nombre: 'Eva', correo: 'eva@aquachile.cl' } })
    expect(invitados.map((i) => i.correo)).toEqual([null, null])
    const evento = await cal.crearEvento({ titulo: 't', descripcion: 'd', fecha: '2026-12-20', hora: '23:30', duracionMin: 60, invitados })
    expect(evento.meetUrl).toMatch(/meet/)
    await cal.obtenerEvento(evento.id)
    expect(falsos.llamadas.filter((l) => l.url.includes('oauth2'))).toHaveLength(1)
    expect(falsos.llamadas.find((l) => l.metodo === 'POST' && l.url.includes('events')).cuerpo.end.dateTime).toBe('2026-12-21T00:30:00')

    const real = crearServicioCalendario({ config: { ...base, integraciones: { googleAccessToken: 'ya29.x', googleCalendarId: 'primary', correoPrueba: '', modoPrueba: false } }, fetchImpl: falsos.fetchImpl })
    expect(real.invitadosDePrueba({ candidato: { nombre: 'Ana', correo: 'ana@correo.cl' }, evaluador: { nombre: 'Eva', correo: 'eva@aquachile.cl' } }).map((i) => i.correo)).toEqual(['ana@correo.cl', null])
    expect((await real.obtenerEvento(evento.id)).id).toBe(evento.id)
    await expect(real.obtenerEvento('no-existe')).rejects.toThrow(/rechazó/)
    const nada = crearServicioCalendario({ config: { ...base, integraciones: {} }, fetchImpl: falsos.fetchImpl })
    expect(nada.configurado).toBe(false)
    await expect(nada.obtenerEvento('x')).rejects.toThrow(/no está configurado/)
    const caido = crearServicioCalendario({ config: { ...base, integraciones: { googleAccessToken: 'x', googleCalendarId: 'primary' } }, fetchImpl: async () => { throw new Error('red') } })
    await expect(caido.obtenerEvento('x')).rejects.toThrow(/conectar con Google Calendar/)
    const sinToken = crearServicioCalendario({ config: { ...base, integraciones: { googleClientId: 'a', googleClientSecret: 'b', googleRefreshToken: 'c', googleCalendarId: 'primary' } }, fetchImpl: async () => { throw new Error('red') } })
    await expect(sinToken.obtenerEvento('x')).rejects.toThrow(/renovar la autorización/)
  })

  it('el PDF ajusta líneas largas, agrega páginas y reemplaza caracteres no imprimibles', async () => {
    const { crearPdfTexto } = await import('../src/utils/pdfSimple.js')
    const largo = 'palabra '.repeat(40) + 'x'.repeat(200)
    const pdf = crearPdfTexto(['# Título “especial” — prueba…', largo, ...Array.from({ length: 60 }, (_, i) => `Línea ${i} 😀`)]).toString('latin1')
    expect(pdf).toMatch(/\/Count 2/)
    expect(pdf).toMatch(/Helvetica-Bold/)
    expect(pdf).toMatch(/Línea 59 \?/)
    expect(crearPdfTexto([]).toString('latin1')).toMatch(/\/Count 1/)
  })
})
