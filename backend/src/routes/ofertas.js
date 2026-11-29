import { Router } from 'express'
import { requierePermiso } from '../middlewares/auth.js'
import { errores, exigirValido } from '../middlewares/errores.js'
import { mapOferta } from '../utils/mapeos.js'
import { validarOferta } from '../utils/validaciones.js'

const SELECT_OFERTA = `
  select o.*, (select count(*) from postulaciones p where p.oferta_id = o.id) as total_postulaciones
  from ofertas o`

function valoresOferta(d) {
  return [
    d.cargo.trim(), d.familiaCargo, d.ubicacion, d.modalidad, d.fechaPublicacion || null, Number(d.cupos),
    d.descripcion.trim(), d.funciones.trim(), d.requisitos.trim(), d.beneficios.trim(),
    Number(d.sueldoMin), Number(d.sueldoMax),
  ]
}

// Panel de administración de ofertas (Analista y Jefatura).
export function rutasOfertas({ db }) {
  const router = Router()
  router.use(requierePermiso('ofertas:gestionar'))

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
    const where = filtros.length ? `where ${filtros.join(' and ')}` : ''
    const { rows } = await db.query(`${SELECT_OFERTA} ${where} order by o.created_at desc`, valores)
    res.json(rows.map((row) => mapOferta(row)))
  })

  router.get('/:id', async (req, res) => {
    res.json(mapOferta(await buscar(req.params.id)))
  })

  router.post('/', async (req, res) => {
    const datos = req.body ?? {}
    exigirValido(validarOferta(datos))
    const publicar = datos.publicada === true
    const { rows } = await db.query(
      `insert into ofertas (cargo, familia_cargo, ubicacion, modalidad, fecha_publicacion, cupos, descripcion, funciones,
         requisitos, beneficios, sueldo_min, sueldo_max, publicada, creada_por)
       values ($1, $2, $3, $4, coalesce($5::date, case when $13 then current_date end), $6, $7, $8, $9, $10, $11, $12, $13, $14)
       returning id`,
      [...valoresOferta(datos), publicar, req.usuario.id],
    )
    res.status(201).json(mapOferta(await buscar(rows[0].id)))
  })

  router.put('/:id', async (req, res) => {
    await buscar(req.params.id)
    const datos = req.body ?? {}
    exigirValido(validarOferta(datos))
    await db.query(
      `update ofertas set cargo = $1, familia_cargo = $2, ubicacion = $3, modalidad = $4, fecha_publicacion = $5,
         cupos = $6, descripcion = $7, funciones = $8, requisitos = $9, beneficios = $10, sueldo_min = $11,
         sueldo_max = $12, updated_at = now()
       where id = $13`,
      [...valoresOferta(datos), req.params.id],
    )
    res.json(mapOferta(await buscar(req.params.id)))
  })

  // Publicar deja la oferta visible en el portal y registra la fecha de publicación si no tenía.
  router.patch('/:id/publicacion', async (req, res) => {
    if (typeof req.body?.publicada !== 'boolean') {
      throw errores.validacion({ publicada: 'Indica true para publicar o false para despublicar.' })
    }
    await buscar(req.params.id)
    await db.query(
      `update ofertas set publicada = $1,
         fecha_publicacion = case when $1 then coalesce(fecha_publicacion, current_date) else fecha_publicacion end,
         updated_at = now()
       where id = $2`,
      [req.body.publicada, req.params.id],
    )
    res.json(mapOferta(await buscar(req.params.id)))
  })

  // Solo se elimina si nadie ha postulado; si tiene postulaciones se despublica para no perder el historial.
  router.delete('/:id', async (req, res) => {
    const oferta = await buscar(req.params.id)
    if (Number(oferta.total_postulaciones) > 0) {
      throw errores.conflicto('La oferta tiene postulaciones: despublícala en vez de eliminarla.')
    }
    await db.query('delete from ofertas where id = $1', [req.params.id])
    res.status(204).end()
  })

  return router
}
