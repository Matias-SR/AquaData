import { useState } from 'react'
import { Alert, Badge, Button, Form } from 'react-bootstrap'

// Muestra un análisis de IA de forma explicable: criterios con su peso, evidencia,
// advertencias y el registro obligatorio de la revisión humana.
export default function AnalisisIaPanel({ analisis, onRevisar }) {
  const [comentario, setComentario] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const revisar = async (ev) => {
    ev.preventDefault()
    if (comentario.trim().length < 10) {
      setError('Escribe tu revisión del análisis (mínimo 10 caracteres).')
      return
    }
    setGuardando(true)
    setError('')
    try {
      await onRevisar(analisis.id, comentario.trim())
      setComentario('')
    } catch (err) {
      setError(err.message)
    } finally {
      setGuardando(false)
    }
  }

  const lista = (titulo, items) => (items.length > 0 && (
    <div className="mb-3">
      <h3 className="h6 mb-1">{titulo}</h3>
      <ul className="mb-0 ps-3">{items.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  ))

  return (
    <section className="ia-panel mb-3" aria-label="Análisis de IA">
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
        <div>
          <h2 className="h6 mb-0">Apoyo de IA · {analisis.modelo}</h2>
          <span className="small text-secondary">{new Date(analisis.creadoEn).toLocaleString('es-CL')}</span>
        </div>
        {analisis.revisado
          ? <Badge bg="success">Revisado por {analisis.revisadoPor}</Badge>
          : <Badge bg="warning" text="dark">Pendiente de revisión humana</Badge>}
      </div>

      <Alert variant="warning" className="small py-2">{analisis.advertencias}</Alert>

      <div className="d-flex align-items-center gap-3 mb-3">
        <div className="ia-puntaje" aria-label={`Puntaje orientativo ${analisis.puntaje} de 100`}>{analisis.puntaje}</div>
        <div className="small text-secondary">Puntaje orientativo de adecuación al cargo (0 a 100).<br />No decide la contratación ni el descarte.</div>
      </div>

      <h3 className="h6">Criterios usados</h3>
      <ul className="list-unstyled mb-3">
        {analisis.criterios.map((c) => (
          <li key={c.nombre} className="mb-2">
            <div className="d-flex justify-content-between small"><span>{c.nombre} <span className="text-secondary">(peso {c.peso} %)</span></span><strong>{c.cumplimiento} %</strong></div>
            <div className="barra-criterio" role="presentation"><span style={{ width: `${c.cumplimiento}%` }} /></div>
            <div className="small text-secondary">{c.evidencia}</div>
          </li>
        ))}
      </ul>

      <h3 className="h6 mb-1">Resumen de antecedentes</h3>
      <p>{analisis.resumen}</p>
      {lista('Fortalezas', analisis.fortalezas)}
      {lista('Brechas frente a los requisitos', analisis.brechas)}
      {lista('Preguntas sugeridas para la entrevista', analisis.preguntas)}

      {analisis.revisado ? (
        <p className="small mb-0"><strong>Revisión del analista:</strong> {analisis.comentarioRevision}</p>
      ) : (
        <Form onSubmit={revisar} noValidate>
          <Form.Group controlId={`revision-${analisis.id}`}>
            <Form.Label className="small fw-semibold">Tu revisión (obligatoria antes de usar este análisis)</Form.Label>
            <Form.Control as="textarea" rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} isInvalid={!!error} />
            <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
          </Form.Group>
          <Button type="submit" size="sm" className="mt-2" disabled={guardando}>{guardando ? 'Guardando...' : 'Registrar revisión'}</Button>
        </Form>
      )}
    </section>
  )
}
