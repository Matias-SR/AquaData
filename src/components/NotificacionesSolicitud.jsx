import { useEffect, useState } from 'react'
import { Badge, Table } from 'react-bootstrap'
import { api } from '../lib/api.js'

export const COLOR_NOTIFICACION = { Enviado: 'success', Error: 'danger', Omitido: 'secondary' }
export const fechaHoraCorta = (iso) => new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

// Correos que generó esta solicitud (Resend): evento, destinatario, resultado y error si lo hubo.
export default function NotificacionesSolicitud({ solicitudId, version = 0 }) {
  const [lista, setLista] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let activo = true
    api.get(`/solicitudes/${solicitudId}/notificaciones`)
      .then((datos) => activo && setLista(datos))
      .catch((err) => activo && setError(err.message))
    return () => { activo = false }
  }, [solicitudId, version])

  return (
    <section className="bloque">
      <h2 className="h6 mb-3">Correos enviados (Resend)</h2>
      {error && <p className="text-danger small mb-0">{error}</p>}
      {!error && lista === null && <p className="text-secondary small mb-0">Cargando...</p>}
      {lista?.length === 0 && <p className="text-secondary small mb-0">Esta solicitud aún no genera correos.</p>}
      {lista?.length > 0 && (
        <div className="table-responsive">
          <Table size="sm" className="mb-0 align-middle">
            <thead><tr><th>Fecha</th><th>Evento</th><th>Destinatario</th><th>Resultado</th></tr></thead>
            <tbody>
              {lista.map((n) => (
                <tr key={n.id}>
                  <td className="text-nowrap">{fechaHoraCorta(n.fecha)}</td>
                  <td>{n.evento}</td>
                  <td className="small">{n.destinatario}{n.enviadoA && n.enviadoA !== n.destinatario ? <div className="text-secondary">(prueba → {n.enviadoA})</div> : null}</td>
                  <td><Badge bg={COLOR_NOTIFICACION[n.estado]}>{n.estado}</Badge>{n.error && <div className="small text-danger">{n.error}</div>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </section>
  )
}
