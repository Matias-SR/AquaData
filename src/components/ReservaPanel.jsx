import { useState } from 'react'
import { Badge, Button, Col, Form, Row, Spinner } from 'react-bootstrap'
import { api } from '../lib/api.js'
import { formatearFecha, formatearHora } from '../utils/estados.js'
import { sumarDias, validarEntrevista } from '../utils/validaciones.js'

const COLOR_ESTADO = { Agendada: 'primary', Reprogramada: 'warning', Realizada: 'success', Cancelada: 'secondary' }
const manana = () => sumarDias(new Date().toLocaleDateString('en-CA'), 1)

// Reserva de la entrevista en Google Calendar con enlace de Meet: agendar, reprogramar y verificar.
// Props: solicitud, puedeGestionar, onAgendar(entrevista) -> Promise, onMensaje({variant, texto})
export default function ReservaPanel({ solicitud, puedeGestionar, onAgendar, onMensaje }) {
  const { reserva } = solicitud
  const [datos, setDatos] = useState(reserva
    ? { fecha: reserva.fecha, hora: formatearHora(reserva.hora), duracionMin: String(reserva.duracionMin ?? 45) }
    : { fecha: manana(), hora: '10:00', duracionMin: '45' })
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [verificacion, setVerificacion] = useState(null)
  const agendable = ['Evaluación recibida', 'Entrevista agendada'].includes(solicitud.estado)

  const cambiar = (campo) => (ev) => {
    setDatos((d) => ({ ...d, [campo]: ev.target.value }))
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }))
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    const e = validarEntrevista(datos)
    setErrores(e)
    if (Object.keys(e).length) return
    setGuardando(true)
    try {
      await onAgendar(datos)
      onMensaje({ variant: 'success', texto: reserva
        ? 'Entrevista reprogramada: se actualizó el mismo evento de Google Calendar y se avisó al candidato.'
        : 'Entrevista agendada en Google Calendar con enlace de Meet. Se enviaron las invitaciones y el aviso por correo.' })
    } catch (err) {
      setErrores(err.detalles ?? {})
      onMensaje({ variant: 'danger', texto: `No fue posible agendar: ${err.message}` })
    } finally {
      setGuardando(false)
    }
  }

  const verificar = async () => {
    try {
      setVerificacion(await api.get(`/solicitudes/${solicitud.id}/reserva?sincronizar=true`))
    } catch (err) {
      setVerificacion({ error: err.message })
    }
  }

  return (
    <section className="bloque" data-tour="reserva">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h2 className="h6 mb-0">Entrevista · Google Calendar y Meet</h2>
        {reserva && <Badge bg={COLOR_ESTADO[reserva.estado] ?? 'secondary'}>{reserva.estado}</Badge>}
      </div>

      {reserva ? (
        <div className="reserva-resumen mb-3">
          <p className="mb-2 fw-semibold">
            {formatearFecha(reserva.fecha)} · {formatearHora(reserva.hora)} hrs · {reserva.duracionMin} min
            {reserva.reprogramaciones > 0 && <span className="text-secondary fw-normal"> · reprogramada {reserva.reprogramaciones} {reserva.reprogramaciones === 1 ? 'vez' : 'veces'}</span>}
          </p>
          <div className="d-flex flex-wrap gap-2 mb-2">
            {reserva.meetUrl && <Button size="sm" href={reserva.meetUrl} target="_blank" rel="noopener">Unirse a Google Meet</Button>}
            {reserva.eventoUrl && <Button size="sm" variant="outline-primary" href={reserva.eventoUrl} target="_blank" rel="noopener">Ver en Google Calendar</Button>}
            {reserva.sincronizada && <Button size="sm" variant="outline-secondary" onClick={verificar}>Verificar con Google</Button>}
          </div>
          {!reserva.sincronizada && (
            <p className="small text-warning-emphasis mb-2">Reserva guardada solo en AquaData (aún sin evento en Google Calendar). Al reprogramarla se crea el evento con Meet.</p>
          )}
          {reserva.invitados?.length > 0 && (
            <ul className="small text-secondary mb-0 ps-3">
              {reserva.invitados.map((i) => <li key={i.rol}>{i.rol}: {i.nombre}{i.correo ? ` · invitación a ${i.correo}` : ''}</li>)}
            </ul>
          )}
          {verificacion && (
            <p className={`small mt-2 mb-0 ${verificacion.consistente ? 'text-success' : 'text-danger'}`} role="status">
              {verificacion.error
                ? `No se pudo verificar: ${verificacion.error}`
                : verificacion.consistente
                  ? 'La reserva coincide con el evento de Google Calendar.'
                  : 'La fecha guardada no coincide con Google Calendar. Reprograma para sincronizar.'}
            </p>
          )}
        </div>
      ) : (
        <p className="text-secondary">Aún no hay entrevista agendada.</p>
      )}

      {puedeGestionar && agendable && (
        <Form noValidate onSubmit={guardar} aria-label={reserva ? 'Reprogramar entrevista' : 'Agendar entrevista'}>
          <Row className="g-2 align-items-start">
            <Col sm={5}>
              <Form.Group controlId="reserva-fecha">
                <Form.Label className="small">Fecha</Form.Label>
                <Form.Control type="date" value={datos.fecha} onChange={cambiar('fecha')} isInvalid={!!errores.fecha} />
                <Form.Control.Feedback type="invalid">{errores.fecha}</Form.Control.Feedback>
              </Form.Group>
            </Col>
            <Col sm={4}>
              <Form.Group controlId="reserva-hora">
                <Form.Label className="small">Hora</Form.Label>
                <Form.Control type="time" value={datos.hora} onChange={cambiar('hora')} isInvalid={!!errores.hora} />
                <Form.Control.Feedback type="invalid">{errores.hora}</Form.Control.Feedback>
              </Form.Group>
            </Col>
            <Col sm={3}>
              <Form.Group controlId="reserva-duracion">
                <Form.Label className="small">Duración</Form.Label>
                <Form.Select value={datos.duracionMin} onChange={cambiar('duracionMin')} isInvalid={!!errores.duracionMin}>
                  {['30', '45', '60', '90'].map((m) => <option key={m} value={m}>{m} min</option>)}
                </Form.Select>
                <Form.Control.Feedback type="invalid">{errores.duracionMin}</Form.Control.Feedback>
              </Form.Group>
            </Col>
          </Row>
          <p className="small text-secondary mt-2 mb-2">
            Participantes: {solicitud.candidato?.nombre ?? 'Candidato'} (candidato) y {solicitud.responsable} (evaluador). Ambos reciben la invitación con el enlace de Meet.
          </p>
          <Button type="submit" disabled={guardando}>
            {guardando ? <><Spinner size="sm" className="me-2" />Conectando con Google...</> : reserva ? 'Reprogramar entrevista' : 'Agendar con Google Meet'}
          </Button>
        </Form>
      )}
    </section>
  )
}
