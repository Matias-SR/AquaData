import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, Button, Col, Container, Form, Row, Spinner } from 'react-bootstrap'
import { api } from '../../lib/api.js'
import EmptyState from '../../components/EmptyState.jsx'
import { validarPostulacion } from '../../utils/validaciones.js'

const vacio = { nombre: '', rut: '', correo: '', telefono: '', mensaje: '', cv: null, consentimiento: false }

// Formulario público de postulación: valida en el navegador y el backend vuelve a validar todo.
export default function Postular() {
  const { id } = useParams()
  const [oferta, setOferta] = useState(null)
  const [errorOferta, setErrorOferta] = useState('')
  const [datos, setDatos] = useState(vacio)
  const [errores, setErrores] = useState({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState(null)

  useEffect(() => {
    api.get(`/public/ofertas/${id}`).then(setOferta).catch((err) => setErrorOferta(err.message))
  }, [id])

  if (errorOferta) {
    return <Container className="py-5"><EmptyState titulo="Oferta no disponible">{errorOferta} <Link to="/empleos">Ver ofertas</Link>.</EmptyState></Container>
  }
  if (!oferta) return <div className="text-center py-5"><Spinner animation="border" role="status" /></div>

  if (resultado) {
    return (
      <Container className="py-5" style={{ maxWidth: 640 }}>
        <Alert variant="success">
          <h1 className="h4">¡Postulación enviada!</h1>
          <p className="mb-2">{resultado.mensaje}</p>
          <p className="mb-0 small">Folio de tu postulación: <code>{String(resultado.folio).slice(0, 8).toUpperCase()}</code></p>
        </Alert>
        <Link to="/empleos">Ver otras ofertas</Link>
      </Container>
    )
  }

  const cambiar = (campo) => (ev) => {
    const valor = campo === 'cv' ? ev.target.files?.[0] ?? null : campo === 'consentimiento' ? ev.target.checked : ev.target.value
    setDatos((d) => ({ ...d, [campo]: valor }))
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }))
  }

  const enviar = async (ev) => {
    ev.preventDefault()
    setErrorGeneral('')
    const e = validarPostulacion(datos)
    setErrores(e)
    if (Object.keys(e).length) return

    const formulario = new FormData()
    formulario.append('nombre', datos.nombre.trim())
    formulario.append('rut', datos.rut.trim())
    formulario.append('correo', datos.correo.trim())
    formulario.append('telefono', datos.telefono.trim())
    formulario.append('mensaje', datos.mensaje.trim())
    formulario.append('consentimiento', 'true')
    formulario.append('cv', datos.cv)
    setEnviando(true)
    try {
      setResultado(await api.enviarFormulario(`/public/ofertas/${id}/postulaciones`, formulario))
    } catch (err) {
      setErrores(err.detalles ?? {})
      setErrorGeneral(err.message)
    } finally {
      setEnviando(false)
    }
  }

  const campo = (nombre, etiqueta, props = {}) => (
    <Form.Group controlId={`postular-${nombre}`}>
      <Form.Label>{etiqueta}</Form.Label>
      <Form.Control value={datos[nombre]} onChange={cambiar(nombre)} isInvalid={!!errores[nombre]} {...props} />
      <Form.Control.Feedback type="invalid">{errores[nombre]}</Form.Control.Feedback>
    </Form.Group>
  )

  return (
    <Container className="py-4" style={{ maxWidth: 760 }}>
      <Link to={`/empleos/${id}`}>← Volver a la oferta</Link>
      <h1 className="h3 mt-3 mb-1">Postular a {oferta.cargo}</h1>
      <p className="text-secondary">{oferta.ubicacion} · {oferta.modalidad}</p>
      {errorGeneral && <Alert variant="danger">{errorGeneral}</Alert>}
      <Form noValidate onSubmit={enviar} className="bloque">
        <Row className="g-3">
          <Col md={12}>{campo('nombre', 'Nombre completo', { autoComplete: 'name' })}</Col>
          <Col md={6}>{campo('rut', 'RUT', { placeholder: '12.345.678-9' })}</Col>
          <Col md={6}>{campo('telefono', 'Celular', { placeholder: '+56 9 1234 5678', autoComplete: 'tel' })}</Col>
          <Col md={12}>{campo('correo', 'Correo electrónico', { type: 'email', autoComplete: 'email' })}</Col>
          <Col md={12}>{campo('mensaje', 'Mensaje (opcional)', { as: 'textarea', rows: 3, maxLength: 1000 })}</Col>
          <Col md={12}>
            <Form.Group controlId="postular-cv">
              <Form.Label>Currículum (PDF, máximo 5 MB)</Form.Label>
              <Form.Control type="file" accept="application/pdf,.pdf" onChange={cambiar('cv')} isInvalid={!!errores.cv} />
              <Form.Control.Feedback type="invalid">{errores.cv}</Form.Control.Feedback>
            </Form.Group>
          </Col>
          <Col md={12}>
            <Form.Check
              id="postular-consentimiento"
              type="checkbox"
              label="Acepto que AquaChile use mis datos y mi CV solo para este proceso de selección."
              checked={datos.consentimiento}
              onChange={cambiar('consentimiento')}
              isInvalid={!!errores.consentimiento}
              feedback={errores.consentimiento}
              feedbackType="invalid"
            />
          </Col>
        </Row>
        <Button type="submit" className="mt-4" disabled={enviando}>
          {enviando ? <><Spinner size="sm" className="me-2" />Enviando...</> : 'Enviar postulación'}
        </Button>
      </Form>
    </Container>
  )
}
