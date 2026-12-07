import { Router } from 'express'
import { requierePermiso } from '../middlewares/auth.js'
import { errores } from '../middlewares/errores.js'
import { mapNotificacion, mapReservaFila } from '../utils/mapeos.js'

const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/

// Agenda de entrevistas (reservas de Google Calendar + Meet) guardadas en la base de datos.
// El evaluador solo ve las suyas. Jefatura las consulta sin modificar.
export function rutasReservas({ db }) {
  const router = Router()
  router.use(requierePermiso('agenda:ver'))

  router.get('/', async (req, res) => {
    const filtros = ["r.estado <> 'Cancelada'"]
    const valores = []
    const agregar = (condicion, valor) => { valores.push(valor); filtros.push(condicion.replace('?', `$${valores.length}`)) }
    if (req.usuario.rol === 'evaluador') agregar('s.evaluador_id = ?', req.usuario.id)
    else if (req.query.evaluadorId) agregar('s.evaluador_id = ?::uuid', req.query.evaluadorId)
    for (const campo of ['desde', 'hasta']) {
      if (req.query[campo] && !REGEX_FECHA.test(req.query[campo])) throw errores.validacion({ [campo]: 'Usa el formato AAAA-MM-DD.' })
    }
    if (req.query.desde) agregar('r.fecha >= ?::date', req.query.desde)
    if (req.query.hasta) agregar('r.fecha <= ?::date', req.query.hasta)
    const { rows } = await db.query(
      `select r.*, p.nombre_completo as candidato_nombre, s.cargo, e.nombre as evaluador_nombre
       from reservas r join solicitudes s on s.id = r.solicitud_id join postulantes p on p.id = s.postulante_id
       left join perfiles e on e.id = s.evaluador_id
       where ${filtros.join(' and ')} order by r.fecha, r.hora`,
      valores,
    )
    // Jefatura no recibe el enlace de Meet ni los correos de los invitados (mínimo privilegio).
    res.json(rows.map((fila) => {
      const reserva = mapReservaFila(fila)
      return req.usuario.rol === 'jefatura' ? { ...reserva, meetUrl: null, eventoUrl: null, invitados: [] } : reserva
    }))
  })

  return router
}

// Registro de correos enviados con Resend: resultado, destinatario y errores.
export function rutasNotificaciones({ db, correo }) {
  const router = Router()
  router.use(requierePermiso('notificaciones:ver'))

  router.get('/', async (req, res) => {
    const filtros = []
    const valores = []
    if (req.query.estado) {
      if (!['Enviado', 'Error', 'Omitido'].includes(req.query.estado)) throw errores.validacion({ estado: 'Usa Enviado, Error u Omitido.' })
      valores.push(req.query.estado)
      filtros.push(`estado = $${valores.length}`)
    }
    const where = filtros.length ? `where ${filtros.join(' and ')}` : ''
    const { rows } = await db.query(`select * from notificaciones ${where} order by created_at desc limit 200`, valores)
    res.json({
      configuracion: { resend: correo.configurado, modoPrueba: correo.modoPrueba },
      notificaciones: rows.map(mapNotificacion),
    })
  })

  return router
}
