import { estadoGeneral } from '../utils/estados.js'

const CLASE = { Pendiente: 'estado-pendiente', 'En proceso': 'estado-en-proceso', Finalizada: 'estado-finalizada' }

// Estado de referencia de la pauta (Pendiente / En proceso / Finalizada) a partir de la etapa.
export default function EstadoGeneralBadge({ etapa }) {
  const estado = estadoGeneral(etapa)
  return <span className={`estado-general ${CLASE[estado]}`}>{estado}</span>
}
