import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Alert, Button, Form, Modal, Spinner } from 'react-bootstrap'
import { DOMINIO_CORPORATIVO, useAuth } from '../context/AuthContext.jsx'
import { esCorreoCorporativo } from '../utils/validaciones.js'
import Logo from '../components/Logo.jsx'

export default function Login() {
  const { usuario, cargando, login, loginCorporativo } = useAuth()
  const navigate = useNavigate()
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [errores, setErrores] = useState({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [entra, setEntra] = useState(false)

  if (cargando) return <div className="login-pagina"><Spinner animation="border" /></div>
  if (usuario) return <Navigate to="/" replace />

  const enviar = async (ev) => {
    ev.preventDefault()
    const e = {}
    if (!correo.trim()) e.correo = 'Ingresa tu correo.'
    else if (!esCorreoCorporativo(correo)) e.correo = `Usa tu correo corporativo @${DOMINIO_CORPORATIVO}.`
    if (!clave) e.clave = 'Ingresa tu contraseña.'
    setErrores(e)
    setErrorGeneral('')
    if (Object.keys(e).length) return

    setEnviando(true)
    try {
      await (entra ? loginCorporativo(correo, clave) : login(correo, clave))
      navigate('/')
    } catch (error) {
      setErrorGeneral(error.message || 'No fue posible iniciar sesión. Revisa tus credenciales.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="login-pagina">
      <div className="login-panel">
        <h1 className="visually-hidden">AquaChile · Evaluaciones psicolaborales</h1>
        <div className="login-marca"><Logo alto={92} tono="oscuro" /></div>
        <p className="text-secondary mb-4">Gestión de evaluaciones psicolaborales</p>
        {errorGeneral && !entra && <Alert variant="danger">{errorGeneral}</Alert>}
        <Form noValidate onSubmit={enviar}>
          <Form.Group className="mb-3" controlId="correo">
            <Form.Label>Correo</Form.Label>
            <Form.Control type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} isInvalid={!!errores.correo} autoComplete="username" />
            <Form.Control.Feedback type="invalid">{errores.correo}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" controlId="clave">
            <Form.Label>Contraseña</Form.Label>
            <Form.Control type="password" value={clave} onChange={(e) => setClave(e.target.value)} isInvalid={!!errores.clave} autoComplete="current-password" />
            <Form.Control.Feedback type="invalid">{errores.clave}</Form.Control.Feedback>
          </Form.Group>
          <Button type="submit" className="w-100" disabled={enviando}>
            {enviando ? <><Spinner size="sm" className="me-2" />Ingresando...</> : 'Ingresar'}
          </Button>
        </Form>
        <div className="login-separador">o</div>
        <Button variant="outline-dark" className="w-100" onClick={() => { setEntra(true); setErrorGeneral('') }}>
          Ingresar con cuenta corporativa (Microsoft Entra ID)
        </Button>
        <p className="small text-secondary mt-4 mb-2">
          Acceso exclusivo para cuentas @{DOMINIO_CORPORATIVO} habilitadas por Jefatura.
        </p>
        <p className="small mb-0">¿Buscas trabajo? <Link to="/empleos">Ver ofertas laborales de AquaChile</Link></p>
      </div>

      {/* Simulación del inicio de sesión corporativo: el proveedor emite un id_token y AquaData lo valida. */}
      <Modal show={entra} onHide={() => setEntra(false)} centered>
        <Form noValidate onSubmit={enviar}>
          <Modal.Header closeButton>
            <Modal.Title className="h5">Cuenta corporativa · Microsoft Entra ID</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Alert variant="info" className="small">
              Simulación académica del acceso corporativo (OpenID Connect). No se conecta con los sistemas reales de AquaChile.
            </Alert>
            {errorGeneral && <Alert variant="danger">{errorGeneral}</Alert>}
            <Form.Group className="mb-3" controlId="entra-correo">
              <Form.Label>Correo corporativo</Form.Label>
              <Form.Control type="email" placeholder={`nombre@${DOMINIO_CORPORATIVO}`} value={correo} onChange={(e) => setCorreo(e.target.value)} isInvalid={!!errores.correo} />
              <Form.Control.Feedback type="invalid">{errores.correo}</Form.Control.Feedback>
            </Form.Group>
            <Form.Group controlId="entra-clave">
              <Form.Label>Contraseña</Form.Label>
              <Form.Control type="password" value={clave} onChange={(e) => setClave(e.target.value)} isInvalid={!!errores.clave} />
              <Form.Control.Feedback type="invalid">{errores.clave}</Form.Control.Feedback>
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setEntra(false)}>Cancelar</Button>
            <Button type="submit" variant="dark" disabled={enviando}>{enviando ? 'Validando...' : 'Iniciar sesión'}</Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  )
}
