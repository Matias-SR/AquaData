import jwt from 'jsonwebtoken'
import { errores } from './errores.js'

export const COOKIE_SESION = 'aquadata_sesion'

// Permisos por rol: la misma tabla que usa el frontend para mostrar u ocultar opciones.
// Aquí es la que vale: aunque alguien llame a la API sin pasar por la interfaz, se revisa igual.
export const PERMISOS = {
  analista: [
    'ofertas:ver', 'ofertas:gestionar', 'postulaciones:ver', 'postulaciones:gestionar', 'cv:descargar', 'ia:usar',
    'candidatos:ver', 'candidatos:escribir', 'solicitudes:ver', 'solicitudes:crear', 'solicitudes:editar',
    'informe:recibir', 'dashboard:ver', 'agenda:ver', 'agenda:gestionar', 'bitacora:escribir', 'archivos:ver',
    'notificaciones:ver',
  ],
  evaluador: [
    'solicitudes:ver', 'entrevista:gestionar', 'informe:redactar', 'cv:descargar', 'agenda:ver', 'agenda:gestionar',
    'bitacora:escribir', 'archivos:ver', 'archivos:subir',
  ],
  // Jefatura solo consulta: ve indicadores, solicitudes, bitácoras y ofertas, pero no modifica evaluaciones
  // ni abre CV, informes o notas de entrevista. Además administra las cuentas de usuario.
  jefatura: [
    'ofertas:ver', 'solicitudes:ver', 'solicitudes:exportar', 'dashboard:ver', 'agenda:ver', 'notificaciones:ver',
    'usuarios:administrar',
  ],
}

export function tienePermiso(rol, permiso) {
  return (PERMISOS[rol] ?? []).includes(permiso)
}

export function firmarToken(usuario, { secreto, expiraEn }) {
  return jwt.sign(
    { sub: usuario.id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol },
    secreto,
    { expiresIn: expiraEn, issuer: 'aquadata-api', audience: 'aquadata-web' },
  )
}

// Lee el JWT desde la cookie httpOnly (navegador) o desde "Authorization: Bearer" (Swagger, Postman).
function leerToken(req) {
  if (req.cookies?.[COOKIE_SESION]) return req.cookies[COOKIE_SESION]
  const encabezado = req.headers.authorization ?? ''
  if (encabezado.startsWith('Bearer ')) return encabezado.slice(7).trim()
  return null
}

// Verifica firma, vencimiento y que el usuario siga activo en la base (si Jefatura lo desactiva,
// su token deja de servir de inmediato).
export function autenticar({ db, secreto }) {
  return async (req, _res, next) => {
    const token = leerToken(req)
    if (!token) return next(errores.noAutenticado())
    let datos
    try {
      datos = jwt.verify(token, secreto, { issuer: 'aquadata-api', audience: 'aquadata-web' })
    } catch (error) {
      const mensaje = error.name === 'TokenExpiredError'
        ? 'Tu sesión expiró. Inicia sesión nuevamente.'
        : 'El token de sesión no es válido.'
      return next(errores.noAutenticado(mensaje))
    }
    const { rows } = await db.query('select id, nombre, correo, rol, activo from perfiles where id = $1', [datos.sub])
    const usuario = rows[0]
    if (!usuario || !usuario.activo) return next(errores.noAutenticado('Tu usuario no está activo. Contacta a Jefatura.'))
    req.usuario = { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol }
    next()
  }
}

export function requierePermiso(...permisos) {
  return (req, _res, next) => {
    if (!req.usuario) return next(errores.noAutenticado())
    const autorizado = permisos.some((permiso) => tienePermiso(req.usuario.rol, permiso))
    if (!autorizado) return next(errores.prohibido())
    next()
  }
}
