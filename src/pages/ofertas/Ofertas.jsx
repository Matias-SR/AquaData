import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, ButtonGroup, Col, Form, Modal, Row, Table } from 'react-bootstrap'
import { useData } from '../../context/DataContext.jsx'
import AlertaTemporal from '../../components/AlertaTemporal.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import { useMensajeNavegacion } from '../../hooks/useMensajeNavegacion.js'
import { formatearFecha, rangoSueldo } from '../../utils/estados.js'

// Panel de administración de ofertas: crear, editar, publicar, despublicar y eliminar.
export default function Ofertas() {
  const { ofertas, cambiarPublicacion, eliminarOferta } = useData()
  const mensajeInicial = useMensajeNavegacion()
  const [filtro, setFiltro] = useState('')
  const [mensaje, setMensaje] = useState(mensajeInicial ? { variant: 'success', texto: mensajeInicial } : null)
  const [aEliminar, setAEliminar] = useState(null)

  const filtradas = useMemo(() => ofertas.filter((o) =>
    !filtro || (filtro === 'publicadas' ? o.publicada : !o.publicada)), [ofertas, filtro])

  const alternar = async (oferta) => {
    try {
      await cambiarPublicacion(oferta.id, !oferta.publicada)
      setMensaje({ variant: 'success', texto: oferta.publicada ? `"${oferta.cargo}" ya no se muestra en el portal.` : `"${oferta.cargo}" quedó publicada en el portal.` })
    } catch (err) {
      setMensaje({ variant: 'danger', texto: err.message })
    }
  }

  const confirmarEliminar = async () => {
    const oferta = aEliminar
    setAEliminar(null)
    try {
      await eliminarOferta(oferta.id)
      setMensaje({ variant: 'success', texto: `Se eliminó la oferta "${oferta.cargo}".` })
    } catch (err) {
      setMensaje({ variant: 'danger', texto: err.message })
    }
  }

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">Ofertas laborales</h1>
          <p className="text-secondary mb-0">{ofertas.filter((o) => o.publicada).length} publicadas · {ofertas.filter((o) => !o.publicada).length} en borrador</p>
        </div>
        <div className="d-flex gap-2">
          <Button as={Link} to="/empleos" target="_blank" variant="outline-secondary">Ver portal público</Button>
          <Button as={Link} to="/ofertas/nueva">Nueva oferta</Button>
        </div>
      </div>

      {mensaje && <AlertaTemporal variant={mensaje.variant} duracion={6000} onClose={() => setMensaje(null)}>{mensaje.texto}</AlertaTemporal>}

      <Row className="mb-3">
        <Col sm={5} md={3}>
          <Form.Select aria-label="Filtrar ofertas" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">Todas</option>
            <option value="publicadas">Publicadas</option>
            <option value="borradores">Borradores</option>
          </Form.Select>
        </Col>
      </Row>

      {filtradas.length === 0 ? (
        <EmptyState titulo="No hay ofertas para mostrar">Crea una con el botón Nueva oferta.</EmptyState>
      ) : (
        <div className="table-responsive bloque p-0">
          <Table hover className="align-middle mb-0">
            <thead>
              <tr><th>Cargo</th><th>Categoría</th><th>Ubicación</th><th>Modalidad</th><th>Renta</th><th>Cupos</th><th>Publicación</th><th>Postulaciones</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              {filtradas.map((o) => (
                <tr key={o.id}>
                  <td className="fw-semibold">{o.cargo}</td>
                  <td>{o.familiaCargo}</td>
                  <td>{o.ubicacion}</td>
                  <td>{o.modalidad}</td>
                  <td className="text-nowrap">{rangoSueldo(o.sueldoMin, o.sueldoMax)}</td>
                  <td>{o.cupos}</td>
                  <td>
                    {o.publicada ? <Badge bg="success">Publicada</Badge> : <Badge bg="secondary">Borrador</Badge>}
                    {o.fechaPublicacion && <div className="small text-secondary">{formatearFecha(o.fechaPublicacion)}</div>}
                  </td>
                  <td>{o.totalPostulaciones}</td>
                  <td>
                    <ButtonGroup size="sm">
                      <Button as={Link} to={`/ofertas/${o.id}/editar`} variant="outline-primary">Editar</Button>
                      <Button variant={o.publicada ? 'outline-warning' : 'outline-success'} onClick={() => alternar(o)}>
                        {o.publicada ? 'Despublicar' : 'Publicar'}
                      </Button>
                      {o.totalPostulaciones === 0 && <Button variant="outline-danger" onClick={() => setAEliminar(o)}>Eliminar</Button>}
                    </ButtonGroup>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}

      <Modal show={!!aEliminar} onHide={() => setAEliminar(null)} centered>
        <Modal.Header closeButton><Modal.Title>Eliminar oferta</Modal.Title></Modal.Header>
        <Modal.Body>¿Eliminar definitivamente "{aEliminar?.cargo}"? Esta acción no se puede deshacer.</Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setAEliminar(null)}>Cancelar</Button>
          <Button variant="danger" onClick={confirmarEliminar}>Eliminar</Button>
        </Modal.Footer>
      </Modal>
    </>
  )
}
