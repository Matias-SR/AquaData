import { useEffect, useRef, useState } from 'react'
import { Button, Form } from 'react-bootstrap'
import { api } from '../lib/api.js'

const ESPERA_AUTOGUARDADO = 2500

// Notas de la entrevista en tiempo real: autoguardado y dictado por voz (Web Speech API del navegador).
// El dictado (transcripción) solo se activa si el candidato lo autorizó. Cada guardado actualiza el PDF de la carpeta.
export default function NotasEntrevista({ solicitudId, onGuardado }) {
  const [texto, setTexto] = useState('')
  const [consentimiento, setConsentimiento] = useState(false)
  const [dictando, setDictando] = useState(false)
  const [conDictado, setConDictado] = useState(false)
  const [estado, setEstado] = useState('Cargando notas...')
  const [error, setError] = useState('')
  const cambiado = useRef(false)
  const reconocimiento = useRef(null)
  const Reconocedor = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null

  useEffect(() => {
    let activo = true
    api.get(`/solicitudes/${solicitudId}/notas`)
      .then((datos) => {
        if (!activo) return
        setTexto(datos.texto)
        setEstado(datos.actualizadas ? `Guardado ${new Date(datos.actualizadas).toLocaleTimeString('es-CL')}` : 'Sin notas todavía')
      })
      .catch((err) => activo && setEstado(`No se pudieron cargar: ${err.message}`))
    return () => { activo = false; reconocimiento.current?.stop() }
  }, [solicitudId])

  const guardar = async (valor = texto) => {
    if (!valor.trim()) return
    setEstado('Guardando...')
    try {
      const datos = await api.put(`/solicitudes/${solicitudId}/notas`, { texto: valor, incluyeTranscripcion: conDictado, consentimiento })
      cambiado.current = false
      setError('')
      setEstado(`Guardado ${new Date(datos.actualizadas).toLocaleTimeString('es-CL')}`)
      onGuardado?.()
    } catch (err) {
      setError(err.detalles?.consentimiento ?? err.detalles?.texto ?? err.message)
      setEstado('Sin guardar')
    }
  }

  // Autoguardado: espera unos segundos sin escribir y guarda.
  useEffect(() => {
    if (!cambiado.current) return undefined
    const temporizador = setTimeout(() => guardar(texto), ESPERA_AUTOGUARDADO)
    return () => clearTimeout(temporizador)
  }, [texto]) // eslint-disable-line react-hooks/exhaustive-deps

  const escribir = (valor) => {
    cambiado.current = true
    setTexto(valor)
    setEstado('Cambios sin guardar...')
  }

  const alternarDictado = () => {
    if (dictando) {
      reconocimiento.current?.stop()
      setDictando(false)
      return
    }
    if (!consentimiento) {
      setError('Para dictar o transcribir, primero confirma la autorización del candidato.')
      return
    }
    const rec = new Reconocedor()
    rec.lang = 'es-CL'
    rec.continuous = true
    rec.interimResults = false
    rec.onresult = (ev) => {
      const frase = Array.from(ev.results).slice(ev.resultIndex).map((r) => r[0].transcript).join(' ').trim()
      if (frase) setTexto((t) => { cambiado.current = true; return `${t}${t && !t.endsWith('\n') ? '\n' : ''}${frase}` })
    }
    rec.onend = () => setDictando(false)
    rec.onerror = (ev) => { setError(`El dictado se detuvo (${ev.error}).`); setDictando(false) }
    rec.start()
    reconocimiento.current = rec
    setConDictado(true)
    setDictando(true)
    setError('')
  }

  return (
    <section className="bloque" data-tour="notas">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <h2 className="h6 mb-0">Notas de la entrevista (en tiempo real)</h2>
        <span className="small text-secondary" role="status">{estado}</span>
      </div>
      <Form.Check id="notas-consentimiento" className="small mb-2"
        label="El candidato autorizó registrar y transcribir esta entrevista."
        checked={consentimiento} onChange={(e) => { setConsentimiento(e.target.checked); setError('') }} />
      <Form.Group controlId="notas-texto">
        <Form.Label className="visually-hidden">Notas</Form.Label>
        <Form.Control as="textarea" rows={7} value={texto} onChange={(e) => escribir(e.target.value)} isInvalid={!!error}
          placeholder="Anota lo relevante mientras conversas con el candidato. Se guarda solo." maxLength={20000} />
        <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
      </Form.Group>
      <div className="d-flex flex-wrap gap-2 mt-2">
        <Button size="sm" onClick={() => guardar()} disabled={!texto.trim()}>Guardar ahora</Button>
        {Reconocedor && (
          <Button size="sm" variant={dictando ? 'danger' : 'outline-primary'} onClick={alternarDictado}>
            {dictando ? 'Detener dictado' : 'Dictar / transcribir'}
          </Button>
        )}
      </div>
      <p className="small text-secondary mt-2 mb-0">Las notas quedan como PDF en la carpeta privada del candidato.</p>
    </section>
  )
}
