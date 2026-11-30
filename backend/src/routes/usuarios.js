import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { requierePermiso } from '../middlewares/auth.js'
import { errores, exigirValido } from '../middlewares/errores.js'
import { mapUsuario } from '../utils/mapeos.js'
import { validarUsuario } from '../utils/validaciones.js'

const RONDAS_BCRYPT = 10

export function rutasUsuarios({ db }) {
  const router = Router()

  // Directorio mínimo (nombre y rol) para asignar evaluadores y mostrar responsables.
  router.get('/directorio', async (_req, res) => {
    const { rows } = await db.query("select id, nombre, rol from perfiles where activo = true order by nombre")
    res.json(rows)
  })

  router.use(requierePermiso('usuarios:administrar'))

  router.get('/', async (_req, res) => {
    const { rows } = await db.query('select id, nombre, correo, rol, activo from perfiles order by nombre')
    res.json(rows.map(mapUsuario))
  })

  router.post('/', async (req, res) => {
    const datos = req.body ?? {}
    exigirValido(validarUsuario(datos))
    const hash = await bcrypt.hash(String(datos.password), RONDAS_BCRYPT)
    const { rows } = await db.query(
      `insert into perfiles (nombre, correo, rol, activo, password_hash) values ($1, $2, $3, true, $4)
       returning id, nombre, correo, rol, activo`,
      [datos.nombre.trim(), datos.correo.trim().toLowerCase(), datos.rol, hash],
    )
    res.status(201).json(mapUsuario(rows[0]))
  })

  async function protegerUltimaJefatura(id, { nuevoRol, activo }) {
    const { rows } = await db.query("select id from perfiles where rol = 'jefatura' and activo = true")
    const quedaSinJefatura = rows.length === 1 && rows[0].id === id && (nuevoRol !== 'jefatura' || activo === false)
    if (quedaSinJefatura) throw errores.conflicto('Debe quedar al menos una cuenta activa de Jefatura.')
  }

  router.put('/:id', async (req, res) => {
    const datos = req.body ?? {}
    exigirValido(validarUsuario(datos, { edicion: true }))
    await protegerUltimaJefatura(req.params.id, { nuevoRol: datos.rol })
    const hash = datos.password ? await bcrypt.hash(String(datos.password), RONDAS_BCRYPT) : null
    const { rows } = await db.query(
      `update perfiles set nombre = $1, correo = $2, rol = $3, password_hash = coalesce($4, password_hash)
       where id = $5 returning id, nombre, correo, rol, activo`,
      [datos.nombre.trim(), datos.correo.trim().toLowerCase(), datos.rol, hash, req.params.id],
    )
    if (!rows[0]) throw errores.noEncontrado('No encontramos al usuario.')
    res.json(mapUsuario(rows[0]))
  })

  router.patch('/:id/activo', async (req, res) => {
    if (typeof req.body?.activo !== 'boolean') throw errores.validacion({ activo: 'Indica true o false.' })
    if (req.params.id === req.usuario.id && req.body.activo === false) {
      throw errores.conflicto('No puedes desactivar tu propia cuenta.')
    }
    const { rows: actual } = await db.query('select rol from perfiles where id = $1', [req.params.id])
    if (!actual[0]) throw errores.noEncontrado('No encontramos al usuario.')
    await protegerUltimaJefatura(req.params.id, { nuevoRol: actual[0].rol, activo: req.body.activo })
    const { rows } = await db.query(
      'update perfiles set activo = $1 where id = $2 returning id, nombre, correo, rol, activo', [req.body.activo, req.params.id])
    res.json(mapUsuario(rows[0]))
  })

  return router
}
