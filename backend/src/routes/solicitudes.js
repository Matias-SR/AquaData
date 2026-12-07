import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import multer from 'multer'
import { requierePermiso, tienePermiso } from '../middlewares/auth.js'
import { errores, exigirValido } from '../middlewares/errores.js'
import { DOCUMENTO_TAMANO_MAXIMO, validarDocumento } from '../services/almacenamiento.js'
import { MENSAJES } from '../services/correo.js'
import { fecha as aFecha, mapArchivo, mapBitacora, mapNotificacion, mapSolicitud } from '../utils/mapeos.js'
import { crearPdfTexto } from '../utils/pdfSimple.js'
import {
  ESTADOS_GENERALES, ETAPAS, ESTADO_GENERAL, hoyChile, slugNombre, sumarDias,
  validarEntrevista, validarInforme, validarSolicitud,
} from '../utils/validaciones.js'

export const SELECT_SOLICITUD = `
  select s.*,
         p.nombre_completo as postulante_nombre, p.rut as postulante_rut, p.correo as postulante_correo,
         a.nombre as analista_nombre, a.correo as analista_correo, e.nombre as evaluador_nombre, e.correo as evaluador_correo,
         ev.id as evaluacion_id, ev.fecha_evaluacion, ev.resultado, ev.conclusion,
         ev.observaciones as evaluacion_observaciones, ev.competencias, ev.informe_enviado, ev.fecha_envio,
         pa.cv_carpeta,
         r.id as reserva_id, r.fecha as reserva_fecha, r.hora as reserva_hora, r.duracion_min as reserva_duracion,
         r.estado as reserva_estado, r.google_event_id as reserva_google_id, r.meet_url as reserva_meet_url,
         r.evento_url as reserva_evento_url, r.sincronizada as reserva_sincronizada,
         r.reprogramaciones as reserva_reprogramaciones, r.invitados as reserva_invitados, r.updated_at as reserva_actualizada
  from solicitudes s
  join postulantes p on p.id = s.postulante_id
  left join perfiles a on a.id = s.analista_id
  left join perfiles e on e.id = s.evaluador_id
  left join evaluaciones ev on ev.solicitud_id = s.id
  left join postulaciones pa on pa.id = s.postulacion_id
  left join reservas r on r.solicitud_id = s.id and r.estado <> 'Cancelada'`

const ETAPAS_AGENDABLES = ['Evaluación recibida', 'Entrevista agendada']

// Solicitudes de evaluación psicolaboral: flujo de etapas, agenda en Google Calendar + Meet,
// carpeta privada (CV, informe, notas), bitácora y avisos por correo.
export function rutasSolicitudes({ db, almacenamiento, correo, calendario, config }) {
  const router = Router()
  const subida = multer({ storage: multer.memoryStorage(), limits: { fileSize: DOCUMENTO_TAMANO_MAXIMO, files: 1 } })
  router.use(requierePermiso('solicitudes:ver'))

  const conContacto = (usuario) => usuario.rol !== 'jefatura'
  const urlSolicitud = (id) => `${config.urlApp}/solicitudes/${id}`
  const responder = async (res, id, usuario, status = 200) => {
    res.status(status).json(mapSolicitud(await buscar(id, usuario), { conContacto: conContacto(usuario) }))
  }

  async function buscar(id, usuario) {
    const { rows } = await db.query(`${SELECT_SOLICITUD} where s.id = $1`, [id])
    const fila = rows[0]
    if (!fila) throw errores.noEncontrado('No encontramos la solicitud.')
    if (usuario.rol === 'evaluador' && fila.evaluador_id !== usuario.id) {
      throw errores.prohibido('Esta solicitud está asignada a otro evaluador.')
    }
    return fila
  }

  function exigirResponsable(fila, usuario) {
    if (usuario.rol !== 'evaluador' || fila.evaluador_id !== usuario.id) {
      throw errores.prohibido('Solo el profesional evaluador asignado puede realizar esta acción.')
    }
  }

  // Analista o evaluador asignado: los dos participan del proceso. Jefatura solo consulta.
  function exigirParticipante(fila, usuario, permiso) {
    if (!tienePermiso(usuario.rol, permiso)) throw errores.prohibido()
    if (usuario.rol === 'evaluador') exigirResponsable(fila, usuario)
  }

  const anotar = (q, { solicitudId, autorId, tipo, texto }) => q.query(
    'insert into bitacora (solicitud_id, autor_id, tipo, texto) values ($1, $2, $3, $4)',
    [solicitudId, autorId ?? null, tipo, texto],
  )

  // Carpeta privada de la solicitud: la de su postulación o una propia "<Nombre>_<id>".
  const carpetaDe = (fila) => fila.cv_carpeta || fila.carpeta || `${slugNombre(fila.postulante_nombre)}_${fila.id}`

  async function guardarEnCarpeta(q, fila, { tipo, nombreArchivo, contenido, usuarioId }) {
    const carpeta = carpetaDe(fila)
    const ruta = await almacenamiento.guardar({ carpeta, nombreArchivo, contenido, tipoMime: 'application/pdf', reemplazar: true })
    await q.query(
      `insert into archivos (solicitud_id, postulacion_id, tipo, carpeta, ruta, nombre, tipo_mime, tamano, subido_por)
       values ($1, $2, $3, $4, $5, $6, 'application/pdf', $7, $8)
       on conflict (ruta) do update set tamano = excluded.tamano, subido_por = excluded.subido_por, updated_at = now()`,
      [fila.id, fila.postulacion_id ?? null, tipo, carpeta, ruta, nombreArchivo, contenido.length, usuarioId],
    )
    if (!fila.cv_carpeta && !fila.carpeta) await q.query('update solicitudes set carpeta = $1 where id = $2', [carpeta, fila.id])
    return ruta
  }

  // ---------- Consultas ----------

  router.get('/', async (req, res) => {
    const filtros = []
    const valores = []
    const agregar = (condicion, valor) => { valores.push(valor); filtros.push(condicion.replace('?', `$${valores.length}`)) }
    if (req.usuario.rol === 'evaluador') agregar('s.evaluador_id = ?', req.usuario.id)
    if (req.query.estadoGeneral) {
      if (!ESTADOS_GENERALES.includes(req.query.estadoGeneral)) {
        throw errores.validacion({ estadoGeneral: 'Usa Pendiente, En proceso o Finalizada.' })
      }
      agregar('s.estado::text = any(?)', ETAPAS.filter((etapa) => ESTADO_GENERAL[etapa] === req.query.estadoGeneral))
    }
    if (req.query.etapa) {
      if (!ETAPAS.includes(req.query.etapa)) throw errores.validacion({ etapa: 'Etapa no válida.' })
      agregar('s.estado::text = ?', req.query.etapa)
    }
    if (req.query.evaluadorId) agregar('s.evaluador_id = ?', req.query.evaluadorId)
    if (req.query.atrasadas === 'true') {
      agregar("s.estado::text <> 'Informe enviado' and s.fecha_limite < ?::date", hoyChile())
    }
    const where = filtros.length ? `where ${filtros.join(' and ')}` : ''
    const { rows } = await db.query(`${SELECT_SOLICITUD} ${where} order by s.created_at desc`, valores)
    res.json(rows.map((fila) => mapSolicitud(fila, { conContacto: conContacto(req.usuario) })))
  })

  router.get('/:id', async (req, res) => responder(res, req.params.id, req.usuario))

  async function validarEvaluador(evaluadorId) {
    const { rows } = await db.query("select id, nombre, correo from perfiles where id = $1 and rol = 'evaluador' and activo = true", [evaluadorId])
    if (!rows.length) throw errores.validacion({ evaluadorId: 'El evaluador no existe o no está activo.' })
    return rows[0]
  }

  // ---------- Crear y editar ----------

  router.post('/', requierePermiso('solicitudes:crear'), async (req, res) => {
    const datos = req.body ?? {}
    exigirValido(validarSolicitud(datos))
    const evaluador = await validarEvaluador(datos.evaluadorId)
    const { rows: postulantes } = await db.query('select id, nombre_completo from postulantes where id = $1', [datos.postulanteId])
    if (!postulantes.length) throw errores.validacion({ postulanteId: 'El postulante no existe.' })
    let carpeta = null
    if (datos.postulacionId) {
      const { rows } = await db.query('select cv_carpeta from postulaciones where id = $1 and postulante_id = $2', [datos.postulacionId, datos.postulanteId])
      if (!rows.length) throw errores.validacion({ postulacionId: 'La postulación no corresponde a ese postulante.' })
      carpeta = rows[0].cv_carpeta
    }
    const id = randomUUID()
    const fechaLimite = datos.fechaLimite || sumarDias(hoyChile(), config.plazoDiasSolicitud)

    await db.transaccion(async (tx) => {
      await tx.query(
        `insert into solicitudes (id, postulante_id, postulacion_id, cargo, familia_cargo, analista_id, evaluador_id, estado,
           observaciones, fecha_limite, carpeta)
         values ($1, $2, $3, $4, $5, $6, $7, 'Evaluación recibida', $8, $9, $10)`,
        [id, datos.postulanteId, datos.postulacionId || null, datos.cargo.trim(), datos.familiaCargo, req.usuario.id,
          datos.evaluadorId, datos.observaciones?.trim() || null, fechaLimite,
          carpeta ?? `${slugNombre(postulantes[0].nombre_completo)}_${id}`],
      )
      if (datos.postulacionId) {
        await tx.query("update postulaciones set estado = 'Derivada a evaluación' where id = $1", [datos.postulacionId])
      }
      await anotar(tx, { solicitudId: id, autorId: req.usuario.id, tipo: 'Cambio de estado', texto: `Solicitud creada y asignada a ${evaluador.nombre}. Plazo: ${fechaLimite}.` })
    }, { usuarioId: req.usuario.id })

    await correo.enviar({
      evento: 'Asignación de evaluación', para: evaluador.correo, solicitudId: id,
      mensaje: MENSAJES.solicitudAsignada({
        evaluador: evaluador.nombre, candidato: postulantes[0].nombre_completo, cargo: datos.cargo.trim(), plazo: fechaLimite, url: urlSolicitud(id),
      }),
    })
    await responder(res, id, req.usuario, 201)
  })

  router.put('/:id', requierePermiso('solicitudes:editar'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    if (fila.estado === 'Informe enviado') throw errores.conflicto('La solicitud ya tiene el informe enviado: no se puede editar.')
    const fechaLimiteActual = aFecha(fila.fecha_limite)
    const datos = { ...req.body, postulanteId: fila.postulante_id }
    // Si el plazo no cambia, se acepta aunque ya esté vencido (solo se valida cuando se modifica).
    if (datos.fechaLimite === fechaLimiteActual) delete datos.fechaLimite
    exigirValido(validarSolicitud(datos))
    const evaluador = await validarEvaluador(datos.evaluadorId)
    const reasignada = datos.evaluadorId !== fila.evaluador_id
    if (reasignada && fila.reserva_id) {
      throw errores.conflicto('La entrevista ya está agendada con el evaluador actual. Reprograma o realiza la entrevista antes de reasignar.')
    }
    await db.transaccion(async (tx) => {
      await tx.query(
        `update solicitudes set cargo = $1, familia_cargo = $2, evaluador_id = $3, observaciones = $4,
           fecha_limite = coalesce($5::date, fecha_limite) where id = $6`,
        [datos.cargo.trim(), datos.familiaCargo, datos.evaluadorId, datos.observaciones?.trim() || null, datos.fechaLimite || null, req.params.id],
      )
      if (reasignada) {
        await anotar(tx, { solicitudId: fila.id, autorId: req.usuario.id, tipo: 'Cambio de estado', texto: `Solicitud reasignada de ${fila.evaluador_nombre} a ${evaluador.nombre}.` })
      }
      if (datos.fechaLimite && datos.fechaLimite !== fechaLimiteActual) {
        await anotar(tx, { solicitudId: fila.id, autorId: req.usuario.id, tipo: 'Observación', texto: `Plazo actualizado a ${datos.fechaLimite}.` })
      }
    }, { usuarioId: req.usuario.id })
    if (reasignada) {
      await correo.enviar({
        evento: 'Asignación de evaluación', para: evaluador.correo, solicitudId: fila.id,
        mensaje: MENSAJES.solicitudAsignada({
          evaluador: evaluador.nombre, candidato: fila.postulante_nombre, cargo: datos.cargo.trim(),
          plazo: datos.fechaLimite || fechaLimiteActual, url: urlSolicitud(fila.id),
        }),
      })
    }
    await responder(res, req.params.id, req.usuario)
  })

  // ---------- Agenda: Google Calendar + Meet ----------

  // Crea o reprograma la reserva. Primero se habla con Google: si Google falla, no se guarda nada
  // y la solicitud queda como estaba (consistencia entre la aplicación y el calendario).
  async function agendar(req, res, { soloReprogramar = false } = {}) {
    const fila = await buscar(req.params.id, req.usuario)
    exigirParticipante(fila, req.usuario, 'agenda:gestionar')
    if (!ETAPAS_AGENDABLES.includes(fila.estado)) {
      throw errores.conflicto('La entrevista solo se agenda o reprograma antes de realizarla.')
    }
    if (soloReprogramar && !fila.reserva_id) throw errores.conflicto('La solicitud no tiene una entrevista agendada para reprogramar.')
    const datos = req.body ?? {}
    exigirValido(validarEntrevista(datos))
    const duracionMin = Number(datos.duracionMin) || fila.reserva_duracion || 45
    const hora = String(datos.hora).slice(0, 5)
    const mismaHora = fila.reserva_id && aFecha(fila.reserva_fecha) === datos.fecha
      && String(fila.reserva_hora).slice(0, 5) === hora && fila.reserva_duracion === duracionMin
    if (mismaHora) throw errores.conflicto('La entrevista ya está agendada en esa fecha y hora.')

    const { rows: evaluadores } = await db.query('select nombre, correo from perfiles where id = $1', [fila.evaluador_id])
    const evaluador = evaluadores[0] ?? { nombre: fila.evaluador_nombre, correo: '' }
    const invitados = calendario.invitadosDePrueba({
      candidato: { nombre: fila.postulante_nombre, correo: fila.postulante_correo },
      evaluador,
    })
    const descripcion = [
      `Entrevista psicolaboral para el cargo ${fila.cargo} (${fila.familia_cargo}).`,
      `Candidato/a: ${fila.postulante_nombre}`,
      `Evaluador/a: ${evaluador.nombre}`,
      `Solicitud AquaData: ${urlSolicitud(fila.id)}`,
      '',
      'Reunión por Google Meet. Datos ficticios del MVP académico AquaData.',
    ].join('\n')

    let evento = null
    if (calendario.configurado) {
      evento = fila.reserva_google_id
        ? await calendario.reprogramarEvento(fila.reserva_google_id, { fecha: datos.fecha, hora, duracionMin, descripcion })
        : await calendario.crearEvento({
          titulo: `Entrevista psicolaboral · ${fila.cargo} · ${fila.postulante_nombre}`,
          descripcion, fecha: datos.fecha, hora, duracionMin, invitados,
        })
    }

    const reprogramada = Boolean(fila.reserva_id)
    const invitadosGuardados = invitados.map(({ rol, nombre, correo: c }) => ({ rol, nombre, correo: c }))
    await db.transaccion(async (tx) => {
      if (reprogramada) {
        await tx.query(
          `update reservas set fecha = $1, hora = $2, duracion_min = $3, estado = 'Reprogramada',
             google_event_id = coalesce($4, google_event_id), calendar_id = coalesce($5, calendar_id),
             meet_url = coalesce($6, meet_url), evento_url = coalesce($7, evento_url),
             sincronizada = $8, reprogramaciones = reprogramaciones + 1, actualizada_por = $9, updated_at = now()
           where id = $10`,
          [datos.fecha, hora, duracionMin, evento?.id ?? null, evento?.calendarId ?? null, evento?.meetUrl ?? null,
            evento?.eventoUrl ?? null, Boolean(evento), req.usuario.id, fila.reserva_id],
        )
      } else {
        await tx.query(
          `insert into reservas (solicitud_id, fecha, hora, duracion_min, estado, google_event_id, calendar_id, meet_url,
             evento_url, sincronizada, invitados, creada_por, actualizada_por)
           values ($1, $2, $3, $4, 'Agendada', $5, $6, $7, $8, $9, $10, $11, $11)`,
          [fila.id, datos.fecha, hora, duracionMin, evento?.id ?? null, evento?.calendarId ?? null, evento?.meetUrl ?? null,
            evento?.eventoUrl ?? null, Boolean(evento), JSON.stringify(invitadosGuardados), req.usuario.id],
        )
      }
      await tx.query(
        "update solicitudes set fecha_entrevista = $1, hora_entrevista = $2, estado = 'Entrevista agendada' where id = $3",
        [datos.fecha, hora, fila.id],
      )
      const detalle = evento ? `Evento de Google Calendar con enlace Meet${evento.meetUrl ? ` (${evento.meetUrl})` : ''}.` : 'Guardada solo en AquaData: Google Calendar no está configurado.'
      await anotar(tx, {
        solicitudId: fila.id, autorId: req.usuario.id, tipo: 'Agenda',
        texto: `${reprogramada ? 'Entrevista reprogramada' : 'Entrevista agendada'} para el ${datos.fecha} a las ${hora} (${duracionMin} min). ${detalle}`,
      })
    }, { usuarioId: req.usuario.id })

    await correo.enviar({
      evento: reprogramada ? 'Entrevista reprogramada' : 'Entrevista agendada', para: fila.postulante_correo, solicitudId: fila.id,
      mensaje: MENSAJES.entrevistaAgendada({
        nombre: fila.postulante_nombre, cargo: fila.cargo, fecha: datos.fecha, hora, meetUrl: evento?.meetUrl ?? null, reprogramada,
      }),
    })
    await responder(res, fila.id, req.usuario, reprogramada ? 200 : 201)
  }

  router.post('/:id/reserva', (req, res) => agendar(req, res))
  router.put('/:id/reserva', (req, res) => agendar(req, res, { soloReprogramar: true }))
  // Compatibilidad con la versión EA3: crea o reprograma.
  router.patch('/:id/entrevista', (req, res) => agendar(req, res))

  // Consulta la reserva. Con ?sincronizar=true compara lo guardado con el evento real de Google Calendar.
  router.get('/:id/reserva', async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    const reserva = mapSolicitud(fila).reserva
    if (!reserva) throw errores.noEncontrado('La solicitud todavía no tiene una entrevista agendada.')
    if (req.query.sincronizar !== 'true' || !reserva.googleEventId || !calendario.configurado) {
      return res.json({ reserva, google: null, consistente: null })
    }
    const google = await calendario.obtenerEvento(reserva.googleEventId)
    const esperado = `${reserva.fecha}T${reserva.hora}`
    res.json({ reserva, google, consistente: Boolean(google.inicio?.startsWith(esperado)) && google.estado !== 'cancelled' })
  })

  // ---------- Cambios de etapa ----------

  // Transiciones permitidas: agendada -> realizada, e informe enviado -> realizada (reabrir para corregir).
  router.patch('/:id/etapa', requierePermiso('entrevista:gestionar'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    exigirResponsable(fila, req.usuario)
    const etapa = req.body?.etapa
    const reabrir = fila.estado === 'Informe enviado' && etapa === 'Entrevista realizada'
    const realizar = fila.estado === 'Entrevista agendada' && etapa === 'Entrevista realizada'
    if (!realizar && !reabrir) throw errores.conflicto(`No se puede pasar de "${fila.estado}" a "${etapa ?? '—'}".`)
    if (reabrir && fila.informe_recibido) throw errores.conflicto('El analista ya recibió el informe: no se puede reabrir.')
    await db.transaccion(async (tx) => {
      await tx.query("update solicitudes set estado = 'Entrevista realizada', informe_recibido = false where id = $1", [req.params.id])
      if (realizar) await tx.query("update reservas set estado = 'Realizada', updated_at = now() where id = $1", [fila.reserva_id])
      if (reabrir) {
        await tx.query('update evaluaciones set informe_enviado = false, fecha_envio = null where solicitud_id = $1', [req.params.id])
      }
      await anotar(tx, {
        solicitudId: fila.id, autorId: req.usuario.id, tipo: 'Cambio de estado',
        texto: reabrir ? 'Informe reabierto para corrección.' : 'Entrevista marcada como realizada.',
      })
    }, { usuarioId: req.usuario.id })
    if (realizar) {
      await correo.enviar({
        evento: 'Avance del proceso', para: fila.postulante_correo, solicitudId: fila.id,
        mensaje: MENSAJES.entrevistaRealizada({ nombre: fila.postulante_nombre, cargo: fila.cargo }),
      })
    }
    await responder(res, req.params.id, req.usuario)
  })

  router.put('/:id/informe', requierePermiso('informe:redactar'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    exigirResponsable(fila, req.usuario)
    if (fila.estado !== 'Entrevista realizada') {
      throw errores.conflicto('El informe se redacta después de realizar la entrevista y antes de enviarlo.')
    }
    const informe = req.body ?? {}
    const enviar = informe.enviar === true
    if (enviar) exigirValido(validarInforme(informe))
    else if (informe.competencias !== undefined && !Array.isArray(informe.competencias)) {
      throw errores.validacion({ competencias: 'Las competencias deben ser una lista.' })
    }
    const hoy = hoyChile()
    await db.transaccion(async (tx) => {
      await tx.query(
        `insert into evaluaciones (solicitud_id, evaluador_id, fecha_evaluacion, resultado, conclusion, observaciones,
           competencias, informe_enviado, fecha_envio)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict (solicitud_id) do update set fecha_evaluacion = excluded.fecha_evaluacion,
           resultado = excluded.resultado, conclusion = excluded.conclusion, observaciones = excluded.observaciones,
           competencias = excluded.competencias, informe_enviado = excluded.informe_enviado, fecha_envio = excluded.fecha_envio`,
        [req.params.id, req.usuario.id, informe.fecha || hoy, informe.categoria || null, informe.conclusion || null,
          informe.observaciones || null, JSON.stringify(informe.competencias ?? []), enviar, enviar ? hoy : null],
      )
      if (enviar) {
        await tx.query("update solicitudes set estado = 'Informe enviado', informe_recibido = false where id = $1", [req.params.id])
        // El informe queda guardado como PDF en la carpeta privada del postulante.
        await guardarEnCarpeta(tx, fila, {
          tipo: 'Informe psicolaboral', nombreArchivo: 'Informe_Psicolaboral.pdf', usuarioId: req.usuario.id,
          contenido: pdfInforme({ fila, informe, fecha: informe.fecha || hoy }),
        })
        await anotar(tx, { solicitudId: fila.id, autorId: req.usuario.id, tipo: 'Documento', texto: `Informe psicolaboral enviado (${informe.categoria}) y guardado en la carpeta privada.` })
      }
    }, { usuarioId: req.usuario.id })
    if (enviar) {
      await correo.enviar({
        evento: 'Informe enviado', para: fila.analista_correo, solicitudId: fila.id,
        mensaje: MENSAJES.informeEnviado({
          analista: fila.analista_nombre, candidato: fila.postulante_nombre, cargo: fila.cargo, evaluador: fila.evaluador_nombre, url: urlSolicitud(fila.id),
        }),
      })
    }
    await responder(res, req.params.id, req.usuario)
  })

  router.patch('/:id/recibido', requierePermiso('informe:recibir'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    if (fila.estado !== 'Informe enviado') throw errores.conflicto('Solo se confirma la recepción de un informe enviado.')
    await db.transaccion(async (tx) => {
      await tx.query('update solicitudes set informe_recibido = true where id = $1', [req.params.id])
      await anotar(tx, { solicitudId: fila.id, autorId: req.usuario.id, tipo: 'Cambio de estado', texto: 'Informe recibido por el analista. Proceso finalizado.' })
    }, { usuarioId: req.usuario.id })
    await responder(res, req.params.id, req.usuario)
  })

  router.get('/:id/historial', async (req, res) => {
    await buscar(req.params.id, req.usuario)
    const { rows } = await db.query(
      `select h.estado_anterior, h.estado_nuevo, h.fecha_cambio, u.nombre as usuario
       from historial_estados h left join perfiles u on u.id = h.usuario_id
       where h.solicitud_id = $1 order by h.fecha_cambio`,
      [req.params.id],
    )
    res.json(rows.map((h) => ({
      desde: h.estado_anterior, hacia: h.estado_nuevo, fecha: new Date(h.fecha_cambio).toISOString(), usuario: h.usuario ?? null,
    })))
  })

  // ---------- Bitácora ----------

  router.get('/:id/bitacora', async (req, res) => {
    await buscar(req.params.id, req.usuario)
    const { rows } = await db.query(
      `select b.*, u.nombre as autor_nombre from bitacora b left join perfiles u on u.id = b.autor_id
       where b.solicitud_id = $1 order by b.created_at desc, b.id`,
      [req.params.id],
    )
    res.json(rows.map(mapBitacora))
  })

  router.post('/:id/bitacora', async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    exigirParticipante(fila, req.usuario, 'bitacora:escribir')
    const texto = String(req.body?.texto ?? '').trim()
    if (texto.length < 5 || texto.length > 1000) throw errores.validacion({ texto: 'Escribe una observación de entre 5 y 1000 caracteres.' })
    const { rows } = await db.query(
      `insert into bitacora (solicitud_id, autor_id, tipo, texto) values ($1, $2, 'Observación', $3) returning *`,
      [fila.id, req.usuario.id, texto],
    )
    res.status(201).json(mapBitacora({ ...rows[0], autor_nombre: req.usuario.nombre }))
  })

  // ---------- Carpeta privada: CV, informe, notas y transcripción ----------

  async function archivosDe(fila) {
    const { rows } = await db.query(
      `select a.*, u.nombre as subido_por_nombre from archivos a left join perfiles u on u.id = a.subido_por
       where a.solicitud_id = $1 or (a.postulacion_id is not null and a.postulacion_id = $2)
       order by a.created_at`,
      [fila.id, fila.postulacion_id ?? null],
    )
    return rows
  }

  router.get('/:id/archivos', requierePermiso('archivos:ver'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    res.json({ carpeta: carpetaDe(fila), archivos: (await archivosDe(fila)).map(mapArchivo) })
  })

  router.get('/:id/archivos/:archivoId', requierePermiso('archivos:ver'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    const archivo = (await archivosDe(fila)).find((a) => a.id === req.params.archivoId)
    if (!archivo) throw errores.noEncontrado('El archivo no pertenece a la carpeta de esta solicitud.')
    const contenido = await almacenamiento.leer(archivo.ruta)
    res.set('Content-Type', archivo.tipo_mime)
    res.set('Content-Disposition', `inline; filename="${encodeURIComponent(archivo.nombre)}"`)
    res.set('Cache-Control', 'private, no-store')
    res.send(contenido)
  })

  // El evaluador sube una transcripción o notas (PDF o TXT). La transcripción exige la autorización del candidato.
  router.post('/:id/archivos', requierePermiso('archivos:subir'), subida.single('archivo'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    exigirResponsable(fila, req.usuario)
    const tipo = req.body?.tipo
    const detalles = {}
    if (!['Notas de entrevista', 'Transcripción'].includes(tipo)) detalles.tipo = 'Indica si es "Notas de entrevista" o "Transcripción".'
    if (tipo === 'Transcripción' && req.body?.consentimiento !== 'true') {
      detalles.consentimiento = 'Confirma que el candidato autorizó registrar o transcribir la entrevista.'
    }
    const errorArchivo = validarDocumento(req.file)
    if (errorArchivo) detalles.archivo = errorArchivo
    if (detalles.archivo && Object.keys(detalles).length === 1 && req.file) throw errores.archivo(errorArchivo)
    exigirValido(detalles)
    if (fila.estado === 'Evaluación recibida') throw errores.conflicto('Primero agenda la entrevista.')

    const esPdf = req.file.mimetype === 'application/pdf'
    const contenido = esPdf ? req.file.buffer : crearPdfTexto([
      `# ${tipo} · ${fila.postulante_nombre}`, `Cargo: ${fila.cargo}`, `Archivo original: ${req.file.originalname}`, '',
      ...req.file.buffer.toString('utf8').split(/\r?\n/),
    ])
    const sello = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)
    const nombreArchivo = `${tipo === 'Transcripción' ? 'Transcripcion' : 'Notas'}_${sello}.pdf`
    await db.transaccion(async (tx) => {
      await guardarEnCarpeta(tx, fila, { tipo, nombreArchivo, contenido, usuarioId: req.usuario.id })
      await anotar(tx, { solicitudId: fila.id, autorId: req.usuario.id, tipo: 'Documento', texto: `${tipo} agregada a la carpeta (${nombreArchivo}).` })
    }, { usuarioId: req.usuario.id })
    const archivo = (await archivosDe(fila)).find((a) => a.nombre === nombreArchivo)
    res.status(201).json(mapArchivo(archivo))
  })

  // Notas tomadas en tiempo real durante la entrevista (texto + dictado por voz). Se guardan con autoguardado.
  router.get('/:id/notas', requierePermiso('archivos:ver'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    res.json({ texto: fila.notas_entrevista ?? '', actualizadas: fila.notas_actualizadas ? new Date(fila.notas_actualizadas).toISOString() : null })
  })

  router.put('/:id/notas', requierePermiso('archivos:subir'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    exigirResponsable(fila, req.usuario)
    if (!['Entrevista agendada', 'Entrevista realizada'].includes(fila.estado)) {
      throw errores.conflicto('Las notas se registran durante la entrevista (agendada o realizada).')
    }
    const texto = String(req.body?.texto ?? '')
    const detalles = {}
    if (!texto.trim()) detalles.texto = 'Escribe al menos una nota.'
    if (texto.length > 20000) detalles.texto = 'Las notas no pueden superar 20.000 caracteres.'
    if (req.body?.incluyeTranscripcion === true && req.body?.consentimiento !== true) {
      detalles.consentimiento = 'La transcripción por voz requiere la autorización del candidato.'
    }
    exigirValido(detalles)
    const ahora = new Date()
    await db.transaccion(async (tx) => {
      await tx.query('update solicitudes set notas_entrevista = $1, notas_actualizadas = $2 where id = $3', [texto, ahora, fila.id])
      await guardarEnCarpeta(tx, fila, {
        tipo: 'Notas de entrevista',
        nombreArchivo: 'Notas_Entrevista.pdf', usuarioId: req.usuario.id,
        contenido: crearPdfTexto([
          `# Notas de entrevista psicolaboral · ${fila.postulante_nombre}`,
          `Cargo: ${fila.cargo} · Evaluador/a: ${fila.evaluador_nombre}`,
          `Última actualización: ${ahora.toLocaleString('es-CL', { timeZone: 'America/Santiago' })}`,
          req.body?.incluyeTranscripcion ? 'Incluye transcripción por voz autorizada por el candidato.' : '',
          '', ...texto.split(/\r?\n/),
        ]),
      })
    }, { usuarioId: req.usuario.id })
    res.json({ texto, actualizadas: ahora.toISOString() })
  })

  // ---------- Notificaciones de la solicitud ----------

  router.get('/:id/notificaciones', requierePermiso('notificaciones:ver'), async (req, res) => {
    await buscar(req.params.id, req.usuario)
    const { rows } = await db.query('select * from notificaciones where solicitud_id = $1 order by created_at desc', [req.params.id])
    res.json(rows.map(mapNotificacion))
  })

  // El Evaluador asignado (o el Analista) abre el CV del candidato sin salir de la app.
  router.get('/:id/cv', async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    if (!tienePermiso(req.usuario.rol, 'cv:descargar')) throw errores.prohibido('Tu rol no puede descargar CV.')
    const { rows } = await db.query(
      `select cv_ruta, cv_nombre_original, cv_tipo from postulaciones
       where id = $1 or (postulante_id = $2 and $1::uuid is null)
       order by created_at desc limit 1`,
      [fila.postulacion_id, fila.postulante_id],
    )
    if (!rows[0]) throw errores.noEncontrado('Este candidato no tiene un CV cargado desde el portal de AquaData.')
    const contenido = await almacenamiento.leer(rows[0].cv_ruta)
    res.set('Content-Type', rows[0].cv_tipo)
    res.set('Content-Disposition', `inline; filename="${encodeURIComponent(rows[0].cv_nombre_original)}"`)
    res.set('Cache-Control', 'private, no-store')
    res.send(contenido)
  })

  return router
}

function pdfInforme({ fila, informe, fecha }) {
  const competencias = Array.isArray(informe.competencias) ? informe.competencias : []
  return crearPdfTexto([
    '# INFORME PSICOLABORAL · AquaChile (datos ficticios)',
    '',
    `Candidato/a: ${fila.postulante_nombre}`,
    `Cargo: ${fila.cargo} · Familia: ${fila.familia_cargo}`,
    `Evaluador/a: ${fila.evaluador_nombre} · Fecha de evaluación: ${fecha}`,
    '',
    `# Categoría: ${informe.categoria}`,
    '',
    '# Competencias evaluadas',
    ...competencias.flatMap((c, i) => [
      `${i + 1}. ${c.criterio}`, `   Fortalezas: ${c.fortalezas}`, `   Oportunidades de mejora: ${c.oportunidades}`,
    ]),
    '',
    '# Conclusión',
    informe.conclusion,
    ...(informe.observaciones ? ['', '# Observaciones', informe.observaciones] : []),
    '',
    'Documento confidencial. Uso exclusivo del proceso de selección.',
  ])
}
