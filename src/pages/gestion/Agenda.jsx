import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Badge, Button, Col, Form, Row } from 'react-bootstrap'
import { api } from '../../lib/api.js'
import { useAuth } from '../../context/AuthContext.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import { formatearFecha, formatearHora, hoyISO } from '../../utils/estados.js'

// Agenda de entrevistas guardada en AquaData (sincronizada con Google Calendar y Meet).
export default function Agenda() {
  const { usuario } = useAuth()
  const [reservas, setReservas] = useState(null)
  const [error, setError] = useState('')
  const [soloProximas, setSoloProximas] = useState(true)

  useEffect(() => {
    api.get(`/reservas${soloProximas ? `?desde=${hoyISO()}` : ''}`).then(setReservas).catch((err) => setError(err.message))
  }, [soloProximas])

  const porDia = useMemo(() => {
    const mapa = new Map()
    ;(reservas ?? []).forEach((r) => mapa.set(r.fecha, [...(mapa.get(r.fecha) ?? []), r]))
    return [...mapa]
  }, [reservas])

  if (error) return <Alert variant="danger">{error}</Alert>

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">Agenda de entrevistas</h1>
          <p className="text-secondary mb-0">{usuario.rol === 'evaluador' ? 'Tus entrevistas' : 'Entrevistas de todos los evaluadores'} · Google Calendar + Meet</p>
        </div>
        <Form.Check id="agenda-proximas" type="switch" label="Solo próximas" checked={soloProximas} onChange={(e) => setSoloProximas(e.target.checked)} />
      </div>
      {reservas === null && <p className="text-secondary">Cargando agenda...</p>}
      {reservas?.length === 0 && <EmptyState titulo="No hay entrevistas agendadas">Agenda una desde el detalle de una solicitud.</EmptyState>}
      {porDia.map(([fecha, lista]) => (
        <section key={fecha} className="mb-4">
          <h2 className="h6 text-secondary text-uppercase">{formatearFecha(fecha)}</h2>
          <Row className="g-3">
            {lista.map((r) => (
              <Col md={6} xl={4} key={r.id}>
                <div className="bloque h-100">
                  <div className="d-flex justify-content-between">
                    <strong>{formatearHora(r.hora)} hrs · {r.duracionMin} min</strong>
                    <Badge bg={r.estado === 'Reprogramada' ? 'warning' : r.estado === 'Realizada' ? 'success' : 'primary'}>{r.estado}</Badge>
                  </div>
                  <div className="mt-1">{r.candidato}</div>
                  <div className="small text-secondary">{r.cargo} · {r.evaluador}</div>
                  <div className="d-flex flex-wrap gap-2 mt-2">
                    {r.meetUrl && <Button size="sm" href={r.meetUrl} target="_blank" rel="noopener">Meet</Button>}
                    <Button size="sm" variant="outline-secondary" as={Link} to={`/solicitudes/${r.solicitudId}`}>Ver solicitud</Button>
                    {!r.sincronizada && <Badge bg="light" text="dark" className="align-self-center">Sin evento en Google</Badge>}
                  </div>
                </div>
              </Col>
            ))}
          </Row>
        </section>
      ))}
    </>
  )
}
