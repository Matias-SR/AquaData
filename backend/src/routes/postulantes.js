import { Router } from 'express'
import { requierePermiso, tienePermiso } from '../middlewares/auth.js'
import { errores, exigirValido } from '../middlewares/errores.js'
import { mapPostulante } from '../utils/mapeos.js'
import { formatearRut, validarCandidato } from '../utils/validaciones.js'

// Candidatos. El Analista ve y edita todos; el Evaluador solo ve los de sus solicitudes;
// Jefatura no accede a datos personales.
export function rutasPostulantes({ db }) {
  const router = Router()

  router.get('/', async (req, res) => {
    if (tienePermiso(req.usuario.rol, 'candidatos:ver')) {
      const { rows } = await db.query('select * from postulantes order by created_at desc')
      return res.json(rows.map(mapPostulante))
    }
    if (req.usuario.rol === 'evaluador') {
      const { rows } = await db.query(
        `select distinct p.* from postulantes p join solicitudes s on s.postulante_id = p.id
         where s.evaluador_id = $1 order by p.created_at desc`,
        [req.usuario.id],
      )
      return res.json(rows.map(mapPostulante))
    }
    throw errores.prohibido('Tu rol no accede a los datos personales de los postulantes.')
  })

  router.get('/:id', async (req, res) => {
    const { rows } = await db.query('select * from postulantes where id = $1', [req.params.id])
    const postulante = rows[0]
    if (!postulante) throw errores.noEncontrado('No encontramos al postulante.')
    if (!tienePermiso(req.usuario.rol, 'candidatos:ver')) {
      const { rows: asignado } = await db.query(
        'select 1 from solicitudes where postulante_id = $1 and evaluador_id = $2', [req.params.id, req.usuario.id])
      if (!asignado.length) throw errores.prohibido('Este postulante no está en tus solicitudes asignadas.')
    }
    res.json(mapPostulante(postulante))
  })

  const datosPostulante = (d) => [
    formatearRut(d.rut), d.nombre.trim(), d.correo.trim().toLowerCase(), d.telefono.trim(), d.cargo.trim(),
    d.familiaCargo, d.origen, d.ubicacion, !!d.referido,
  ]

  router.post('/', requierePermiso('candidatos:escribir'), async (req, res) => {
    const datos = req.body ?? {}
    exigirValido(validarCandidato(datos))
    const { rows: repetido } = await db.query(
      "select 1 from postulantes where regexp_replace(upper(rut), '[^0-9K]', '', 'g') = $1",
      [formatearRut(datos.rut).replace(/[^0-9K]/g, '')],
    )
    if (repetido.length) throw errores.conflicto('Ya existe un postulante con ese RUT.')
    const { rows } = await db.query(
      `insert into postulantes (rut, nombre_completo, correo, telefono, cargo, familia_cargo, origen, ubicacion, referido, fecha_postulacion)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now()) returning *`,
      datosPostulante(datos),
    )
    res.status(201).json(mapPostulante(rows[0]))
  })

  router.put('/:id', requierePermiso('candidatos:escribir'), async (req, res) => {
    const datos = req.body ?? {}
    exigirValido(validarCandidato(datos))
    const { rows } = await db.query(
      `update postulantes set rut = $1, nombre_completo = $2, correo = $3, telefono = $4, cargo = $5, familia_cargo = $6,
         origen = $7, ubicacion = $8, referido = $9 where id = $10 returning *`,
      [...datosPostulante(datos), req.params.id],
    )
    if (!rows[0]) throw errores.noEncontrado('No encontramos al postulante.')
    res.json(mapPostulante(rows[0]))
  })

  return router
}
