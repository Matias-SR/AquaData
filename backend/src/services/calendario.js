import { randomUUID } from 'node:crypto'
import { errores } from '../middlewares/errores.js'

// Reservas de entrevista en Google Calendar con enlace de Google Meet.
//
// Autenticación: OAuth 2.0 con "refresh token" de la cuenta de demostración autorizada (aquadata26@gmail.com).
// El backend pide un access token nuevo cuando el anterior vence (duran 1 hora), así la integración
// sigue funcionando sin intervención. Las credenciales viven solo en backend/.env.
//
// Invitados de prueba: el candidato y el evaluador son ficticios, por eso la invitación se envía a
// alias del destinatario de prueba autorizado (ej. aquadata26+candidato@gmail.com), que llegan a la misma
// casilla pero aparecen como dos invitados distintos en el evento.

const API = 'https://www.googleapis.com/calendar/v3'
const URL_TOKEN = 'https://oauth2.googleapis.com/token'

export function aliasDePrueba(correoPrueba, etiqueta) {
  const [usuario, dominio] = String(correoPrueba).split('@')
  if (!usuario || !dominio) return null
  return `${usuario.split('+')[0]}+${etiqueta}@${dominio}`
}

function sumarMinutos(fecha, hora, minutos) {
  const [a, m, d] = fecha.split('-').map(Number)
  const [h, min] = String(hora).split(':').map(Number)
  const fin = new Date(Date.UTC(a, m - 1, d, h, min + minutos))
  const dos = (n) => String(n).padStart(2, '0')
  return `${fin.getUTCFullYear()}-${dos(fin.getUTCMonth() + 1)}-${dos(fin.getUTCDate())}T${dos(fin.getUTCHours())}:${dos(fin.getUTCMinutes())}:00`
}

export function crearServicioCalendario({ config, fetchImpl = fetch }) {
  const c = config.integraciones
  const conRefresh = Boolean(c.googleClientId && c.googleClientSecret && c.googleRefreshToken)
  let tokenCache = null

  async function obtenerToken() {
    if (!conRefresh) {
      if (c.googleAccessToken) return c.googleAccessToken
      throw errores.servicio('Google Calendar no está configurado en el servidor.')
    }
    if (tokenCache && tokenCache.vence > Date.now() + 60_000) return tokenCache.valor
    let respuesta
    try {
      respuesta = await fetchImpl(URL_TOKEN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: c.googleClientId,
          client_secret: c.googleClientSecret,
          refresh_token: c.googleRefreshToken,
          grant_type: 'refresh_token',
        }).toString(),
        signal: AbortSignal.timeout(15000),
      })
    } catch {
      throw errores.servicio('No fue posible conectar con Google para renovar la autorización.')
    }
    const datos = await respuesta.json().catch(() => ({}))
    if (!respuesta.ok || !datos.access_token) {
      throw errores.servicio(`Google rechazó la autorización (${datos.error || respuesta.status}). Revisa GOOGLE_REFRESH_TOKEN.`)
    }
    tokenCache = { valor: datos.access_token, vence: Date.now() + (Number(datos.expires_in) || 3600) * 1000 }
    return tokenCache.valor
  }

  async function llamar(metodo, ruta, cuerpo) {
    const token = await obtenerToken()
    let respuesta
    try {
      respuesta = await fetchImpl(`${API}${ruta}`, {
        method: metodo,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        signal: AbortSignal.timeout(20000),
      })
    } catch {
      throw errores.servicio('No fue posible conectar con Google Calendar.')
    }
    const datos = await respuesta.json().catch(() => ({}))
    if (!respuesta.ok) {
      if (respuesta.status === 401) tokenCache = null
      throw errores.servicio(`Google Calendar rechazó la operación: ${datos?.error?.message || respuesta.status}.`)
    }
    return datos
  }

  const calendario = encodeURIComponent(c.googleCalendarId)
  const resultado = (evento) => ({
    id: evento.id,
    calendarId: c.googleCalendarId,
    meetUrl: evento.hangoutLink ?? evento.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri ?? null,
    eventoUrl: evento.htmlLink ?? null,
    estado: evento.status ?? null,
    inicio: evento.start?.dateTime ?? null,
    invitados: (evento.attendees ?? []).map((a) => ({ correo: a.email, respuesta: a.responseStatus })),
  })

  return {
    get configurado() { return conRefresh || Boolean(c.googleAccessToken) },
    zonaHoraria: c.zonaHoraria,

    // Correos a los que se envía la invitación: alias de prueba del candidato y del evaluador.
    // Sin destinatario de prueba no se invita a nadie en modo prueba, y nunca a casillas @aquachile.cl reales.
    invitadosDePrueba({ candidato, evaluador }) {
      const interno = (correo) => String(correo ?? '').toLowerCase().endsWith(`@${config.dominioCorporativo}`)
      const destino = (correo, etiqueta) => {
        if (c.correoPrueba) return aliasDePrueba(c.correoPrueba, etiqueta)
        return c.modoPrueba || interno(correo) ? null : correo
      }
      return [
        { rol: 'Candidato/a', nombre: candidato.nombre, correoOriginal: candidato.correo, correo: destino(candidato.correo, 'candidato') },
        { rol: 'Evaluador/a', nombre: evaluador.nombre, correoOriginal: evaluador.correo, correo: destino(evaluador.correo, 'evaluador') },
      ]
    },

    async crearEvento({ titulo, descripcion, fecha, hora, duracionMin, invitados }) {
      const evento = await llamar('POST', `/calendars/${calendario}/events?conferenceDataVersion=1&sendUpdates=all`, {
        summary: titulo,
        description: descripcion,
        start: { dateTime: `${fecha}T${String(hora).slice(0, 5)}:00`, timeZone: c.zonaHoraria },
        end: { dateTime: sumarMinutos(fecha, hora, duracionMin), timeZone: c.zonaHoraria },
        attendees: invitados.filter((i) => i.correo).map((i) => ({ email: i.correo, displayName: `${i.nombre} (${i.rol})` })),
        conferenceData: { createRequest: { requestId: randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } } },
        reminders: { useDefault: false, overrides: [{ method: 'email', minutes: 24 * 60 }, { method: 'popup', minutes: 30 }] },
        guestsCanInviteOthers: false,
        guestsCanSeeOtherGuests: true,
      })
      // Meet a veces se crea un instante después: si aún no viene el enlace, se consulta una vez más.
      if (!resultado(evento).meetUrl) return resultado(await llamar('GET', `/calendars/${calendario}/events/${encodeURIComponent(evento.id)}`))
      return resultado(evento)
    },

    async reprogramarEvento(eventoId, { fecha, hora, duracionMin, descripcion }) {
      const evento = await llamar('PATCH', `/calendars/${calendario}/events/${encodeURIComponent(eventoId)}?conferenceDataVersion=1&sendUpdates=all`, {
        start: { dateTime: `${fecha}T${String(hora).slice(0, 5)}:00`, timeZone: c.zonaHoraria },
        end: { dateTime: sumarMinutos(fecha, hora, duracionMin), timeZone: c.zonaHoraria },
        ...(descripcion ? { description: descripcion } : {}),
      })
      return resultado(evento)
    },

    async obtenerEvento(eventoId) {
      return resultado(await llamar('GET', `/calendars/${calendario}/events/${encodeURIComponent(eventoId)}`))
    },
  }
}
