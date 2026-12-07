// Reglas de negocio compartidas por las rutas. Cada validador devuelve un objeto
// { campo: 'mensaje' }; si está vacío, los datos son válidos.

export const ROLES = ['analista', 'evaluador', 'jefatura']
export const MODALIDADES = ['Presencial', 'Híbrida', 'Remota']
export const ORIGENES = ['Interno', 'Externo']
export const FAMILIAS_CARGO = [
  'Operario Calificado', 'Técnico A', 'Técnico B C', 'Supervisor B', 'Jefatura', 'Profesional A', 'Profesional B C',
]
export const UBICACIONES = [
  'Oficina Central', 'Planta Magallanes', 'Planta Calbuco', 'Planta Pargua', 'Planta Puerto Natales', 'Piscicultura Sur',
]
export const CATEGORIAS = ['Recomendado', 'Recomendado con observaciones', 'No recomendado']

// Etapas detalladas (tablero Planner de AquaChile) y su estado de referencia de la pauta.
export const ETAPAS = ['Evaluación recibida', 'Entrevista agendada', 'Entrevista realizada', 'Informe enviado']
export const ESTADO_GENERAL = {
  'Evaluación recibida': 'Pendiente',
  'Entrevista agendada': 'En proceso',
  'Entrevista realizada': 'En proceso',
  'Informe enviado': 'Finalizada',
}
export const ESTADOS_GENERALES = ['Pendiente', 'En proceso', 'Finalizada']
export const ESTADOS_POSTULACION = ['Recibida', 'En revisión', 'Derivada a evaluación', 'No continúa']
export const MOTIVOS_CIERRE = ['Falta de cupos', 'Vacantes cubiertas', 'Decisión administrativa']

// Fecha de hoy en Chile (AAAA-MM-DD): las reglas de plazos y agenda usan la hora local de AquaChile.
export function hoyChile(fecha = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(fecha)
}

export function sumarDias(fechaIso, dias) {
  const [a, m, d] = fechaIso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10)
}

export const DOMINIO_CORPORATIVO = (process.env.DOMINIO_CORPORATIVO || 'aquachile.cl').toLowerCase()
export const esCorreoCorporativo = (correo) => String(correo ?? '').trim().toLowerCase().endsWith(`@${DOMINIO_CORPORATIVO}`)

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const REGEX_TELEFONO = /^(\+?56)?\s?9\s?\d{4}\s?\d{4}$/
const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/
const REGEX_HORA = /^\d{2}:\d{2}(:\d{2})?$/

const texto = (valor) => (typeof valor === 'string' ? valor.trim() : '')

export function rutValido(rut) {
  const limpio = String(rut ?? '').replace(/\./g, '').replace(/-/g, '').toUpperCase()
  if (!/^\d{7,8}[0-9K]$/.test(limpio)) return false
  const cuerpo = limpio.slice(0, -1)
  const dv = limpio.slice(-1)
  let suma = 0
  let multiplo = 2
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * multiplo
    multiplo = multiplo === 7 ? 2 : multiplo + 1
  }
  const resto = 11 - (suma % 11)
  const calculado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto)
  return dv === calculado
}

// Deja el RUT como 12.345.678-9 para buscarlo siempre igual en la base.
export function formatearRut(rut) {
  const limpio = String(rut ?? '').replace(/[^0-9kK]/g, '').toUpperCase()
  const cuerpo = limpio.slice(0, -1)
  const dv = limpio.slice(-1)
  return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}`
}

export function validarPostulante(d) {
  const e = {}
  if (!rutValido(d.rut)) e.rut = 'Ingresa un RUT válido, por ejemplo 12.345.678-9.'
  if (texto(d.nombre).length < 3) e.nombre = 'Ingresa el nombre completo (mínimo 3 caracteres).'
  if (!REGEX_CORREO.test(texto(d.correo))) e.correo = 'Ingresa un correo válido, por ejemplo nombre@correo.cl.'
  if (!REGEX_TELEFONO.test(texto(d.telefono))) e.telefono = 'Usa un celular chileno, por ejemplo +56 9 1234 5678.'
  return e
}

export function validarCandidato(d) {
  const e = validarPostulante(d)
  if (texto(d.cargo).length < 3) e.cargo = 'Indica el cargo al que postula.'
  if (!FAMILIAS_CARGO.includes(d.familiaCargo)) e.familiaCargo = 'Selecciona la familia de cargo.'
  if (!UBICACIONES.includes(d.ubicacion)) e.ubicacion = 'Selecciona la ubicación.'
  if (!ORIGENES.includes(d.origen)) e.origen = 'Indica si el postulante es interno o externo.'
  return e
}

export function validarOferta(d) {
  const e = {}
  if (texto(d.cargo).length < 3) e.cargo = 'Indica el cargo de la oferta (mínimo 3 caracteres).'
  if (!FAMILIAS_CARGO.includes(d.familiaCargo)) e.familiaCargo = 'Selecciona una familia de cargo válida.'
  if (!UBICACIONES.includes(d.ubicacion)) e.ubicacion = 'Selecciona una ubicación válida.'
  if (!MODALIDADES.includes(d.modalidad)) e.modalidad = 'La modalidad debe ser Presencial, Híbrida o Remota.'
  if (d.fechaPublicacion && !REGEX_FECHA.test(d.fechaPublicacion)) e.fechaPublicacion = 'Usa el formato AAAA-MM-DD.'
  if (d.fechaCierre) {
    if (!REGEX_FECHA.test(d.fechaCierre)) e.fechaCierre = 'Usa el formato AAAA-MM-DD.'
    else if (d.fechaCierre < hoyChile()) e.fechaCierre = 'El cierre de postulaciones no puede estar en el pasado.'
    else if (d.fechaPublicacion && REGEX_FECHA.test(d.fechaPublicacion) && d.fechaCierre < d.fechaPublicacion) {
      e.fechaCierre = 'El cierre de postulaciones no puede ser anterior a la publicación.'
    }
  }
  if (!Number.isInteger(Number(d.cupos)) || Number(d.cupos) < 1) e.cupos = 'Los cupos deben ser un número entero mayor a 0.'
  if (texto(d.descripcion).length < 20) e.descripcion = 'Describe la oferta (mínimo 20 caracteres).'
  if (texto(d.funciones).length < 10) e.funciones = 'Indica las funciones principales (mínimo 10 caracteres).'
  if (texto(d.requisitos).length < 10) e.requisitos = 'Indica los requisitos (mínimo 10 caracteres).'
  if (texto(d.beneficios).length < 5) e.beneficios = 'Indica los beneficios (mínimo 5 caracteres).'
  const min = Number(d.sueldoMin)
  const max = Number(d.sueldoMax)
  if (!Number.isInteger(min) || min <= 0) e.sueldoMin = 'Indica el sueldo mínimo en pesos (número entero).'
  if (!Number.isInteger(max) || max <= 0) e.sueldoMax = 'Indica el sueldo máximo en pesos (número entero).'
  else if (Number.isInteger(min) && max < min) e.sueldoMax = 'El sueldo máximo no puede ser menor que el mínimo.'
  return e
}

export function validarSolicitud(d) {
  const e = {}
  if (!d.postulanteId) e.postulanteId = 'Selecciona un postulante.'
  if (texto(d.cargo).length < 3) e.cargo = 'Indica el cargo de la solicitud.'
  if (!FAMILIAS_CARGO.includes(d.familiaCargo)) e.familiaCargo = 'Selecciona la familia de cargo.'
  if (!d.evaluadorId) e.evaluadorId = 'Asigna un profesional evaluador.'
  if (d.fechaLimite !== undefined && d.fechaLimite !== null && d.fechaLimite !== '') {
    if (!REGEX_FECHA.test(String(d.fechaLimite))) e.fechaLimite = 'Usa el formato AAAA-MM-DD.'
    else if (d.fechaLimite < (d.fechaMinima ?? hoyChile())) e.fechaLimite = 'El plazo no puede quedar en el pasado.'
    else if (d.fechaLimite > sumarDias(hoyChile(), 90)) e.fechaLimite = 'El plazo no puede superar 90 días.'
  }
  return e
}

export function validarEntrevista(d, { hoy = hoyChile() } = {}) {
  const e = {}
  if (!REGEX_FECHA.test(String(d.fecha ?? ''))) e.fecha = 'Indica la fecha de la entrevista (AAAA-MM-DD).'
  else if (d.fecha < hoy) e.fecha = 'La entrevista no puede agendarse en una fecha pasada.'
  else if (d.fecha > sumarDias(hoy, 120)) e.fecha = 'Agenda la entrevista dentro de los próximos 120 días.'
  if (!REGEX_HORA.test(String(d.hora ?? ''))) e.hora = 'Indica la hora de la entrevista (HH:MM).'
  else {
    const [h, m] = String(d.hora).split(':').map(Number)
    if (h > 23 || m > 59) e.hora = 'La hora no es válida.'
    else if (h < 8 || h > 19) e.hora = 'Agenda entre las 08:00 y las 19:59 (horario laboral).'
  }
  if (d.duracionMin !== undefined && d.duracionMin !== null && d.duracionMin !== '') {
    const duracion = Number(d.duracionMin)
    if (!Number.isInteger(duracion) || duracion < 15 || duracion > 180) e.duracionMin = 'La duración debe estar entre 15 y 180 minutos.'
  }
  return e
}

export function validarInforme(d) {
  const e = {}
  if (!REGEX_FECHA.test(String(d.fecha ?? ''))) e.fecha = 'Indica la fecha de la evaluación.'
  if (!CATEGORIAS.includes(d.categoria)) e.categoria = 'Selecciona la categoría del evaluado.'
  if (texto(d.conclusion).length < 10) e.conclusion = 'Escribe la conclusión general (mínimo 10 caracteres).'
  const competencias = Array.isArray(d.competencias) ? d.competencias : []
  const incompleta = !competencias.length || competencias.some((c) =>
    texto(c.criterio).length < 5 || texto(c.fortalezas).length < 5 || texto(c.oportunidades).length < 5)
  if (incompleta) e.competencias = 'Completa criterio, fortalezas y oportunidades de cada competencia.'
  return e
}

export function validarUsuario(d, { edicion = false } = {}) {
  const e = {}
  if (texto(d.nombre).length < 3) e.nombre = 'Ingresa el nombre completo (mínimo 3 caracteres).'
  if (!REGEX_CORREO.test(texto(d.correo))) e.correo = 'Ingresa un correo válido.'
  else if (!esCorreoCorporativo(d.correo)) e.correo = `Las cuentas internas deben usar el dominio corporativo @${DOMINIO_CORPORATIVO}.`
  if (!ROLES.includes(d.rol)) e.rol = 'Selecciona un rol válido.'
  if (!edicion && String(d.password ?? '').length < 8) e.password = 'La contraseña inicial debe tener al menos 8 caracteres.'
  if (edicion && d.password && String(d.password).length < 8) e.password = 'La nueva contraseña debe tener al menos 8 caracteres.'
  return e
}

export function estadoGeneral(etapa) {
  return ESTADO_GENERAL[etapa] ?? 'Pendiente'
}

// Nombre de carpeta seguro: sin tildes ni símbolos ("Catalina Fuentes" -> "Catalina_Fuentes").
export function slugNombre(nombre) {
  return String(nombre ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'Postulante'
}
