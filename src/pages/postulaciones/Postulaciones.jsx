import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Col, Form, Row, Table } from 'react-bootstrap'
import { useData } from '../../context/DataContext.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import { ESTADOS_POSTULACION, formatearFecha } from '../../utils/estados.js'

// Postulaciones recibidas desde el portal público.
export default function Postulaciones() {
  const { postulaciones, ofertas } = useData()
  const [oferta, setOferta] = useState('')
  const [estado, setEstado] = useState('')
  const [texto, setTexto] = useState('')

  const filtradas = useMemo(() => {
    const t = texto.trim().toLowerCase()
    return postulaciones.filter((p) =>
      (!oferta || p.oferta.id === oferta) &&
      (!estado || p.estado === estado) &&
      (!t || p.postulante.nombre.toLowerCase().includes(t) || p.postulante.rut.toLowerCase().includes(t)))
  }, [postulaciones, oferta, estado, texto])

  return (
    <>
      <div className="mb-4">
        <h1 className="h3 mb-1">Postulaciones del portal</h1>
        <p className="text-secondary mb-0">{filtradas.length} de {postulaciones.length} postulaciones</p>
      </div>
      <Row className="g-2 mb-3">
        <Col md={4}><Form.Control type="search" placeholder="Buscar por nombre o RUT" aria-label="Buscar postulación" value={texto} onChange={(e) => setTexto(e.target.value)} /></Col>
        <Col sm={6} md={4}>
          <Form.Select aria-label="Filtrar por oferta" value={oferta} onChange={(e) => setOferta(e.target.value)}>
            <option value="">Todas las ofertas</option>
            {ofertas.map((o) => <option key={o.id} value={o.id}>{o.cargo} · {o.ubicacion}</option>)}
          </Form.Select>
        </Col>
        <Col sm={6} md={4}>
          <Form.Select aria-label="Filtrar por estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            {ESTADOS_POSTULACION.map((e) => <option key={e}>{e}</option>)}
          </Form.Select>
        </Col>
      </Row>
      {filtradas.length === 0 ? (
        <EmptyState titulo="No hay postulaciones con esos criterios">Las postulaciones llegan desde el portal público /empleos.</EmptyState>
      ) : (
        <div className="table-responsive bloque p-0">
          <Table hover className="align-middle mb-0">
            <thead><tr><th>Postulante</th><th>RUT</th><th>Oferta</th><th>Fecha</th><th>Estado</th><th>IA</th></tr></thead>
            <tbody>
              {filtradas.map((p) => (
                <tr key={p.id}>
                  <td><Link to={`/postulaciones/${p.id}`} className="fw-semibold">{p.postulante.nombre}</Link></td>
                  <td>{p.postulante.rut}</td>
                  <td>{p.oferta.cargo}</td>
                  <td>{formatearFecha(p.fecha?.slice(0, 10))}</td>
                  <td>{p.estado}</td>
                  <td>{p.tieneAnalisisIa ? 'Analizada' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </>
  )
}
