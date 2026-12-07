import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, Col, Container, Row, Spinner } from 'react-bootstrap'
import { api } from '../../lib/api.js'
import EmptyState from '../../components/EmptyState.jsx'
import { formatearFecha, rangoSueldo } from '../../utils/estados.js'

export default function OfertaPublica() {
  const { id } = useParams()
  const [oferta, setOferta] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get(`/public/ofertas/${id}`).then(setOferta).catch((err) => setError(err.message))
  }, [id])

  if (error) {
    return (
      <Container className="py-5">
        <EmptyState titulo="Oferta no disponible">{error} <Link to="/empleos">Ver ofertas vigentes</Link>.</EmptyState>
      </Container>
    )
  }
  if (!oferta) return <div className="text-center py-5"><Spinner animation="border" role="status" /></div>

  const seccion = (titulo, texto) => (
    <section className="mb-4">
      <h2 className="h5">{titulo}</h2>
      <p className="detalle-lista mb-0">{texto}</p>
    </section>
  )

  return (
    <Container className="py-4">
      <Link to="/empleos">← Volver a las ofertas</Link>
      <Row className="g-4 mt-1">
        <Col lg={8}>
          <span className="chip">{oferta.familiaCargo}</span>
          <span className="chip">{oferta.modalidad}</span>
          <h1 className="h2 mt-2">{oferta.cargo}</h1>
          <p className="text-secondary">{oferta.ubicacion} · Publicada el {formatearFecha(oferta.fechaPublicacion)}</p>
          {seccion('Descripción', oferta.descripcion)}
          {seccion('Funciones principales', oferta.funciones)}
          {seccion('Requisitos', oferta.requisitos)}
          {seccion('Beneficios', oferta.beneficios)}
        </Col>
        <Col lg={4}>
          <aside className="bloque position-sticky" style={{ top: '1rem' }}>
            <dl className="mb-3">
              <dt className="small text-secondary">Renta</dt><dd className="fw-semibold">{rangoSueldo(oferta.sueldoMin, oferta.sueldoMax)}</dd>
              <dt className="small text-secondary">Vacantes</dt><dd>{oferta.vacantes ?? oferta.cupos}</dd>
              <dt className="small text-secondary">Publicada</dt><dd>{formatearFecha(oferta.fechaPublicacion)}</dd>
              <dt className="small text-secondary">Postulaciones hasta</dt><dd>{oferta.fechaCierre ? formatearFecha(oferta.fechaCierre) : 'Hasta completar las vacantes'}</dd>
              <dt className="small text-secondary">Modalidad</dt><dd>{oferta.modalidad}</dd>
              <dt className="small text-secondary">Ubicación</dt><dd className="mb-0">{oferta.ubicacion}</dd>
            </dl>
            <Button as={Link} to={`/empleos/${oferta.id}/postular`} size="lg" className="w-100">Postular</Button>
          </aside>
        </Col>
      </Row>
    </Container>
  )
}
