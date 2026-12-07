import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Button, Col, Form, Row } from 'react-bootstrap'
import { useData } from '../../context/DataContext.jsx'
import { FAMILIAS_CARGO, MODALIDADES, UBICACIONES } from '../../utils/estados.js'
import { validarOferta } from '../../utils/validaciones.js'

const VACIA = {
  cargo: '', familiaCargo: '', ubicacion: '', modalidad: '', fechaPublicacion: '', fechaCierre: '', cupos: 1,
  descripcion: '', funciones: '', requisitos: '', beneficios: '', sueldoMin: '', sueldoMax: '', publicada: false,
}

export default function OfertaForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { ofertaPorId, guardarOferta } = useData()
  const existente = id ? ofertaPorId(id) : null
  const [datos, setDatos] = useState(existente
    ? { ...VACIA, ...existente, fechaPublicacion: existente.fechaPublicacion ?? '', fechaCierre: existente.fechaCierre ?? '', fechaCierreOriginal: existente.fechaCierre ?? '' }
    : VACIA)
  const [errores, setErrores] = useState({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [guardando, setGuardando] = useState(false)

  if (id && !existente) return <p className="text-secondary">No encontramos esa oferta.</p>

  const cambiar = (campo) => (ev) => {
    const valor = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value
    setDatos((d) => ({ ...d, [campo]: valor }))
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }))
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    setErrorGeneral('')
    const e = validarOferta(datos)
    setErrores(e)
    if (Object.keys(e).length) return
    const payload = {
      cargo: datos.cargo.trim(), familiaCargo: datos.familiaCargo, ubicacion: datos.ubicacion, modalidad: datos.modalidad,
      fechaPublicacion: datos.fechaPublicacion || null, fechaCierre: datos.fechaCierre || null, cupos: Number(datos.cupos), descripcion: datos.descripcion.trim(),
      funciones: datos.funciones.trim(), requisitos: datos.requisitos.trim(), beneficios: datos.beneficios.trim(),
      sueldoMin: Number(datos.sueldoMin), sueldoMax: Number(datos.sueldoMax),
    }
    if (!existente) payload.publicada = !!datos.publicada
    setGuardando(true)
    try {
      const guardada = await guardarOferta(existente?.id, payload)
      const mensaje = existente
        ? `Se actualizó la oferta "${guardada.cargo}".`
        : `Oferta "${guardada.cargo}" creada${guardada.publicada ? ' y publicada en el portal' : ' como borrador'}.`
      navigate('/ofertas', { state: { mensaje } })
    } catch (err) {
      setErrores(err.detalles ?? {})
      setErrorGeneral(err.message)
    } finally {
      setGuardando(false)
    }
  }

  const texto = (campo, etiqueta, props = {}) => (
    <Form.Group controlId={`oferta-${campo}`}>
      <Form.Label>{etiqueta}</Form.Label>
      <Form.Control value={datos[campo] ?? ''} onChange={cambiar(campo)} isInvalid={!!errores[campo]} {...props} />
      <Form.Control.Feedback type="invalid">{errores[campo]}</Form.Control.Feedback>
    </Form.Group>
  )
  const lista = (campo, etiqueta, opciones) => (
    <Form.Group controlId={`oferta-${campo}`}>
      <Form.Label>{etiqueta}</Form.Label>
      <Form.Select value={datos[campo] ?? ''} onChange={cambiar(campo)} isInvalid={!!errores[campo]}>
        <option value="">Selecciona una opción</option>
        {opciones.map((o) => <option key={o}>{o}</option>)}
      </Form.Select>
      <Form.Control.Feedback type="invalid">{errores[campo]}</Form.Control.Feedback>
    </Form.Group>
  )

  return (
    <>
      <h1 className="h3 mb-4">{existente ? 'Editar oferta' : 'Nueva oferta laboral'}</h1>
      {errorGeneral && <Alert variant="danger">{errorGeneral}</Alert>}
      <Form noValidate onSubmit={guardar} className="bloque">
        <Row className="g-3">
          <Col md={6}>{texto('cargo', 'Cargo')}</Col>
          <Col md={6}>{lista('familiaCargo', 'Categoría / familia de cargo', FAMILIAS_CARGO)}</Col>
          <Col md={4}>{lista('ubicacion', 'Ubicación', UBICACIONES)}</Col>
          <Col md={4}>{lista('modalidad', 'Modalidad', MODALIDADES)}</Col>
          <Col md={4}>{texto('cupos', 'Vacantes', { type: 'number', min: 1 })}</Col>
          <Col md={6}>{texto('sueldoMin', 'Sueldo mínimo (CLP)', { type: 'number', min: 0, step: 10000 })}</Col>
          <Col md={6}>{texto('sueldoMax', 'Sueldo máximo (CLP)', { type: 'number', min: 0, step: 10000 })}</Col>
          <Col md={6}>{texto('fechaPublicacion', 'Fecha de publicación', { type: 'date' })}</Col>
          <Col md={6}>{texto('fechaCierre', 'Cierre de postulaciones (opcional)', { type: 'date' })}</Col>
          <Col md={12}>{texto('descripcion', 'Descripción', { as: 'textarea', rows: 3 })}</Col>
          <Col md={12}>{texto('funciones', 'Funciones principales', { as: 'textarea', rows: 3 })}</Col>
          <Col md={12}>{texto('requisitos', 'Requisitos', { as: 'textarea', rows: 3 })}</Col>
          <Col md={12}>{texto('beneficios', 'Beneficios', { as: 'textarea', rows: 2 })}</Col>
          {!existente && (
            <Col md={12}>
              <Form.Check id="oferta-publicada" type="switch" label="Publicar en el portal al guardar" checked={!!datos.publicada} onChange={cambiar('publicada')} />
            </Col>
          )}
        </Row>
        <div className="d-flex gap-2 mt-4">
          <Button type="submit" disabled={guardando}>{guardando ? 'Guardando...' : existente ? 'Guardar cambios' : 'Crear oferta'}</Button>
          <Button variant="outline-secondary" onClick={() => navigate('/ofertas')} disabled={guardando}>Cancelar</Button>
        </div>
      </Form>
    </>
  )
}
