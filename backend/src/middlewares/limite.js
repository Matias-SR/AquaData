import { ErrorApi } from './errores.js'

// Límite simple de intentos por IP (en memoria). Frena ataques de fuerza bruta al login
// y envíos masivos al formulario público.
export function limitarIntentos({ maximo, ventanaMs, mensaje }) {
  const intentos = new Map()
  const middleware = (req, _res, next) => {
    const ahora = Date.now()
    const clave = req.ip ?? 'desconocido'
    const registro = intentos.get(clave)
    if (!registro || ahora - registro.inicio > ventanaMs) {
      intentos.set(clave, { inicio: ahora, cantidad: 1 })
      return next()
    }
    registro.cantidad += 1
    if (registro.cantidad > maximo) return next(new ErrorApi(429, 'DEMASIADOS_INTENTOS', mensaje))
    next()
  }
  // Borra el contador de una IP (por ejemplo, después de un login correcto).
  middleware.reiniciar = (req) => intentos.delete(req.ip ?? 'desconocido')
  return middleware
}
