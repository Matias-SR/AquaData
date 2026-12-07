import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Badge, Button, Col, Form, Row, Table } from 'react-bootstrap'
import { api } from '../../lib/api.js'
import { useData } from '../../context/DataContext.jsx'
import StatCard from '../../components/StatCard.jsx'
import Barras from '../../components/Barras.jsx'
import BarrasApiladas from '../../components/BarrasApiladas.jsx'
import { formatearFecha, formatearHora } from '../../utils/estados.js'

const SIN_FILTROS = { evaluadorId: '', desde: '', hasta: '' }

// Panel de Jefatura (solo consulta): indicadores calculados en la base de datos con filtros
// por evaluador y período, carga de trabajo, plazos, casos atrasados y próximas entrevistas.
export default function JefaturaInicio() {
  const { evaluadores } = useData()
  const [filtros, setFiltros] = useState(SIN_FILTROS)
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const consulta = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v)).toString()
    api.get(`/dashboard${consulta ? `?${consulta}` : ''}`)
      .then((d) => { setDatos(d); setError('') })
      .catch((err) => setError(err.message))
  }, [filtros])

  const cambiar = (campo) => (ev) => setFiltros((f) => ({ ...f, [campo]: ev.target.value }))

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">Panel de gestión</h1>
          <p className="text-secondary mb-0">Vista de consulta con datos reales del proceso. Jefatura no modifica evaluaciones.</p>
        </div>
        <Button as={Link} to="/kanban" variant="outline-primary">Ver tablero Kanban</Button>
      </div>

      <section className="bloque mb-3" aria-label="Filtros del panel" data-tour="filtros">
        <Row className="g-2 align-items-end">
          <Col sm={6} lg={4}>
            <Form.Group controlId="filtro-evaluador">
              <Form.Label className="small">Evaluador / responsable</Form.Label>
              <Form.Select value={filtros.evaluadorId} onChange={cambiar('evaluadorId')}>
                <option value="">Todos</option>
                {evaluadores.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </Form.Select>
            </Form.Group>
          </Col>
          <Col xs={6} lg={3}>
            <Form.Group controlId="filtro-desde">
              <Form.Label className="small">Solicitudes desde</Form.Label>
              <Form.Control type="date" value={filtros.desde} onChange={cambiar('desde')} />
            </Form.Group>
          </Col>
          <Col xs={6} lg={3}>
            <Form.Group controlId="filtro-hasta">
              <Form.Label className="small">Hasta</Form.Label>
              <Form.Control type="date" value={filtros.hasta} onChange={cambiar('hasta')} />
            </Form.Group>
          </Col>
          <Col lg={2}>
            <Button variant="outline-secondary" className="w-100" onClick={() => setFiltros(SIN_FILTROS)}>Limpiar</Button>
          </Col>
        </Row>
      </section>

      {error && <Alert variant="danger">{error}</Alert>}
      {!datos && !error && <p className="text-secondary">Cargando indicadores...</p>}
      {datos && <Indicadores datos={datos} />}
    </>
  )
}

function Indicadores({ datos }) {
  const { resumen, solicitudes, porEvaluador, atrasadas, proximasEntrevistas, notificaciones, ofertas } = datos
  return (
    <>
      <Row className="g-3 mb-3" data-tour="indicadores">
        <Col xs={6} lg={2}><StatCard titulo="Postulaciones" valor={resumen.postulaciones} detalle={`${resumen.postulacionesUltimaSemana} esta semana`} /></Col>
        <Col xs={6} lg={2}><StatCard titulo="Pendientes" valor={resumen.pendientes} detalle="Evaluación recibida" /></Col>
        <Col xs={6} lg={2}><StatCard titulo="Entrevistas agendadas" valor={resumen.entrevistasAgendadas} detalle="Con Google Meet" /></Col>
        <Col xs={6} lg={2}><StatCard titulo="En curso" valor={resumen.enCurso} detalle="Agendadas o realizadas" /></Col>
        <Col xs={6} lg={2}><StatCard titulo="Finalizadas" valor={resumen.finalizadas} detalle="Informe enviado" /></Col>
        <Col xs={6} lg={2}>
          <div className={`stat h-100 ${resumen.atrasadas ? 'stat-alerta' : ''}`}>
            <div className="stat-valor">{resumen.atrasadas}</div>
            <div className="stat-titulo">Casos atrasados</div>
            <div className="stat-detalle">{resumen.vencenEn3Dias} vencen en 3 días</div>
          </div>
        </Col>
      </Row>

      <Row className="g-4">
        <Col lg={7}>
          <section className="bloque h-100">
            <h2 className="h6 mb-3">Carga de trabajo por evaluador</h2>
            <BarrasApiladas filas={porEvaluador.map((e) => ({ etiqueta: e.nombre, partes: [e.pendientes, e.enProceso, e.finalizadas] }))}
              leyenda={['Pendientes', 'En proceso', 'Finalizadas']} />
            <div className="table-responsive mt-3">
              <Table size="sm" className="mb-0 align-middle">
                <thead><tr><th>Evaluador</th><th>Carga actual</th><th>Atrasadas</th><th>Próx. entrevistas</th><th>Finalizadas</th></tr></thead>
                <tbody>
                  {porEvaluador.map((e) => (
                    <tr key={e.id ?? e.nombre}>
                      <td>{e.nombre}</td><td>{e.carga}</td>
                      <td>{e.atrasadas ? <Badge bg="danger">{e.atrasadas}</Badge> : 0}</td>
                      <td>{e.entrevistasProximas}</td><td>{e.finalizadas}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </section>
        </Col>
        <Col lg={5}>
          <section className="bloque h-100">
            <h2 className="h6 mb-3">Solicitudes por estado</h2>
            <Barras filas={Object.entries(solicitudes.porEstadoGeneral).map(([etiqueta, total]) => ({ etiqueta, total }))} />
            <h2 className="h6 mt-4 mb-3">Resultado de los informes</h2>
            <Barras filas={solicitudes.resultados.map((r) => ({ etiqueta: r.resultado, total: r.total }))} vacio="Aún no hay informes enviados." />
            <p className="small text-secondary mt-3 mb-0">
              Días promedio hasta el informe: <strong>{solicitudes.diasPromedioHastaInforme ?? '—'}</strong>
            </p>
          </section>
        </Col>

        <Col lg={7}>
          <section className="bloque h-100" data-tour="atrasados">
            <h2 className="h6 mb-3">Casos atrasados (plazo vencido)</h2>
            {atrasadas.length === 0 ? <p className="text-secondary mb-0">No hay casos atrasados.</p> : (
              <div className="table-responsive">
                <Table size="sm" className="mb-0 align-middle">
                  <thead><tr><th>Candidato</th><th>Cargo</th><th>Responsable</th><th>Estado</th><th>Atraso</th></tr></thead>
                  <tbody>
                    {atrasadas.map((a) => (
                      <tr key={a.id}>
                        <td><Link to={`/solicitudes/${a.id}`}>{a.candidato}</Link></td>
                        <td>{a.cargo}</td><td>{a.evaluador}</td><td>{a.estadoGeneral}</td>
                        <td className="text-danger fw-semibold text-nowrap">{a.diasAtraso} día(s)</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}
          </section>
        </Col>
        <Col lg={5}>
          <section className="bloque h-100">
            <h2 className="h6 mb-3">Próximas entrevistas</h2>
            {proximasEntrevistas.length === 0 ? <p className="text-secondary mb-0">No hay entrevistas próximas.</p> : (
              <ul className="list-unstyled mb-0">
                {proximasEntrevistas.map((p) => (
                  <li key={p.id} className="py-2 border-bottom">
                    <div className="fw-semibold">{formatearFecha(p.fecha)} · {formatearHora(p.hora)}</div>
                    <div className="small">{p.candidato} · {p.cargo}</div>
                    <div className="small text-secondary">{p.evaluador}{p.conMeet ? ' · Google Meet' : ''}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Col>

        <Col md={6}>
          <section className="bloque h-100">
            <h2 className="h6 mb-3">Ofertas y postulaciones</h2>
            <p className="mb-2">{ofertas.publicadas} publicadas · {ofertas.cerradas} cerradas · {ofertas.cupos} vacantes abiertas</p>
            <Barras filas={datos.postulacionesPorOferta.map((p) => ({ etiqueta: p.cargo, total: p.total }))} vacio="Sin ofertas publicadas." />
          </section>
        </Col>
        <Col md={6}>
          <section className="bloque h-100">
            <h2 className="h6 mb-3">Correos del proceso (Resend)</h2>
            <p className="mb-2">{notificaciones.enviados} enviados · {notificaciones.errores} con error · {notificaciones.omitidos} omitidos</p>
            <Link to="/notificaciones">Ver registro de correos</Link>
          </section>
        </Col>
      </Row>

      <p className="mt-4 mb-0"><Link to="/solicitudes">Ver y exportar el listado de solicitudes</Link></p>
    </>
  )
}
