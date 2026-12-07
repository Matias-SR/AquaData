import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Form } from 'react-bootstrap'
import { api } from '../lib/api.js'
import { validarObservacion } from '../utils/validaciones.js'

const COLOR = { Observación: 'info', Agenda: 'primary', 'Cambio de estado': 'secondary', Notificación: 'warning', Documento: 'success' }
const fechaHora = (iso) => new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

// Bitácora de la solicitud: quién hizo qué y cuándo. Jefatura la consulta; analista y evaluador asignado escriben.
export default function BitacoraPanel({ solicitudId, puedeEscribir, version = 0 }) {
  const [entradas, setEntradas] = useState(null)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      setEntradas(await api.get(`/solicitudes/${solicitudId}/bitacora`))
    } catch (err) {
      setError(err.message)
      setEntradas([])
    }
  }, [solicitudId])

  useEffect(() => { cargar() }, [cargar, version])

  const agregar = async (ev) => {
    ev.preventDefault()
    const problema = validarObservacion(texto)
    setError(problema ?? '')
    if (problema) return
    setGuardando(true)
    try {
      const nueva = await api.post(`/solicitudes/${solicitudId}/bitacora`, { texto: texto.trim() })
      setEntradas((actuales) => [nueva, ...(actuales ?? [])])
      setTexto('')
    } catch (err) {
      setError(err.detalles?.texto ?? err.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section className="bloque h-100" data-tour="bitacora">
      <h2 className="h6 mb-3">Bitácora y observaciones</h2>
      {puedeEscribir && (
        <Form noValidate onSubmit={agregar} className="mb-3">
          <Form.Group controlId="bitacora-texto">
            <Form.Label className="visually-hidden">Nueva observación</Form.Label>
            <Form.Control as="textarea" rows={2} placeholder="Escribe una observación del proceso..." value={texto}
              onChange={(e) => { setTexto(e.target.value); setError('') }} isInvalid={!!error} maxLength={1000} />
            <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
          </Form.Group>
          <Button type="submit" size="sm" className="mt-2" disabled={guardando}>Agregar a la bitácora</Button>
        </Form>
      )}
      {!puedeEscribir && error && <p className="text-danger small">{error}</p>}
      {entradas === null ? (
        <p className="text-secondary small mb-0">Cargando bitácora...</p>
      ) : entradas.length === 0 ? (
        <p className="text-secondary small mb-0">Sin registros todavía.</p>
      ) : (
        <ol className="bitacora">
          {entradas.map((b) => (
            <li key={b.id}>
              <div className="d-flex flex-wrap gap-2 align-items-center small text-secondary">
                <Badge bg={COLOR[b.tipo] ?? 'secondary'}>{b.tipo}</Badge>
                <span>{fechaHora(b.fecha)}</span>
                <span>· {b.autor}</span>
              </div>
              <p className="mb-0">{b.texto}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
