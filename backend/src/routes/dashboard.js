import { Router } from 'express'
import { requierePermiso } from '../middlewares/auth.js'
import { errores } from '../middlewares/errores.js'
import { fecha as aFecha } from '../utils/mapeos.js'
import { ESTADOS_GENERALES, ESTADO_GENERAL, ETAPAS, hoyChile, sumarDias } from '../utils/validaciones.js'

const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/

// Indicadores de gestión para Jefatura (solo consulta) y Analista, calculados en la base de datos.
// Filtros opcionales: ?evaluadorId=<uuid>&desde=AAAA-MM-DD&hasta=AAAA-MM-DD (fecha de creación de la solicitud).
export function rutasDashboard({ db }) {
  const router = Router()
  router.use(requierePermiso('dashboard:ver'))

  router.get('/', async (req, res) => {
    const { evaluadorId, desde, hasta } = req.query
    const detalles = {}
    if (desde && !REGEX_FECHA.test(desde)) detalles.desde = 'Usa el formato AAAA-MM-DD.'
    if (hasta && !REGEX_FECHA.test(hasta)) detalles.hasta = 'Usa el formato AAAA-MM-DD.'
    if (desde && hasta && desde > hasta) detalles.hasta = 'La fecha final no puede ser anterior a la inicial.'
    if (Object.keys(detalles).length) throw errores.validacion(detalles)

    const hoy = hoyChile()
    const valores = [hoy]
    const filtros = []
    const agregar = (condicion, valor) => { valores.push(valor); filtros.push(condicion.replace('?', `$${valores.length}`)) }
    if (evaluadorId) agregar('s.evaluador_id = ?::uuid', evaluadorId)
    if (desde) agregar('s.created_at::date >= ?::date', desde)
    if (hasta) agregar('s.created_at::date <= ?::date', hasta)
    const where = filtros.length ? `and ${filtros.join(' and ')}` : ''
    const base = `from solicitudes s left join perfiles e on e.id = s.evaluador_id
                  join postulantes p on p.id = s.postulante_id where $1::date is not null ${where}`
    const atrasada = `(s.estado::text <> 'Informe enviado' and s.fecha_limite < $1::date)`

    const [etapas, evaluadores, resultados, promedio, ofertas, postulaciones, atrasadas, proximas, totPostulaciones, correos, vencen] = await Promise.all([
      db.query(`select s.estado::text as estado, count(*)::int as total ${base} group by 1`, valores),
      db.query(`select e.id, coalesce(e.nombre, 'Sin asignar') as nombre,
                  count(*) filter (where s.estado::text = 'Evaluación recibida')::int as pendientes,
                  count(*) filter (where s.estado::text in ('Entrevista agendada', 'Entrevista realizada'))::int as en_proceso,
                  count(*) filter (where s.estado::text = 'Informe enviado')::int as finalizadas,
                  count(*) filter (where ${atrasada})::int as atrasadas,
                  count(*) filter (where s.estado::text = 'Entrevista agendada' and s.fecha_entrevista >= $1::date)::int as entrevistas_proximas
                ${base} group by e.id, e.nombre order by 2`, valores),
      db.query(`select ev.resultado, count(*)::int as total ${base.replace('where $1', 'join evaluaciones ev on ev.solicitud_id = s.id where $1')}
                and ev.informe_enviado = true and ev.resultado is not null group by ev.resultado order by 2 desc`, valores),
      db.query(`select round(avg(ev.fecha_envio - s.created_at::date)::numeric, 1) as dias
                ${base.replace('where $1', 'join evaluaciones ev on ev.solicitud_id = s.id where $1')} and ev.fecha_envio is not null`, valores),
      db.query(`select count(*) filter (where publicada and not cerrada)::int as publicadas, count(*) filter (where cerrada)::int as cerradas,
                  count(*)::int as total, coalesce(sum(cupos) filter (where publicada and not cerrada), 0)::int as cupos
                from ofertas`),
      db.query(`select o.cargo, count(p.id)::int as total from ofertas o left join postulaciones p on p.oferta_id = o.id
                where o.publicada and not o.cerrada group by o.id, o.cargo order by 2 desc`),
      db.query(`select s.id, p.nombre_completo as candidato, s.cargo, coalesce(e.nombre, 'Sin asignar') as evaluador, s.estado::text as etapa,
                  s.fecha_limite, ($1::date - s.fecha_limite)::int as dias_atraso
                ${base} and ${atrasada} order by s.fecha_limite`, valores),
      db.query(`select s.id, p.nombre_completo as candidato, s.cargo, coalesce(e.nombre, 'Sin asignar') as evaluador,
                  r.fecha, r.hora, r.estado, r.meet_url
                ${base.replace('where $1', "join reservas r on r.solicitud_id = s.id and r.estado in ('Agendada', 'Reprogramada') where $1")}
                  and r.fecha >= $1::date order by r.fecha, r.hora limit 10`, valores),
      db.query(`select count(*)::int as total, count(*) filter (where created_at >= now() - interval '7 days')::int as semana,
                  count(*) filter (where estado = 'Recibida')::int as sin_revisar from postulaciones`),
      db.query(`select count(*) filter (where estado = 'Enviado')::int as enviados, count(*) filter (where estado = 'Error')::int as errores,
                  count(*) filter (where estado = 'Omitido')::int as omitidos from notificaciones`),
      db.query(`select count(*)::int as total ${base} and s.estado::text <> 'Informe enviado'
                  and s.fecha_limite between $1::date and $${valores.length + 1}::date`, [...valores, sumarDias(hoy, 3)]),
    ])

    const porEtapa = Object.fromEntries(ETAPAS.map((etapa) => [etapa, 0]))
    etapas.rows.forEach((fila) => { porEtapa[fila.estado] = fila.total })
    const porEstadoGeneral = Object.fromEntries(ESTADOS_GENERALES.map((estado) => [estado, 0]))
    Object.entries(porEtapa).forEach(([etapa, total]) => { porEstadoGeneral[ESTADO_GENERAL[etapa] ?? 'Pendiente'] += total })
    const dias = promedio.rows[0]?.dias

    res.json({
      filtros: { evaluadorId: evaluadorId ?? null, desde: desde ?? null, hasta: hasta ?? null },
      resumen: {
        postulaciones: totPostulaciones.rows[0].total,
        postulacionesUltimaSemana: totPostulaciones.rows[0].semana,
        postulacionesSinRevisar: totPostulaciones.rows[0].sin_revisar,
        pendientes: porEstadoGeneral.Pendiente,
        entrevistasAgendadas: porEtapa['Entrevista agendada'],
        enCurso: porEstadoGeneral['En proceso'],
        finalizadas: porEstadoGeneral.Finalizada,
        atrasadas: atrasadas.rows.length,
        vencenEn3Dias: vencen.rows[0].total,
      },
      solicitudes: {
        total: Object.values(porEtapa).reduce((a, b) => a + b, 0),
        porEstadoGeneral,
        porEtapa,
        cargaPorEvaluador: evaluadores.rows
          .filter((f) => f.pendientes + f.en_proceso > 0)
          .map((f) => ({ nombre: f.nombre, total: f.pendientes + f.en_proceso })),
        resultados: resultados.rows,
        diasPromedioHastaInforme: dias === null || dias === undefined ? null : Number(dias),
      },
      porEvaluador: evaluadores.rows.map((f) => ({
        id: f.id, nombre: f.nombre, pendientes: f.pendientes, enProceso: f.en_proceso, finalizadas: f.finalizadas,
        atrasadas: f.atrasadas, entrevistasProximas: f.entrevistas_proximas, carga: f.pendientes + f.en_proceso,
      })),
      atrasadas: atrasadas.rows.map((f) => ({
        id: f.id, candidato: f.candidato, cargo: f.cargo, evaluador: f.evaluador, etapa: f.etapa,
        estadoGeneral: ESTADO_GENERAL[f.etapa] ?? 'Pendiente', fechaLimite: aFecha(f.fecha_limite), diasAtraso: f.dias_atraso,
      })),
      proximasEntrevistas: proximas.rows.map((f) => ({
        id: f.id, candidato: f.candidato, cargo: f.cargo, evaluador: f.evaluador,
        fecha: aFecha(f.fecha), hora: String(f.hora).slice(0, 5), estado: f.estado, conMeet: Boolean(f.meet_url),
      })),
      notificaciones: correos.rows[0],
      ofertas: ofertas.rows[0],
      postulacionesPorOferta: postulaciones.rows,
    })
  })

  return router
}
