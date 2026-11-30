import { Router } from 'express'
import { requierePermiso } from '../middlewares/auth.js'
import { ESTADOS_GENERALES, ESTADO_GENERAL, ETAPAS } from '../utils/validaciones.js'

// Indicadores consolidados para Jefatura y Analista, calculados en la base de datos.
export function rutasDashboard({ db }) {
  const router = Router()
  router.use(requierePermiso('dashboard:ver'))

  router.get('/', async (_req, res) => {
    const [etapas, evaluadores, resultados, promedio, ofertas, postulaciones] = await Promise.all([
      db.query('select estado, count(*)::int as total from solicitudes group by estado'),
      db.query(`select coalesce(e.nombre, 'Sin asignar') as nombre, count(*)::int as total
                from solicitudes s left join perfiles e on e.id = s.evaluador_id
                where s.estado <> 'Informe enviado' group by 1 order by 2 desc`),
      db.query(`select resultado, count(*)::int as total from evaluaciones
                where informe_enviado = true and resultado is not null group by resultado order by 2 desc`),
      db.query(`select round(avg(ev.fecha_envio - s.created_at::date)::numeric, 1) as dias
                from solicitudes s join evaluaciones ev on ev.solicitud_id = s.id where ev.fecha_envio is not null`),
      db.query(`select count(*) filter (where publicada)::int as publicadas, count(*)::int as total, coalesce(sum(cupos) filter (where publicada), 0)::int as cupos
                from ofertas`),
      db.query(`select o.cargo, count(p.id)::int as total from ofertas o left join postulaciones p on p.oferta_id = o.id
                where o.publicada group by o.id, o.cargo order by 2 desc`),
    ])
    const porEtapa = Object.fromEntries(ETAPAS.map((etapa) => [etapa, 0]))
    etapas.rows.forEach((fila) => { porEtapa[fila.estado] = fila.total })
    const porEstadoGeneral = Object.fromEntries(ESTADOS_GENERALES.map((estado) => [estado, 0]))
    Object.entries(porEtapa).forEach(([etapa, total]) => { porEstadoGeneral[ESTADO_GENERAL[etapa] ?? 'Pendiente'] += total })

    res.json({
      solicitudes: {
        total: Object.values(porEtapa).reduce((a, b) => a + b, 0),
        porEstadoGeneral,
        porEtapa,
        cargaPorEvaluador: evaluadores.rows,
        resultados: resultados.rows,
        diasPromedioHastaInforme: promedio.rows[0]?.dias === null || promedio.rows[0]?.dias === undefined ? null : Number(promedio.rows[0].dias),
      },
      ofertas: ofertas.rows[0],
      postulacionesPorOferta: postulaciones.rows,
    })
  })

  return router
}
