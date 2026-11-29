// Etapas del proceso, tomadas del tablero Planner de AquaChile
export const ESTADOS = [
  'Evaluación recibida',
  'Entrevista agendada',
  'Entrevista realizada',
  'Informe enviado',
]

export const ESTADO_CLASE = {
  'Evaluación recibida': 'estado-recibida',
  'Entrevista agendada': 'estado-agendada',
  'Entrevista realizada': 'estado-realizada',
  'Informe enviado': 'estado-enviado',
}

// Categorías del evaluado, tomadas del Excel de registro
export const CATEGORIAS = ['Recomendado', 'Recomendado con observaciones', 'No recomendado']

export const FAMILIAS_CARGO = [
  'Operario Calificado',
  'Técnico A',
  'Técnico B C',
  'Supervisor B',
  'Jefatura',
  'Profesional A',
  'Profesional B C',
]

export const UBICACIONES = [
  'Oficina Central',
  'Planta Magallanes',
  'Planta Calbuco',
  'Planta Pargua',
  'Planta Puerto Natales',
  'Piscicultura Sur',
]

export const ORIGENES = ['Interno', 'Externo']

export function formatearFecha(iso) {
  if (!iso) return '—'
  return new Date(`${iso}T00:00:00`).toLocaleDateString('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

// Postgres entrega las horas como HH:MM:SS; en pantalla se muestran como HH:MM.
export function formatearHora(hora) {
  const partes = /^(\d{1,2}):(\d{2})/.exec(String(hora ?? ''))
  if (!partes) return '—'
  return `${partes[1].padStart(2, '0')}:${partes[2]}`
}

export function hoyISO() {
  const d = new Date()
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

// ---------- Carpeta digital e informe por secciones ----------
const COMPETENCIAS_BASE = ['Orientación a la seguridad', 'Trabajo en equipo', 'Comunicación', 'Adaptabilidad al cambio']

export const COMPETENCIAS_POR_FAMILIA = {
  'Operario Calificado': ['Orientación a la seguridad', 'Trabajo en equipo', 'Cumplimiento de procedimientos', 'Adaptabilidad al cambio'],
  'Técnico A': ['Orientación a la seguridad', 'Resolución de problemas', 'Trabajo en equipo', 'Autonomía'],
  'Técnico B C': COMPETENCIAS_BASE,
  'Supervisor B': ['Liderazgo de equipos', 'Orientación a la seguridad', 'Comunicación', 'Gestión de conflictos'],
  Jefatura: ['Liderazgo de equipos', 'Toma de decisiones', 'Gestión de conflictos', 'Visión estratégica'],
  'Profesional A': ['Liderazgo de equipos', 'Pensamiento analítico', 'Comunicación', 'Orientación a resultados'],
  'Profesional B C': ['Pensamiento analítico', 'Comunicación', 'Orientación a resultados', 'Adaptabilidad al cambio'],
}

export function competenciasDe(familia) {
  return COMPETENCIAS_POR_FAMILIA[familia] ?? COMPETENCIAS_BASE
}

// Simula la selección automática de plantilla y pauta según la familia de cargo.
export function documentosPorFamilia(familia) {
  const slug = (familia || 'General').replace(/\s+/g, '_')
  return { plantillaInforme: `Informe_${slug}.xlsx`, pautaEntrevista: `Pauta_entrevista_${slug}.docx` }
}

export function informeVacio(familia) {
  return {
    fecha: hoyISO(),
    categoria: '',
    conclusion: '',
    competencias: competenciasDe(familia).map((nombre) => ({ nombre, criterio: '', fortalezas: '', oportunidades: '' })),
  }
}

// ---------- EA3: estados de referencia, ofertas y postulaciones ----------
// Estado de referencia de la pauta (Pendiente, En proceso, Finalizada) para cada etapa del Planner.
export const ESTADOS_GENERALES = ['Pendiente', 'En proceso', 'Finalizada']
export const ESTADO_GENERAL = {
  'Evaluación recibida': 'Pendiente',
  'Entrevista agendada': 'En proceso',
  'Entrevista realizada': 'En proceso',
  'Informe enviado': 'Finalizada',
}
export function estadoGeneral(etapa) {
  return ESTADO_GENERAL[etapa] ?? 'Pendiente'
}

export const MODALIDADES = ['Presencial', 'Híbrida', 'Remota']
export const ESTADOS_POSTULACION = ['Recibida', 'En revisión', 'Derivada a evaluación', 'No continúa']

export function formatearPesos(valor) {
  if (valor === null || valor === undefined || valor === '') return '—'
  return Number(valor).toLocaleString('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 })
}

export function rangoSueldo(min, max) {
  if (!min && !max) return 'A convenir'
  if (min && max && min !== max) return `${formatearPesos(min)} – ${formatearPesos(max)}`
  return formatearPesos(min || max)
}
