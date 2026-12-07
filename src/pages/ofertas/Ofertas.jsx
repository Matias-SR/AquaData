import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, ButtonGroup, Col, Form, Modal, Row, Table } from 'react-bootstrap'
import { useData } from '../../context/DataContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import AlertaTemporal from '../../components/AlertaTemporal.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import { useMensajeNavegacion } from '../../hooks/useMensajeNavegacion.js'
import { formatearFecha, rangoSueldo } from '../../utils/estados.js'

const COLOR_ESTADO = { Publicada: 'success', Borrador: 'secondary', Despublicada: 'warning', Cerrada: 'dark' }
const MOTIVOS = ['Falta de cupos', 'Vacantes cubiertas', 'Decisión administrativa']

// Ofertas: el Analista crea, edita, publica, despublica, cierra y elimina. Jefatura solo consulta.
export default function Ofertas() {
  const { ofertas, cambiarPublicacion, cerrarOferta, eliminarOferta } = useData()
  const { can } = useAuth()
  const gestiona = can('ofertas:gestionar')
  const [aCerrar, setACerrar] = useState(null)
  const [motivo, setMotivo] = useState(MOTIVOS[0])
  const mensajeInicial = useMensajeNavegacion()
  const [filtro, setFiltro] = useState('')
  const [mensaje, setMensaje] = useState(mensajeInicial ? { variant: 'success', texto: mensajeInicial } : null)
  const [aEliminar, setAEliminar] = useState(null)

  const filtradas = useMemo(() => ofertas.filter((o) => !filtro || o.estado === filtro), [ofertas, filtro])
  const contar = (estado) => ofertas.filter((o) => o.estado === estado).length

  const confirmarCierre = async () => {
    const oferta = aCerrar
    setACerrar(null)
    try {
      const cerrada = await cerrarOferta(oferta.id, motivo)
      setMensaje({ variant: 'success', texto: `"${oferta.cargo}" quedó cerrada (${motivo}). Se avisó con respeto a ${cerrada.postulantesNotificados} postulante(s) que seguían en revisión.` })
    } catch (err) {
      setMensaje({ variant: 'danger', texto: err.message })
    }
  }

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
          <p className="text-secondary mb-0">{contar('Publicada')} publicadas · {contar('Borrador')} en borrador · {contar('Despublicada')} despublicadas · {contar('Cerrada')} cerradas</p>
        </div>
        <div className="d-flex gap-2">
          <Button as={Link} to="/empleos" target="_blank" variant="outline-secondary">Ver portal público</Button>
          {gestiona && <Button as={Link} to="/ofertas/nueva">Nueva oferta</Button>}
        </div>
      </div>

      {mensaje && <AlertaTemporal variant={mensaje.variant} duracion={6000} onClose={() => setMensaje(null)}>{mensaje.texto}</AlertaTemporal>}

      <Row className="mb-3">
        <Col sm={5} md={3}>
          <Form.Select aria-label="Filtrar ofertas" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">Todas</option>
            {[['Publicada', 'Publicadas'], ['Borrador', 'Borradores'], ['Despublicada', 'Despublicadas'], ['Cerrada', 'Cerradas']].map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </Form.Select>
        </Col>
      </Row>

      {filtradas.length === 0 ? (
        <EmptyState titulo="No hay ofertas para mostrar">{gestiona ? 'Crea una con el botón Nueva oferta.' : 'Prueba con otro filtro.'}</EmptyState>
      ) : (
        <div className="table-responsive bloque p-0">
          <Table hover className="align-middle mb-0">
            <thead>
              <tr><th>Cargo</th><th>Ubicación</th><th>Renta</th><th>Vacantes</th><th>Estado y fechas</th><th>Postul.</th>{gestiona && <th>Acciones</th>}</tr>
            </thead>
            <tbody>
              {filtradas.map((o) => (
                <tr key={o.id}>
                  <td><div className="fw-semibold">{o.cargo}</div><div className="small text-secondary">{o.familiaCargo}</div></td>
                  <td>{o.ubicacion}<div className="small text-secondary">{o.modalidad}</div></td>
                  <td className="text-nowrap">{rangoSueldo(o.sueldoMin, o.sueldoMax)}</td>
                  <td>{o.cupos}</td>
                  <td>
                    <Badge bg={COLOR_ESTADO[o.estado] ?? 'secondary'}>{o.estado}</Badge>
                    {o.fechaPublicacion && <div className="small text-secondary text-nowrap">Desde {formatearFecha(o.fechaPublicacion)}</div>}
                    {o.fechaCierre && <div className="small text-secondary text-nowrap">Hasta {formatearFecha(o.fechaCierre)}</div>}
                    {o.motivoCierre && <div className="small text-secondary">{o.motivoCierre}</div>}
                  </td>
                  <td>{o.totalPostulaciones}</td>
                  {gestiona && (
                    <td>
                      {o.estado === 'Cerrada' ? <span className="small text-secondary">Proceso cerrado</span> : (
                        <ButtonGroup size="sm" vertical>
                          <Button as={Link} to={`/ofertas/${o.id}/editar`} variant="outline-primary">Editar</Button>
                          <Button variant={o.publicada ? 'outline-warning' : 'outline-success'} onClick={() => alternar(o)}>
                            {o.publicada ? 'Despublicar' : 'Publicar'}
                          </Button>
                          <Button variant="outline-dark" onClick={() => { setMotivo(MOTIVOS[0]); setACerrar(o) }}>Cerrar</Button>
                          {o.totalPostulaciones === 0 && <Button variant="outline-danger" onClick={() => setAEliminar(o)}>Eliminar</Button>}
                        </ButtonGroup>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}

      <Modal show={!!aCerrar} onHide={() => setACerrar(null)} centered>
        <Modal.Header closeButton><Modal.Title>Cerrar oferta</Modal.Title></Modal.Header>
        <Modal.Body>
          <p>Vas a cerrar definitivamente "{aCerrar?.cargo}". Saldrá del portal y no podrá publicarse de nuevo.</p>
          <Form.Group controlId="motivo-cierre">
            <Form.Label>Motivo del cierre</Form.Label>
            <Form.Select value={motivo} onChange={(e) => setMotivo(e.target.value)}>
              {MOTIVOS.map((m) => <option key={m}>{m}</option>)}
            </Form.Select>
          </Form.Group>
          <p className="small text-secondary mt-3 mb-0">Las postulaciones que seguían en revisión pasarán a "No continúa" y cada persona recibirá un correo respetuoso informando el cierre.</p>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setACerrar(null)}>Cancelar</Button>
          <Button variant="dark" onClick={confirmarCierre}>Cerrar oferta</Button>
        </Modal.Footer>
      </Modal>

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
