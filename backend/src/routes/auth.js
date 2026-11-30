import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { COOKIE_SESION, firmarToken } from '../middlewares/auth.js'
import { errores, exigirValido } from '../middlewares/errores.js'
import { limitarIntentos } from '../middlewares/limite.js'

const OCHO_HORAS_MS = 8 * 60 * 60 * 1000

export function rutasAuth({ db, config, autenticar }) {
  const router = Router()
  const opcionesCookie = {
    httpOnly: true, // JavaScript del navegador no puede leer el token (protege ante XSS).
    sameSite: 'strict', // El navegador no la envía desde otros sitios (protege ante CSRF).
    secure: config.cookieSegura, // Solo por HTTPS en producción.
    path: '/',
  }

  // Cuenta los intentos fallidos por IP; un login correcto reinicia el contador.
  const limiteLogin = limitarIntentos({
    maximo: config.maxIntentosLogin, ventanaMs: 15 * 60 * 1000,
    mensaje: 'Demasiados intentos de inicio de sesión. Espera 15 minutos.',
  })

  router.post('/login', limiteLogin, async (req, res) => {
    const correo = String(req.body?.correo ?? '').trim().toLowerCase()
    const password = String(req.body?.password ?? '')
    const detalles = {}
    if (!correo) detalles.correo = 'Ingresa tu correo.'
    if (!password) detalles.password = 'Ingresa tu contraseña.'
    exigirValido(detalles)

    const { rows } = await db.query(
      'select id, nombre, correo, rol, activo, password_hash from perfiles where lower(correo) = $1',
      [correo],
    )
    const usuario = rows[0]
    // Mismo mensaje si el correo no existe o la clave es incorrecta: no se revela qué cuentas existen.
    const claveCorrecta = usuario?.password_hash ? await bcrypt.compare(password, usuario.password_hash) : false
    if (!usuario || !claveCorrecta) throw errores.noAutenticado('Correo o contraseña incorrectos.')
    if (!usuario.activo) throw errores.noAutenticado('Tu usuario está desactivado. Contacta a Jefatura.')

    limiteLogin.reiniciar(req)
    const token = firmarToken(usuario, { secreto: config.jwtSecreto, expiraEn: '8h' })
    res.cookie(COOKIE_SESION, token, { ...opcionesCookie, maxAge: OCHO_HORAS_MS })
    res.json({
      usuario: { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol },
      token,
      expiraEn: '8h',
    })
  })

  router.post('/logout', (_req, res) => {
    res.clearCookie(COOKIE_SESION, opcionesCookie)
    res.status(204).end()
  })

  router.get('/me', autenticar, (req, res) => {
    res.json({ usuario: req.usuario })
  })

  return router
}
