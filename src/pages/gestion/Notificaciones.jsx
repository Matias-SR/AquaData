import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Badge, Col, Form, Row, Table } from 'react-bootstrap'
import { api } from '../../lib/api.js'
import EmptyState from '../../components/EmptyState.jsx'
import StatCard from '../../components/StatCard.jsx'
import { COLOR_NOTIFICACION, fechaHoraCorta } from '../../components/NotificacionesSolicitud.jsx'

// Registro de todos los correos que envía el backend con Resend: qué evento los generó, a quién y con qué resultado.
export default function Notificaciones() {
  const [datos, setDatos] = useState(null)
  const [filtro, setFiltro] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api.get(`/notificaciones${filtro ? `?estado=${encodeURIComponent(filtro)}` : ''}`).then(setDatos).catch((err) => setError(err.message))
  }, [filtro])

  if (error) return <Alert variant="danger">{error}</Alert>
  if (!datos) return <p className="text-secondary">Cargando registro de correos...</p>
  const { configuracion, notificaciones } = datos
  const contar = (estado) => notificaciones.filter((n) => n.estado === estado).length

  return (
    <>
      <div className="mb-4">
        <h1 className="h3 mb-1">Correos y notificaciones</h1>
        <p className="text-secondary mb-0">Avisos enviados por el backend con Resend. Nunca se adjuntan CV ni informes.</p>
      </div>
      {!configuracion.resend && <Alert variant="warning">Resend no está configurado en el servidor: los avisos quedan registrados como "Omitido".</Alert>}
      {configuracion.modoPrueba && (
        <Alert variant="info" className="small">Modo prueba: todos los correos llegan al destinatario de prueba autorizado y el mensaje indica a quién iba dirigido.</Alert>
      )}
      <Row className="g-3 mb-3">
        <Col xs={4}><StatCard titulo="Enviados" valor={contar('Enviado')} /></Col>
        <Col xs={4}><StatCard titulo="Con error" valor={contar('Error')} /></Col>
        <Col xs={4}><StatCard titulo="Omitidos" valor={contar('Omitido')} /></Col>
      </Row>
      <Row className="mb-3">
        <Col sm={5} md={3}>
          <Form.Select aria-label="Filtrar por resultado" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">Todos los resultados</option>
            <option>Enviado</option>
            <option>Error</option>
            <option>Omitido</option>
          </Form.Select>
        </Col>
      </Row>
      {notificaciones.length === 0 ? (
        <EmptyState titulo="Sin correos registrados">Los avisos aparecen aquí cuando ocurre un evento del proceso.</EmptyState>
      ) : (
        <div className="table-responsive bloque p-0">
          <Table hover className="align-middle mb-0">
            <thead><tr><th>Fecha</th><th>Evento</th><th>Asunto</th><th>Destinatario</th><th>Resultado</th></tr></thead>
            <tbody>
              {notificaciones.map((n) => (
                <tr key={n.id}>
                  <td className="text-nowrap">{fechaHoraCorta(n.fecha)}</td>
                  <td>{n.solicitudId ? <Link to={`/solicitudes/${n.solicitudId}`}>{n.evento}</Link> : n.evento}</td>
                  <td className="small">{n.asunto}</td>
                  <td className="small">{n.destinatario}{n.enviadoA && n.enviadoA !== n.destinatario && <div className="text-secondary">(prueba → {n.enviadoA})</div>}</td>
                  <td>
                    <Badge bg={COLOR_NOTIFICACION[n.estado]}>{n.estado}</Badge>
                    {n.error && <div className="small text-danger">{n.error}</div>}
                    {n.proveedorId && <div className="small text-secondary">ID {n.proveedorId.slice(0, 8)}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </>
  )
}
