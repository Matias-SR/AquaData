import { Router } from 'express'
import { requierePermiso, tienePermiso } from '../middlewares/auth.js'
import { errores, exigirValido } from '../middlewares/errores.js'
import { mapSolicitud } from '../utils/mapeos.js'
import {
  ESTADOS_GENERALES, ETAPAS, ESTADO_GENERAL, validarEntrevista, validarInforme, validarSolicitud,
} from '../utils/validaciones.js'

export const SELECT_SOLICITUD = `
  select s.*,
         p.nombre_completo as postulante_nombre, p.rut as postulante_rut, p.correo as postulante_correo,
         a.nombre as analista_nombre, a.correo as analista_correo, e.nombre as evaluador_nombre,
         ev.id as evaluacion_id, ev.fecha_evaluacion, ev.resultado, ev.conclusion,
         ev.observaciones as evaluacion_observaciones, ev.competencias, ev.informe_enviado, ev.fecha_envio
  from solicitudes s
  join postulantes p on p.id = s.postulante_id
  left join perfiles a on a.id = s.analista_id
  left join perfiles e on e.id = s.evaluador_id
  left join evaluaciones ev on ev.solicitud_id = s.id`

const hoy = () => new Date().toISOString().slice(0, 10)

// Solicitudes de evaluación psicolaboral y su flujo de etapas.
export function rutasSolicitudes({ db, almacenamiento }) {
  const router = Router()
  router.use(requierePermiso('solicitudes:ver'))

  const conContacto = (usuario) => usuario.rol !== 'jefatura'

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

  router.get('/', async (req, res) => {
    const filtros = []
    const valores = []
    if (req.usuario.rol === 'evaluador') {
      valores.push(req.usuario.id)
      filtros.push(`s.evaluador_id = $${valores.length}`)
    }
    if (req.query.estadoGeneral) {
      if (!ESTADOS_GENERALES.includes(req.query.estadoGeneral)) {
        throw errores.validacion({ estadoGeneral: 'Usa Pendiente, En proceso o Finalizada.' })
      }
      const etapas = ETAPAS.filter((etapa) => ESTADO_GENERAL[etapa] === req.query.estadoGeneral)
      valores.push(etapas)
      filtros.push(`s.estado::text = any($${valores.length})`)
    }
    if (req.query.etapa) {
      if (!ETAPAS.includes(req.query.etapa)) throw errores.validacion({ etapa: 'Etapa no válida.' })
      valores.push(req.query.etapa)
      filtros.push(`s.estado = $${valores.length}`)
    }
    if (req.query.evaluadorId) {
      valores.push(req.query.evaluadorId)
      filtros.push(`s.evaluador_id = $${valores.length}`)
    }
    const where = filtros.length ? `where ${filtros.join(' and ')}` : ''
    const { rows } = await db.query(`${SELECT_SOLICITUD} ${where} order by s.created_at desc`, valores)
    res.json(rows.map((fila) => mapSolicitud(fila, { conContacto: conContacto(req.usuario) })))
  })

  router.get('/:id', async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    res.json(mapSolicitud(fila, { conContacto: conContacto(req.usuario) }))
  })

  async function validarEvaluador(evaluadorId) {
    const { rows } = await db.query("select 1 from perfiles where id = $1 and rol = 'evaluador' and activo = true", [evaluadorId])
    if (!rows.length) throw errores.validacion({ evaluadorId: 'El evaluador no existe o no está activo.' })
  }

  router.post('/', requierePermiso('solicitudes:crear'), async (req, res) => {
    const datos = req.body ?? {}
    exigirValido(validarSolicitud(datos))
    await validarEvaluador(datos.evaluadorId)
    const { rows: postulantes } = await db.query('select id from postulantes where id = $1', [datos.postulanteId])
    if (!postulantes.length) throw errores.validacion({ postulanteId: 'El postulante no existe.' })
    if (datos.postulacionId) {
      const { rows } = await db.query('select 1 from postulaciones where id = $1 and postulante_id = $2', [datos.postulacionId, datos.postulanteId])
      if (!rows.length) throw errores.validacion({ postulacionId: 'La postulación no corresponde a ese postulante.' })
    }

    const id = await db.transaccion(async (tx) => {
      const { rows } = await tx.query(
        `insert into solicitudes (postulante_id, postulacion_id, cargo, familia_cargo, analista_id, evaluador_id, estado, observaciones)
         values ($1, $2, $3, $4, $5, $6, 'Evaluación recibida', $7) returning id`,
        [datos.postulanteId, datos.postulacionId || null, datos.cargo.trim(), datos.familiaCargo, req.usuario.id,
          datos.evaluadorId, datos.observaciones?.trim() || null],
      )
      if (datos.postulacionId) {
        await tx.query("update postulaciones set estado = 'Derivada a evaluación' where id = $1", [datos.postulacionId])
      }
      return rows[0].id
    }, { usuarioId: req.usuario.id })
    res.status(201).json(mapSolicitud(await buscar(id, req.usuario)))
  })

  router.put('/:id', requierePermiso('solicitudes:editar'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    if (fila.estado === 'Informe enviado') throw errores.conflicto('La solicitud ya tiene el informe enviado: no se puede editar.')
    const datos = { ...req.body, postulanteId: fila.postulante_id }
    exigirValido(validarSolicitud(datos))
    await validarEvaluador(datos.evaluadorId)
    await db.query(
      'update solicitudes set cargo = $1, familia_cargo = $2, evaluador_id = $3, observaciones = $4 where id = $5',
      [datos.cargo.trim(), datos.familiaCargo, datos.evaluadorId, datos.observaciones?.trim() || null, req.params.id],
    )
    res.json(mapSolicitud(await buscar(req.params.id, req.usuario)))
  })

  router.patch('/:id/entrevista', requierePermiso('entrevista:gestionar'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    exigirResponsable(fila, req.usuario)
    if (!['Evaluación recibida', 'Entrevista agendada'].includes(fila.estado)) {
      throw errores.conflicto('La entrevista solo se agenda o reprograma antes de realizarla.')
    }
    const datos = req.body ?? {}
    const detalles = validarEntrevista(datos)
    const fechaSolicitud = new Date(fila.created_at).toISOString().slice(0, 10)
    if (!detalles.fecha && datos.fecha < fechaSolicitud) detalles.fecha = 'La fecha no puede ser anterior a la solicitud.'
    exigirValido(detalles)
    await db.transaccion((tx) => tx.query(
      "update solicitudes set fecha_entrevista = $1, hora_entrevista = $2, estado = 'Entrevista agendada' where id = $3",
      [datos.fecha, datos.hora, req.params.id],
    ), { usuarioId: req.usuario.id })
    res.json(mapSolicitud(await buscar(req.params.id, req.usuario)))
  })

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
      if (reabrir) {
        await tx.query('update evaluaciones set informe_enviado = false, fecha_envio = null where solicitud_id = $1', [req.params.id])
      }
    }, { usuarioId: req.usuario.id })
    res.json(mapSolicitud(await buscar(req.params.id, req.usuario)))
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
    await db.transaccion(async (tx) => {
      await tx.query(
        `insert into evaluaciones (solicitud_id, evaluador_id, fecha_evaluacion, resultado, conclusion, observaciones,
           competencias, informe_enviado, fecha_envio)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict (solicitud_id) do update set fecha_evaluacion = excluded.fecha_evaluacion,
           resultado = excluded.resultado, conclusion = excluded.conclusion, observaciones = excluded.observaciones,
           competencias = excluded.competencias, informe_enviado = excluded.informe_enviado, fecha_envio = excluded.fecha_envio`,
        [req.params.id, req.usuario.id, informe.fecha || hoy(), informe.categoria || null, informe.conclusion || null,
          informe.observaciones || null, JSON.stringify(informe.competencias ?? []), enviar, enviar ? hoy() : null],
      )
      if (enviar) {
        await tx.query("update solicitudes set estado = 'Informe enviado', informe_recibido = false where id = $1", [req.params.id])
      }
    }, { usuarioId: req.usuario.id })
    res.json(mapSolicitud(await buscar(req.params.id, req.usuario)))
  })

  router.patch('/:id/recibido', requierePermiso('informe:recibir'), async (req, res) => {
    const fila = await buscar(req.params.id, req.usuario)
    if (fila.estado !== 'Informe enviado') throw errores.conflicto('Solo se confirma la recepción de un informe enviado.')
    await db.query('update solicitudes set informe_recibido = true where id = $1', [req.params.id])
    res.json(mapSolicitud(await buscar(req.params.id, req.usuario)))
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
