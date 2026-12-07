import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { COOKIE_SESION, firmarToken } from '../middlewares/auth.js'
import { errores, exigirValido } from '../middlewares/errores.js'
import { limitarIntentos } from '../middlewares/limite.js'

// Simulación de Microsoft Entra ID (OpenID Connect). En producción el id_token lo emitiría
// https://login.microsoftonline.com/<tenant>/v2.0 y se validaría con sus claves públicas (JWKS).
// Aquí un "proveedor de identidad simulado" lo firma con una clave distinta a la de la sesión.
export const ENTRA_TENANT_SIMULADO = 'aquachile-tenant-simulado'
export const ENTRA_EMISOR = `https://login.microsoftonline.com/${ENTRA_TENANT_SIMULADO}/v2.0`
export const ENTRA_CLIENTE = 'aquadata-web'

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
    if (correo && !correo.endsWith(`@${config.dominioCorporativo}`)) {
      detalles.correo = `Usa tu correo corporativo @${config.dominioCorporativo}.`
    }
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
    iniciarSesion(res, usuario, 'contraseña')
  })

  function iniciarSesion(res, usuario, metodo) {
    const token = firmarToken(usuario, { secreto: config.jwtSecreto, expiraEn: '8h' })
    res.cookie(COOKIE_SESION, token, { ...opcionesCookie, maxAge: OCHO_HORAS_MS })
    res.json({
      usuario: { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol },
      token,
      expiraEn: '8h',
      metodo,
    })
  }

  // ---------- Microsoft Entra ID (simulado) ----------
  const secretoEntra = `${config.jwtSecreto}:entra-simulado`
  const exigirEntra = (_req, _res, next) => (config.entraSimulado
    ? next()
    : next(errores.noEncontrado('El acceso corporativo simulado está desactivado.')))

  // Paso 1 (proveedor de identidad simulado): la persona se autentica con su cuenta corporativa
  // y recibe un id_token firmado, válido por 5 minutos.
  router.post('/entra/autorizar', exigirEntra, limiteLogin, async (req, res) => {
    const correo = String(req.body?.correo ?? '').trim().toLowerCase()
    const password = String(req.body?.password ?? '')
    const detalles = {}
    if (!correo.endsWith(`@${config.dominioCorporativo}`)) detalles.correo = `La cuenta debe pertenecer al dominio @${config.dominioCorporativo}.`
    if (!password) detalles.password = 'Ingresa tu contraseña corporativa.'
    exigirValido(detalles)
    const { rows } = await db.query('select id, nombre, correo, password_hash from perfiles where lower(correo) = $1', [correo])
    const valida = rows[0]?.password_hash ? await bcrypt.compare(password, rows[0].password_hash) : false
    if (!valida) throw errores.noAutenticado('No pudimos verificar tu cuenta corporativa.')
    limiteLogin.reiniciar(req)
    const idToken = jwt.sign(
      { oid: rows[0].id, preferred_username: rows[0].correo, name: rows[0].nombre, tid: ENTRA_TENANT_SIMULADO, nonce: req.body?.nonce ?? randomUUID() },
      secretoEntra,
      { issuer: ENTRA_EMISOR, audience: ENTRA_CLIENTE, expiresIn: '5m', subject: rows[0].id },
    )
    res.json({ idToken, tokenType: 'id_token', emisor: ENTRA_EMISOR, expiraEn: '5m' })
  })

  // Paso 2 (AquaData): valida el id_token (firma, emisor, audiencia, tenant, vigencia y dominio),
  // busca el perfil y su rol en la base, y abre la sesión normal con el JWT propio de la aplicación.
  router.post('/entra/callback', exigirEntra, async (req, res) => {
    let datos
    try {
      datos = jwt.verify(String(req.body?.idToken ?? ''), secretoEntra, { issuer: ENTRA_EMISOR, audience: ENTRA_CLIENTE })
    } catch {
      throw errores.noAutenticado('El token de Microsoft Entra ID no es válido o expiró.')
    }
    if (datos.tid !== ENTRA_TENANT_SIMULADO) throw errores.noAutenticado('El token pertenece a otro tenant.')
    const correo = String(datos.preferred_username ?? '').toLowerCase()
    if (!correo.endsWith(`@${config.dominioCorporativo}`)) throw errores.prohibido(`Solo se aceptan cuentas @${config.dominioCorporativo}.`)
    const { rows } = await db.query('select id, nombre, correo, rol, activo from perfiles where lower(correo) = $1', [correo])
    const usuario = rows[0]
    if (!usuario) throw errores.prohibido('Tu cuenta corporativa no tiene un perfil asignado en AquaData. Contacta a Jefatura.')
    if (!usuario.activo) throw errores.noAutenticado('Tu usuario está desactivado. Contacta a Jefatura.')
    iniciarSesion(res, usuario, 'entra-id-simulado')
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
