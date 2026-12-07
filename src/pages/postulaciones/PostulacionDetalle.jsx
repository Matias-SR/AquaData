import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert, Button, Col, Form, Row, Spinner } from 'react-bootstrap'
import { api, urlArchivo } from '../../lib/api.js'
import { useData } from '../../context/DataContext.jsx'
import AnalisisIaPanel from '../../components/AnalisisIaPanel.jsx'
import AlertaTemporal from '../../components/AlertaTemporal.jsx'
import { ESTADOS_POSTULACION } from '../../utils/estados.js'

export default function PostulacionDetalle() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { evaluadores, ofertaPorId, agregarSolicitud, recargar } = useData()
  const [postulacion, setPostulacion] = useState(null)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState(null)
  const [analizando, setAnalizando] = useState(false)
  const [evaluadorId, setEvaluadorId] = useState('')
  const [errorSolicitud, setErrorSolicitud] = useState('')

  const cargar = useCallback(() => api.get(`/postulaciones/${id}`).then(setPostulacion).catch((err) => setError(err.message)), [id])
  useEffect(() => { cargar() }, [cargar])

  if (error) return <><Alert variant="danger">{error}</Alert><Link to="/postulaciones">Volver</Link></>
  if (!postulacion) return <Spinner animation="border" role="status" />

  const oferta = ofertaPorId(postulacion.oferta.id)
  const avisar = (variant, texto) => setMensaje({ variant, texto })

  const cambiarEstado = async (ev) => {
    try {
      await api.patch(`/postulaciones/${id}/estado`, { estado: ev.target.value })
      await cargar()
      recargar({ silencioso: true })
      avisar('success', ev.target.value === 'No continúa'
        ? 'Estado actualizado a "No continúa". Se envió al postulante un correo respetuoso informando el resultado.'
        : `Estado actualizado a "${ev.target.value}".`)
    } catch (err) { avisar('danger', err.message) }
  }

  const analizar = async () => {
    setAnalizando(true)
    try {
      await api.post(`/postulaciones/${id}/analisis-ia`)
      await cargar()
      avisar('success', 'Análisis generado. Revísalo y registra tu revisión antes de usarlo.')
    } catch (err) {
      avisar('danger', err.message)
    } finally {
      setAnalizando(false)
    }
  }

  const revisar = async (idAnalisis, comentario) => {
    await api.patch(`/analisis-ia/${idAnalisis}/revision`, { comentario })
    await cargar()
    avisar('success', 'Revisión registrada.')
  }

  const crearSolicitud = async (ev) => {
    ev.preventDefault()
    if (!evaluadorId) { setErrorSolicitud('Selecciona un profesional evaluador.'); return }
    setErrorSolicitud('')
    try {
      const nueva = await agregarSolicitud({
        candidatoId: postulacion.postulante.id, postulacionId: postulacion.id, cargo: postulacion.oferta.cargo,
        familiaCargo: postulacion.oferta.familiaCargo, responsableId: evaluadorId,
        observaciones: `Postulación del portal a "${postulacion.oferta.cargo}".`,
      })
      navigate(`/solicitudes/${nueva.id}`, { state: { mensaje: 'Solicitud de evaluación creada desde la postulación.' } })
    } catch (err) { setErrorSolicitud(err.message) }
  }

  const { postulante } = postulacion
  return (
    <>
      <Link to="/postulaciones">← Volver a postulaciones</Link>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mt-3 mb-4">
        <div>
          <h1 className="h3 mb-1">{postulante.nombre}</h1>
          <p className="text-secondary mb-0">Postula a {postulacion.oferta.cargo} · {postulacion.oferta.ubicacion}</p>
        </div>
        <Form.Select aria-label="Estado de la postulación" value={postulacion.estado} onChange={cambiarEstado} style={{ maxWidth: 260 }}
          disabled={postulacion.estado === 'Derivada a evaluación'}>
          {ESTADOS_POSTULACION.map((e) => <option key={e}>{e}</option>)}
        </Form.Select>
      </div>

      {mensaje && <AlertaTemporal variant={mensaje.variant} duracion={7000} onClose={() => setMensaje(null)}>{mensaje.texto}</AlertaTemporal>}

      <Row className="g-4">
        <Col lg={5}>
          <section className="bloque mb-4">
            <h2 className="h6">Datos del postulante</h2>
            <dl className="mb-0">
              <dt className="small text-secondary">RUT</dt><dd>{postulante.rut}</dd>
              <dt className="small text-secondary">Contacto</dt><dd>{postulante.correo} · {postulante.telefono}</dd>
              <dt className="small text-secondary">Origen</dt><dd>{postulante.origen}</dd>
              {postulacion.mensaje && <><dt className="small text-secondary">Mensaje</dt><dd>{postulacion.mensaje}</dd></>}
            </dl>
          </section>
          <section className="bloque mb-4">
            <h2 className="h6">Carpeta privada</h2>
            <p className="small text-secondary mb-2 text-break"><code>{postulacion.cv.carpeta}</code></p>
            <p className="mb-2">{postulacion.cv.nombreOriginal} · {(postulacion.cv.tamano / 1024).toFixed(0)} KB</p>
            {postulacion.archivos?.length > 1 && (
              <p className="small text-secondary">También contiene: {postulacion.archivos.filter((a) => a.tipo !== 'CV').map((a) => a.tipo).join(', ')} (ver en la solicitud).</p>
            )}
            <Button as="a" href={urlArchivo(`/postulaciones/${id}/cv`)} target="_blank" rel="noopener" variant="outline-primary">Ver CV</Button>
            <p className="small text-secondary mt-2 mb-0">Solo usuarios autorizados abren estos archivos: no tienen enlace público.</p>
          </section>
          <section className="bloque">
            <h2 className="h6">Solicitud de evaluación psicolaboral</h2>
            {postulacion.solicitudId ? (
              <p className="mb-0">Ya existe una solicitud. <Link to={`/solicitudes/${postulacion.solicitudId}`}>Ver solicitud</Link></p>
            ) : (
              <Form onSubmit={crearSolicitud} noValidate>
                <p className="small text-secondary">La decisión de derivar a evaluación es del analista; la IA solo apoya.</p>
                <Form.Group controlId="evaluador-postulacion">
                  <Form.Label>Profesional evaluador</Form.Label>
                  <Form.Select value={evaluadorId} onChange={(e) => setEvaluadorId(e.target.value)} isInvalid={!!errorSolicitud}>
                    <option value="">Selecciona un evaluador</option>
                    {evaluadores.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                  </Form.Select>
                  <Form.Control.Feedback type="invalid">{errorSolicitud}</Form.Control.Feedback>
                </Form.Group>
                <Button type="submit" className="mt-3">Crear solicitud de evaluación</Button>
              </Form>
            )}
          </section>
        </Col>
        <Col lg={7}>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h2 className="h5 mb-0">Apoyo de IA</h2>
            <Button onClick={analizar} disabled={analizando} variant="outline-dark">
              {analizando ? <><Spinner size="sm" className="me-2" />Analizando CV...</> : 'Analizar CV con IA'}
            </Button>
          </div>
          {oferta && <p className="small text-secondary">Se compara el CV con las funciones y requisitos de la oferta. Antes de enviarlo se quitan RUT, correo y teléfono.</p>}
          {postulacion.analisisIa.length === 0
            ? <p className="text-secondary">Aún no hay análisis. La IA es opcional y nunca reemplaza la evaluación del equipo.</p>
            : postulacion.analisisIa.map((a) => <AnalisisIaPanel key={a.id} analisis={a} onRevisar={revisar} />)}
        </Col>
      </Row>
    </>
  )
}
