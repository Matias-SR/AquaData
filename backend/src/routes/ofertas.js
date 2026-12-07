import { Router } from 'express'
import { requierePermiso } from '../middlewares/auth.js'
import { errores, exigirValido } from '../middlewares/errores.js'
import { MENSAJES } from '../services/correo.js'
import { mapOferta } from '../utils/mapeos.js'
import { MOTIVOS_CIERRE, validarOferta } from '../utils/validaciones.js'

const SELECT_OFERTA = `
  select o.*, (select count(*) from postulaciones p where p.oferta_id = o.id) as total_postulaciones
  from ofertas o`

function valoresOferta(d) {
  return [
    d.cargo.trim(), d.familiaCargo, d.ubicacion, d.modalidad, d.fechaPublicacion || null, Number(d.cupos),
    d.descripcion.trim(), d.funciones.trim(), d.requisitos.trim(), d.beneficios.trim(),
    Number(d.sueldoMin), Number(d.sueldoMax), d.fechaCierre || null,
  ]
}

// Panel de ofertas: el Analista las gestiona; Jefatura solo las consulta.
export function rutasOfertas({ db, correo }) {
  const router = Router()
  router.use(requierePermiso('ofertas:ver'))
  const gestionar = requierePermiso('ofertas:gestionar')

  const buscar = async (id) => {
    const { rows } = await db.query(`${SELECT_OFERTA} where o.id = $1`, [id])
    if (!rows[0]) throw errores.noEncontrado('No encontramos la oferta.')
    return rows[0]
  }

  router.get('/', async (req, res) => {
    const filtros = []
    const valores = []
    if (req.query.publicada === 'true' || req.query.publicada === 'false') {
      valores.push(req.query.publicada === 'true')
      filtros.push(`o.publicada = $${valores.length}`)
    }
    if (req.query.cerrada === 'true' || req.query.cerrada === 'false') {
      valores.push(req.query.cerrada === 'true')
      filtros.push(`o.cerrada = $${valores.length}`)
    }
    const where = filtros.length ? `where ${filtros.join(' and ')}` : ''
    const { rows } = await db.query(`${SELECT_OFERTA} ${where} order by o.created_at desc`, valores)
    res.json(rows.map((row) => mapOferta(row)))
  })

  router.get('/:id', async (req, res) => {
    res.json(mapOferta(await buscar(req.params.id)))
  })

  router.post('/', gestionar, async (req, res) => {
    const datos = req.body ?? {}
    exigirValido(validarOferta(datos))
    const publicar = datos.publicada === true
    const { rows } = await db.query(
      `insert into ofertas (cargo, familia_cargo, ubicacion, modalidad, fecha_publicacion, cupos, descripcion, funciones,
         requisitos, beneficios, sueldo_min, sueldo_max, fecha_cierre, publicada, creada_por)
       values ($1, $2, $3, $4, coalesce($5::date, case when $14 then current_date end), $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       returning id`,
      [...valoresOferta(datos), publicar, req.usuario.id],
    )
    res.status(201).json(mapOferta(await buscar(rows[0].id)))
  })

  router.put('/:id', gestionar, async (req, res) => {
    const oferta = await buscar(req.params.id)
    if (oferta.cerrada) throw errores.conflicto('La oferta está cerrada: ya no se puede editar.')
    const datos = req.body ?? {}
    exigirValido(validarOferta(datos))
    await db.query(
      `update ofertas set cargo = $1, familia_cargo = $2, ubicacion = $3, modalidad = $4, fecha_publicacion = $5,
         cupos = $6, descripcion = $7, funciones = $8, requisitos = $9, beneficios = $10, sueldo_min = $11,
         sueldo_max = $12, fecha_cierre = $13, updated_at = now()
       where id = $14`,
      [...valoresOferta(datos), req.params.id],
    )
    res.json(mapOferta(await buscar(req.params.id)))
  })

  // Publicar deja la oferta visible en el portal y registra la fecha de publicación si no tenía.
  router.patch('/:id/publicacion', gestionar, async (req, res) => {
    if (typeof req.body?.publicada !== 'boolean') {
      throw errores.validacion({ publicada: 'Indica true para publicar o false para despublicar.' })
    }
    const oferta = await buscar(req.params.id)
    if (oferta.cerrada) throw errores.conflicto('La oferta está cerrada: no se puede volver a publicar.')
    await db.query(
      `update ofertas set publicada = $1,
         fecha_publicacion = case when $1 then coalesce(fecha_publicacion, current_date) else fecha_publicacion end,
         updated_at = now()
       where id = $2`,
      [req.body.publicada, req.params.id],
    )
    res.json(mapOferta(await buscar(req.params.id)))
  })

  // Cierre definitivo: por falta de cupos / vacantes cubiertas o por decisión administrativa.
  // Sale del portal y a los postulantes que seguían en revisión se les avisa con respeto que el proceso terminó.
  router.patch('/:id/cierre', gestionar, async (req, res) => {
    const motivo = req.body?.motivo
    if (!MOTIVOS_CIERRE.includes(motivo)) throw errores.validacion({ motivo: `Indica el motivo: ${MOTIVOS_CIERRE.join(', ')}.` })
    const oferta = await buscar(req.params.id)
    if (oferta.cerrada) throw errores.conflicto('La oferta ya estaba cerrada.')
    const pendientes = await db.transaccion(async (tx) => {
      await tx.query(
        `update ofertas set cerrada = true, publicada = false, motivo_cierre = $1, cerrada_en = now(), updated_at = now(),
           fecha_cierre = least(coalesce(fecha_cierre, current_date), current_date)
         where id = $2`,
        [motivo, req.params.id],
      )
      const { rows } = await tx.query(
        `update postulaciones pa set estado = 'No continúa' from postulantes p
         where pa.postulante_id = p.id and pa.oferta_id = $1 and pa.estado in ('Recibida', 'En revisión')
         returning pa.id, p.nombre_completo, p.correo`,
        [req.params.id],
      )
      return rows
    })
    for (const p of pendientes) {
      await correo.enviar({
        evento: 'Cierre de proceso', para: p.correo, postulacionId: p.id,
        mensaje: MENSAJES.ofertaCerrada({ nombre: p.nombre_completo, cargo: oferta.cargo, motivo }),
      })
    }
    res.json({ ...mapOferta(await buscar(req.params.id)), postulantesNotificados: pendientes.length })
  })

  // Solo se elimina si nadie ha postulado; si tiene postulaciones se despublica para no perder el historial.
  router.delete('/:id', gestionar, async (req, res) => {
    const oferta = await buscar(req.params.id)
    if (Number(oferta.total_postulaciones) > 0) {
      throw errores.conflicto('La oferta tiene postulaciones: despublícala en vez de eliminarla.')
    }
    await db.query('delete from ofertas where id = $1', [req.params.id])
    res.status(204).end()
  })

  return router
}
