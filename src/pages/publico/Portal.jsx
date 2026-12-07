import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Col, Container, Form, Row, Spinner } from 'react-bootstrap'
import { api } from '../../lib/api.js'
import EmptyState from '../../components/EmptyState.jsx'
import { FAMILIAS_CARGO, MODALIDADES, formatearFecha, rangoSueldo } from '../../utils/estados.js'

// Portal público de oportunidades: búsqueda por texto y filtros por familia de cargo y modalidad.
export default function Portal() {
  const [ofertas, setOfertas] = useState([])
  const [texto, setTexto] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [familia, setFamilia] = useState('')
  const [modalidad, setModalidad] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const parametros = new URLSearchParams()
    if (busqueda) parametros.set('q', busqueda)
    if (familia) parametros.set('familia', familia)
    if (modalidad) parametros.set('modalidad', modalidad)
    let vigente = true
    setCargando(true)
    setError('')
    api.get(`/public/ofertas?${parametros}`)
      .then((datos) => { if (vigente) setOfertas(datos) })
      .catch((err) => { if (vigente) setError(err.message) })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
  }, [busqueda, familia, modalidad])

  const buscar = (ev) => {
    ev.preventDefault()
    setBusqueda(texto.trim())
  }

  const limpiar = () => { setTexto(''); setBusqueda(''); setFamilia(''); setModalidad('') }

  return (
    <>
      <section className="portal-hero">
        <Container>
          <h1 className="h2 mb-2">Oportunidades laborales</h1>
          <p className="mb-4">Postula a las ofertas vigentes de AquaChile en plantas, pisciculturas y oficina central.</p>
          <Form onSubmit={buscar} role="search">
            <Row className="g-2">
              <Col md={5}>
                <Form.Control type="search" placeholder="Cargo, palabra clave o ubicación" aria-label="Buscar ofertas" value={texto} onChange={(e) => setTexto(e.target.value)} />
              </Col>
              <Col sm={6} md={3}>
                <Form.Select aria-label="Filtrar por categoría" value={familia} onChange={(e) => setFamilia(e.target.value)}>
                  <option value="">Todas las categorías</option>
                  {FAMILIAS_CARGO.map((f) => <option key={f}>{f}</option>)}
                </Form.Select>
              </Col>
              <Col sm={6} md={2}>
                <Form.Select aria-label="Filtrar por modalidad" value={modalidad} onChange={(e) => setModalidad(e.target.value)}>
                  <option value="">Toda modalidad</option>
                  {MODALIDADES.map((m) => <option key={m}>{m}</option>)}
                </Form.Select>
              </Col>
              <Col md={2} className="d-grid">
                <Button type="submit" variant="light">Buscar</Button>
              </Col>
            </Row>
          </Form>
        </Container>
      </section>

      <Container className="py-4">
        {error && <Alert variant="danger">{error}</Alert>}
        {cargando ? (
          <div className="text-center py-5"><Spinner animation="border" role="status" /></div>
        ) : ofertas.length === 0 ? (
          <EmptyState titulo="No hay ofertas con esos criterios">
            <Button variant="link" className="p-0" onClick={limpiar}>Ver todas las ofertas</Button>
          </EmptyState>
        ) : (
          <>
            <p className="text-secondary">{ofertas.length} {ofertas.length === 1 ? 'oferta disponible' : 'ofertas disponibles'}</p>
            <Row className="g-3">
              {ofertas.map((o) => (
                <Col key={o.id} md={6} lg={4}>
                  <article className="tarjeta-oferta">
                    <div className="mb-2">
                      <span className="chip">{o.familiaCargo}</span>
                      <span className="chip">{o.modalidad}</span>
                    </div>
                    <h2 className="h5 mb-1">{o.cargo}</h2>
                    <p className="text-secondary small mb-2">{o.ubicacion} · Publicada el {formatearFecha(o.fechaPublicacion)}{o.fechaCierre ? ` · Postula hasta el ${formatearFecha(o.fechaCierre)}` : ''}</p>
                    <p className="mb-3 flex-grow-1">{o.descripcion}</p>
                    <p className="fw-semibold mb-3">{rangoSueldo(o.sueldoMin, o.sueldoMax)} <span className="fw-normal text-secondary small">· {o.cupos} {o.cupos === 1 ? 'vacante' : 'vacantes'}</span></p>
                    <Button as={Link} to={`/empleos/${o.id}`} variant="outline-primary">Ver detalle</Button>
                  </article>
                </Col>
              ))}
            </Row>
          </>
        )}
      </Container>
    </>
  )
}
