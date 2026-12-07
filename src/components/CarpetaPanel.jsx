import { useCallback, useEffect, useState } from 'react'
import { Button, Form, Spinner } from 'react-bootstrap'
import { api, urlArchivo } from '../lib/api.js'
import { validarDocumento } from '../utils/validaciones.js'

const kb = (bytes) => `${Math.max(1, Math.round(bytes / 1024))} KB`

// Carpeta privada "<Nombre>_<código>": CV, informe psicolaboral, notas y transcripción.
// Los enlaces pasan por el backend, que revisa la sesión y el rol antes de entregar cada archivo.
export default function CarpetaPanel({ solicitudId, puedeSubir, version = 0 }) {
  const [carpeta, setCarpeta] = useState(null)
  const [error, setError] = useState('')
  const [subida, setSubida] = useState({ tipo: 'Transcripción', archivo: null, consentimiento: false })
  const [errores, setErrores] = useState({})
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    try {
      setCarpeta(await api.get(`/solicitudes/${solicitudId}/archivos`))
    } catch (err) {
      setError(err.message)
    }
  }, [solicitudId])

  useEffect(() => { cargar() }, [cargar, version])

  const subir = async (ev) => {
    ev.preventDefault()
    setAviso('')
    const e = {}
    const problema = validarDocumento(subida.archivo)
    if (problema) e.archivo = problema
    if (subida.tipo === 'Transcripción' && !subida.consentimiento) e.consentimiento = 'Confirma que el candidato autorizó la transcripción.'
    setErrores(e)
    if (Object.keys(e).length) return
    const formulario = new FormData()
    formulario.append('tipo', subida.tipo)
    if (subida.consentimiento) formulario.append('consentimiento', 'true')
    formulario.append('archivo', subida.archivo)
    setEnviando(true)
    try {
      const nuevo = await api.enviarFormulario(`/solicitudes/${solicitudId}/archivos`, formulario)
      setAviso(`${nuevo.tipo} guardada en la carpeta.`)
      setSubida({ tipo: 'Transcripción', archivo: null, consentimiento: false })
      ev.target.reset()
      await cargar()
    } catch (err) {
      setErrores(err.detalles ?? { archivo: err.message })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section className="bloque h-100" data-tour="carpeta">
      <h2 className="h6 mb-1">Carpeta privada</h2>
      {carpeta && <p className="small text-secondary mb-3"><code>{carpeta.carpeta}</code></p>}
      {error && <p className="text-danger small">{error}</p>}
      {!carpeta && !error && <p className="text-secondary small">Cargando carpeta...</p>}
      {carpeta && (
        carpeta.archivos.length === 0
          ? <p className="text-secondary small">La carpeta aún no tiene documentos.</p>
          : (
            <ul className="carpeta">
              {carpeta.archivos.map((a) => (
                <li key={a.id} className="d-flex justify-content-between gap-2">
                  <a href={urlArchivo(`/solicitudes/${solicitudId}/archivos/${a.id}`)} target="_blank" rel="noopener">
                    {a.tipo} · {a.nombre}
                  </a>
                  <span className="text-secondary text-nowrap">{kb(a.tamano)}</span>
                </li>
              ))}
            </ul>
          )
      )}

      {puedeSubir && (
        <Form noValidate onSubmit={subir} className="mt-3 border-top pt-3" aria-label="Subir documento a la carpeta">
          <Form.Group controlId="carpeta-tipo" className="mb-2">
            <Form.Label className="small">Tipo de documento</Form.Label>
            <Form.Select size="sm" value={subida.tipo} onChange={(e) => setSubida((s) => ({ ...s, tipo: e.target.value }))}>
              <option>Transcripción</option>
              <option>Notas de entrevista</option>
            </Form.Select>
          </Form.Group>
          <Form.Group controlId="carpeta-archivo" className="mb-2">
            <Form.Label className="small">Archivo (PDF o TXT, máximo 5 MB)</Form.Label>
            <Form.Control size="sm" type="file" accept=".pdf,.txt,application/pdf,text/plain" isInvalid={!!errores.archivo}
              onChange={(e) => { setSubida((s) => ({ ...s, archivo: e.target.files?.[0] ?? null })); setErrores({}) }} />
            <Form.Control.Feedback type="invalid">{errores.archivo}</Form.Control.Feedback>
          </Form.Group>
          {subida.tipo === 'Transcripción' && (
            <Form.Check id="carpeta-consentimiento" className="small mb-2" label="El candidato autorizó registrar y transcribir la entrevista."
              checked={subida.consentimiento} isInvalid={!!errores.consentimiento} feedback={errores.consentimiento} feedbackType="invalid"
              onChange={(e) => setSubida((s) => ({ ...s, consentimiento: e.target.checked }))} />
          )}
          <Button type="submit" size="sm" variant="outline-primary" disabled={enviando}>
            {enviando ? <><Spinner size="sm" className="me-1" />Subiendo...</> : 'Subir a la carpeta'}
          </Button>
          {aviso && <span className="small text-success ms-2" role="status">{aviso}</span>}
        </Form>
      )}
    </section>
  )
}
