import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Button, Col, Form, Modal, Row, Spinner } from 'react-bootstrap'
import { useData } from '../../context/DataContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import AlertaTemporal from '../../components/AlertaTemporal.jsx'
import EstadoBadge from '../../components/EstadoBadge.jsx'
import { ESTADOS_GENERALES, estadoGeneral, formatearFecha, formatearHora } from '../../utils/estados.js'
import { sumarDias, validarEntrevista } from '../../utils/validaciones.js'

const CLASE_COLUMNA = { Pendiente: 'estado-pendiente', 'En proceso': 'estado-en-proceso', Finalizada: 'estado-finalizada' }

// Tablero Kanban Pendiente → En proceso → Finalizada. Cada movimiento ejecuta la acción real del flujo
// (agendar con Meet, registrar la entrevista, enviar o reabrir el informe), queda guardado en la base
// y en el historial con fecha y responsable. Jefatura lo ve en modo consulta.
export default function Kanban() {
  const { solicitudes, evaluadores, actualizarSolicitud } = useData()
  const { usuario, can } = useAuth()
  const navigate = useNavigate()
  const [filtros, setFiltros] = useState({ evaluador: '', texto: '', atrasadas: false })
  const [arrastrada, setArrastrada] = useState(null)
  const [sobre, setSobre] = useState(null)
  const [agendar, setAgendar] = useState(null)
  const [entrevista, setEntrevista] = useState({ fecha: '', hora: '10:00', duracionMin: '45' })
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState(null)

  const soloLectura = !can('agenda:gestionar')
  const esAnalista = can('solicitudes:editar')
  const esResponsable = (s) => can('informe:redactar') && s.responsableId === usuario.id

  const visibles = useMemo(() => solicitudes.filter((s) =>
    (!filtros.evaluador || s.responsableId === filtros.evaluador) &&
    (!filtros.atrasadas || s.atrasada) &&
    (!filtros.texto || `${s.candidato?.nombre ?? ''} ${s.cargo}`.toLowerCase().includes(filtros.texto.toLowerCase()))), [solicitudes, filtros])

  const columnas = ESTADOS_GENERALES.map((g) => ({ titulo: g, tarjetas: visibles.filter((s) => estadoGeneral(s.estado) === g) }))

  const avisar = (variant, texto) => setMensaje({ variant, texto })

  const ejecutar = async (accion, texto) => {
    try {
      await accion()
      avisar('success', texto)
    } catch (err) {
      avisar('danger', err.message)
    }
  }

  // Traduce el movimiento de columna a la acción del flujo que corresponde.
  const mover = (s, destino) => {
    const origen = estadoGeneral(s.estado)
    if (origen === destino) return
    const puedeAgendar = esAnalista || esResponsable(s)
    if (origen === 'Pendiente' && destino === 'En proceso') {
      if (!puedeAgendar) return avisar('warning', 'Solo el analista o el evaluador asignado pueden agendar esta entrevista.')
      setEntrevista({ fecha: sumarDias(new Date().toLocaleDateString('en-CA'), 1), hora: '10:00', duracionMin: '45' })
      setErrores({})
      return setAgendar(s)
    }
    if (origen === 'En proceso' && destino === 'Finalizada') {
      if (!esResponsable(s)) return avisar('warning', 'Solo el evaluador asignado finaliza la solicitud al enviar su informe.')
      if (s.estado === 'Entrevista agendada') return avisar('warning', 'Primero registra la entrevista como realizada.')
      return navigate(`/solicitudes/${s.id}`, { state: { mensaje: 'Completa y envía el informe para finalizar la solicitud.' } })
    }
    if (origen === 'Finalizada' && destino === 'En proceso') {
      if (!esResponsable(s)) return avisar('warning', 'Solo el evaluador asignado puede reabrir su informe.')
      if (s.informeRecibido) return avisar('warning', 'El analista ya recibió el informe: no se puede reabrir.')
      return ejecutar(() => actualizarSolicitud(s.id, { estado: 'Entrevista realizada', informeRecibido: false }), `Informe de ${s.candidato?.nombre} reabierto para corrección.`)
    }
    return avisar('warning', `No se puede mover de ${origen} a ${destino}: el proceso avanza en orden.`)
  }

  const confirmarAgenda = async (ev) => {
    ev.preventDefault()
    const e = validarEntrevista(entrevista)
    setErrores(e)
    if (Object.keys(e).length) return
    setGuardando(true)
    try {
      await actualizarSolicitud(agendar.id, { entrevista })
      avisar('success', `Entrevista de ${agendar.candidato?.nombre} agendada con Google Meet. Pasó a En proceso.`)
      setAgendar(null)
    } catch (err) {
      setErrores(err.detalles ?? {})
      avisar('danger', `No fue posible agendar: ${err.message}`)
    } finally {
      setGuardando(false)
    }
  }

  const soltar = (destino) => (ev) => {
    ev.preventDefault()
    setSobre(null)
    const s = solicitudes.find((x) => x.id === (arrastrada ?? ev.dataTransfer?.getData('text/plain')))
    setArrastrada(null)
    if (s) mover(s, destino)
  }

  const siguiente = { Pendiente: 'En proceso', 'En proceso': 'Finalizada' }

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">Tablero Kanban</h1>
          <p className="text-secondary mb-0">
            {soloLectura ? 'Modo consulta: Jefatura sigue el avance sin modificar evaluaciones.' : 'Arrastra una tarjeta a la siguiente columna o usa sus botones.'}
          </p>
        </div>
      </div>

      {mensaje && <AlertaTemporal variant={mensaje.variant} duracion={7000} onClose={() => setMensaje(null)}>{mensaje.texto}</AlertaTemporal>}

      <Row className="g-2 mb-3" data-tour="kanban-filtros">
        {usuario.rol !== 'evaluador' && (
          <Col sm={6} md={4}>
            <Form.Select aria-label="Filtrar por evaluador" value={filtros.evaluador} onChange={(e) => setFiltros((f) => ({ ...f, evaluador: e.target.value }))}>
              <option value="">Todos los evaluadores</option>
              {evaluadores.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </Form.Select>
          </Col>
        )}
        <Col sm={6} md={4}>
          <Form.Control aria-label="Buscar candidato o cargo" placeholder="Buscar candidato o cargo" value={filtros.texto}
            onChange={(e) => setFiltros((f) => ({ ...f, texto: e.target.value }))} />
        </Col>
        <Col sm={6} md={4} className="d-flex align-items-center">
          <Form.Check id="kanban-atrasadas" type="switch" label="Solo atrasadas" checked={filtros.atrasadas}
            onChange={(e) => setFiltros((f) => ({ ...f, atrasadas: e.target.checked }))} />
        </Col>
      </Row>

      <div className="kanban" data-tour="kanban">
        {columnas.map((col) => (
          <section key={col.titulo} aria-label={`Columna ${col.titulo}`}
            className={`kanban-columna ${sobre === col.titulo ? 'sobre' : ''}`}
            onDragOver={soloLectura ? undefined : (ev) => { ev.preventDefault(); setSobre(col.titulo) }}
            onDragLeave={() => setSobre(null)}
            onDrop={soloLectura ? undefined : soltar(col.titulo)}>
            <h2 className={`columna-titulo ${CLASE_COLUMNA[col.titulo]}`}>
              {col.titulo} <span className="columna-cuenta">{col.tarjetas.length}</span>
            </h2>
            {col.tarjetas.length === 0 && <p className="small text-secondary px-2">Sin solicitudes.</p>}
            {col.tarjetas.map((s) => {
              const destino = siguiente[col.titulo]
              const habilitada = !soloLectura && (esAnalista || esResponsable(s))
              // El botón aparece solo cuando el movimiento está permitido para este usuario.
              const puedeAvanzar = destino === 'En proceso' || (destino === 'Finalizada' && esResponsable(s) && s.estado === 'Entrevista realizada')
              return (
                <article key={s.id} className={`kanban-tarjeta ${s.atrasada ? 'atrasada' : ''}`} draggable={habilitada}
                  onDragStart={(ev) => { setArrastrada(s.id); ev.dataTransfer?.setData('text/plain', s.id) }}
                  aria-label={`${s.candidato?.nombre ?? 'Candidato'}, ${s.cargo}`}>
                  <div className="d-flex justify-content-between gap-2">
                    <Link to={`/solicitudes/${s.id}`} className="fw-semibold">{s.candidato?.nombre ?? 'Candidato'}</Link>
                    {s.atrasada && <Badge bg="danger">Atrasada</Badge>}
                  </div>
                  <div className="small text-secondary">{s.cargo}</div>
                  <div className="my-1"><EstadoBadge estado={s.estado} /></div>
                  <div className="small">Responsable: {s.responsable}</div>
                  {s.reserva && s.estado === 'Entrevista agendada' && (
                    <div className="small">Entrevista: {formatearFecha(s.reserva.fecha)} {formatearHora(s.reserva.hora)}{s.reserva.meetUrl ? ' · Meet' : ''}</div>
                  )}
                  <div className={`small ${s.atrasada ? 'text-danger' : 'text-secondary'}`}>
                    Plazo: {formatearFecha(s.fechaLimite)}{s.diasRestantes !== null && !s.atrasada ? ` (${s.diasRestantes} d)` : ''}
                  </div>
                  {habilitada && (
                    <div className="d-flex flex-wrap gap-1 mt-2">
                      {destino && puedeAvanzar && <Button size="sm" variant="outline-primary" onClick={() => mover(s, destino)}>Mover a {destino} →</Button>}
                      {s.estado === 'Entrevista agendada' && esResponsable(s) && (
                        <Button size="sm" variant="outline-secondary" onClick={() => ejecutar(() => actualizarSolicitud(s.id, { estado: 'Entrevista realizada' }), `Entrevista de ${s.candidato?.nombre} registrada como realizada.`)}>
                          Marcar realizada
                        </Button>
                      )}
                      {col.titulo === 'Finalizada' && esResponsable(s) && !s.informeRecibido && (
                        <Button size="sm" variant="outline-secondary" onClick={() => mover(s, 'En proceso')}>← Reabrir</Button>
                      )}
                    </div>
                  )}
                </article>
              )
            })}
          </section>
        ))}
      </div>

      <Modal show={!!agendar} onHide={() => setAgendar(null)} centered>
        <Form noValidate onSubmit={confirmarAgenda}>
          <Modal.Header closeButton><Modal.Title className="h5">Agendar entrevista con Google Meet</Modal.Title></Modal.Header>
          <Modal.Body>
            <p className="small text-secondary">{agendar?.candidato?.nombre} · {agendar?.cargo} · Evaluador: {agendar?.responsable}</p>
            <Row className="g-2">
              <Col sm={5}>
                <Form.Group controlId="kanban-fecha">
                  <Form.Label>Fecha</Form.Label>
                  <Form.Control type="date" value={entrevista.fecha} isInvalid={!!errores.fecha} onChange={(e) => setEntrevista((d) => ({ ...d, fecha: e.target.value }))} />
                  <Form.Control.Feedback type="invalid">{errores.fecha}</Form.Control.Feedback>
                </Form.Group>
              </Col>
              <Col sm={4}>
                <Form.Group controlId="kanban-hora">
                  <Form.Label>Hora</Form.Label>
                  <Form.Control type="time" value={entrevista.hora} isInvalid={!!errores.hora} onChange={(e) => setEntrevista((d) => ({ ...d, hora: e.target.value }))} />
                  <Form.Control.Feedback type="invalid">{errores.hora}</Form.Control.Feedback>
                </Form.Group>
              </Col>
              <Col sm={3}>
                <Form.Group controlId="kanban-duracion">
                  <Form.Label>Minutos</Form.Label>
                  <Form.Select value={entrevista.duracionMin} onChange={(e) => setEntrevista((d) => ({ ...d, duracionMin: e.target.value }))}>
                    {['30', '45', '60', '90'].map((m) => <option key={m}>{m}</option>)}
                  </Form.Select>
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setAgendar(null)}>Cancelar</Button>
            <Button type="submit" disabled={guardando}>{guardando ? <><Spinner size="sm" className="me-1" />Agendando...</> : 'Agendar y mover'}</Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  )
}
