import { Router } from 'express'
import { errores } from '../middlewares/errores.js'

// Reenvía a Resend y Google Calendar agregando las claves en el servidor: el navegador nunca las conoce.
// Antes este reenvío lo hacía el proxy de Vite (solo en desarrollo); ahora también funciona desplegado.
export function rutasIntegraciones({ config, fetchImpl = fetch }) {
  const router = Router()

  async function reenviar(req, res, { url, token, nombre }) {
    if (!token) throw errores.servicio(`${nombre} no está configurado en el servidor.`)
    let respuesta
    try {
      respuesta = await fetchImpl(url, {
        method: req.method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body ?? {}),
      })
    } catch {
      throw errores.servicio(`No fue posible conectar con ${nombre}.`)
    }
    const texto = await respuesta.text()
    res.status(respuesta.status).type(respuesta.headers.get('content-type') ?? 'application/json').send(texto)
  }

  router.all('/resend/*ruta', (req, res) => reenviar(req, res, {
    nombre: 'Resend',
    token: config.integraciones.resendApiKey,
    url: `https://api.resend.com/${req.params.ruta.join('/')}`,
  }))

  router.all('/google-calendar/*ruta', (req, res) => {
    const ruta = req.params.ruta.join('/')
      .replace(/^calendars\/primary\//, `calendars/${encodeURIComponent(config.integraciones.googleCalendarId)}/`)
    return reenviar(req, res, {
      nombre: 'Google Calendar',
      token: config.integraciones.googleAccessToken,
      url: `https://www.googleapis.com/calendar/v3/${ruta}`,
    })
  })

  return router
}
