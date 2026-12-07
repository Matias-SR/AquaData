const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const REGEX_TELEFONO = /^(\+?56)?\s?9\s?\d{4}\s?\d{4}$/
export const DOMINIO_CORPORATIVO = 'aquachile.cl'
export const esCorreoCorporativo = (correo) => String(correo ?? '').trim().toLowerCase().endsWith(`@${DOMINIO_CORPORATIVO}`)

// Fecha local (AAAA-MM-DD) desplazada en días.
export function sumarDias(fechaIso, dias) {
  const [a, m, d] = fechaIso.split('-').map(Number)
  const f = new Date(a, m - 1, d + dias)
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
}
const hoy = () => sumarDias(new Date().toLocaleDateString('en-CA'), 0)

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

export function validarCandidato(d) {
  const e = {}
  if (!d.rut || !rutValido(d.rut)) e.rut = 'Ingresa un RUT válido, por ejemplo 12.345.678-9.'
  if (!d.nombre || d.nombre.trim().length < 3) e.nombre = 'Ingresa el nombre completo (mínimo 3 caracteres).'
  if (!d.correo || !REGEX_CORREO.test(d.correo.trim())) e.correo = 'Ingresa un correo válido, por ejemplo nombre@correo.cl.'
  if (!d.telefono || !REGEX_TELEFONO.test(d.telefono.trim())) e.telefono = 'Usa un celular chileno, por ejemplo +56 9 1234 5678.'
  if (!d.cargo || d.cargo.trim().length < 3) e.cargo = 'Indica el cargo al que postula.'
  if (!d.familiaCargo) e.familiaCargo = 'Selecciona la familia de cargo.'
  if (!d.ubicacion) e.ubicacion = 'Selecciona la ubicación.'
  if (!d.origen) e.origen = 'Indica si el postulante es interno o externo.'
  return e
}

export const ROLES_USUARIO = ['analista', 'evaluador', 'jefatura']

// Al editar un usuario no se cambia la contraseña, por eso solo se exige al crear.
export function validarUsuario(d, { edicion = false } = {}) {
  const e = {}
  if (!d.nombre || d.nombre.trim().length < 3) e.nombre = 'Ingresa el nombre completo (mínimo 3 caracteres).'
  if (!d.correo || !REGEX_CORREO.test(d.correo.trim())) e.correo = 'Ingresa un correo válido, por ejemplo nombre@aquachile.cl.'
  else if (!esCorreoCorporativo(d.correo)) e.correo = `Las cuentas internas deben usar el dominio @${DOMINIO_CORPORATIVO}.`
  if (!ROLES_USUARIO.includes(d.rol)) e.rol = 'Selecciona el rol del usuario.'
  if (!edicion && (!d.password || d.password.length < 8)) e.password = 'La contraseña inicial debe tener al menos 8 caracteres.'
  return e
}

export function validarSolicitud(d) {
  const e = {}
  if (!d.candidatoId) e.candidatoId = 'Selecciona un postulante.'
  if (!d.cargo || d.cargo.trim().length < 3) e.cargo = 'Indica el cargo de la solicitud.'
  if (!d.familiaCargo) e.familiaCargo = 'Selecciona la familia de cargo.'
  if (!d.responsableId) e.responsable = 'Asigna un profesional evaluador.'
  if (d.fechaLimite && d.fechaLimite !== d.fechaLimiteOriginal) {
    if (d.fechaLimite < hoy()) e.fechaLimite = 'El plazo no puede quedar en el pasado.'
    else if (d.fechaLimite > sumarDias(hoy(), 90)) e.fechaLimite = 'El plazo no puede superar 90 días.'
  }
  return e
}

// Mismas reglas que el backend: fecha desde hoy y hasta 120 días, horario laboral y duración razonable.
export function validarEntrevista(d) {
  const e = {}
  if (!d.fecha) e.fecha = 'Indica la fecha de la entrevista.'
  else if (d.fecha < hoy()) e.fecha = 'La entrevista no puede agendarse en una fecha pasada.'
  else if (d.fecha > sumarDias(hoy(), 120)) e.fecha = 'Agenda la entrevista dentro de los próximos 120 días.'
  if (!d.hora) e.hora = 'Indica la hora de la entrevista.'
  else {
    const h = Number(String(d.hora).split(':')[0])
    if (h < 8 || h > 19) e.hora = 'Agenda entre las 08:00 y las 19:59 (horario laboral).'
  }
  if (d.duracionMin !== undefined && d.duracionMin !== '') {
    const duracion = Number(d.duracionMin)
    if (!Number.isInteger(duracion) || duracion < 15 || duracion > 180) e.duracionMin = 'La duración debe estar entre 15 y 180 minutos.'
  }
  return e
}

export function validarObservacion(texto) {
  const largo = String(texto ?? '').trim().length
  if (largo < 5) return 'Escribe una observación de al menos 5 caracteres.'
  if (largo > 1000) return 'La observación no puede superar 1000 caracteres.'
  return null
}

export const DOCUMENTO_TAMANO_MAXIMO = 5 * 1024 * 1024
export function validarDocumento(archivo) {
  if (!archivo) return 'Adjunta el archivo (PDF o TXT).'
  const pdf = archivo.type === 'application/pdf' && /\.pdf$/i.test(archivo.name)
  const txt = /^text\/plain/.test(archivo.type) && /\.txt$/i.test(archivo.name)
  if (!pdf && !txt) return 'Solo se aceptan archivos PDF o de texto (.txt).'
  if (archivo.size > DOCUMENTO_TAMANO_MAXIMO) return 'El archivo supera el tamaño máximo de 5 MB.'
  return null
}

export function validarInforme(d, fechaSolicitud) {
  const e = {}
  if (!d.fecha) e.fecha = 'Indica la fecha de la evaluación.'
  else if (fechaSolicitud && d.fecha < fechaSolicitud) e.fecha = 'La fecha no puede ser anterior a la solicitud.'
  if (!d.categoria) e.categoria = 'Selecciona la categoría del evaluado.'
  if (!d.conclusion || d.conclusion.trim().length < 10) e.conclusion = 'Escribe la conclusión general (mínimo 10 caracteres).'
  const faltantes = d.competencias.some((c) =>
    (c.criterio ?? '').trim().length < 5 ||
    (c.fortalezas ?? '').trim().length < 5 ||
    (c.oportunidades ?? '').trim().length < 5
  )
  if (faltantes) e.competencias = 'Completa criterio, fortalezas y oportunidades de cada competencia (mínimo 5 caracteres).'
  return e
}

// ---------- EA3: ofertas y postulación pública ----------
const MODALIDADES_VALIDAS = ['Presencial', 'Híbrida', 'Remota']
export const CV_TAMANO_MAXIMO = 5 * 1024 * 1024

export function validarOferta(d) {
  const e = {}
  const largo = (v) => String(v ?? '').trim().length
  if (largo(d.cargo) < 3) e.cargo = 'Indica el cargo de la oferta (mínimo 3 caracteres).'
  if (!d.familiaCargo) e.familiaCargo = 'Selecciona la familia de cargo.'
  if (!d.ubicacion) e.ubicacion = 'Selecciona la ubicación.'
  if (!MODALIDADES_VALIDAS.includes(d.modalidad)) e.modalidad = 'Selecciona la modalidad.'
  if (!Number.isInteger(Number(d.cupos)) || Number(d.cupos) < 1) e.cupos = 'Ingresa un número de cupos mayor a 0.'
  if (largo(d.descripcion) < 20) e.descripcion = 'Describe la oferta (mínimo 20 caracteres).'
  if (largo(d.funciones) < 10) e.funciones = 'Indica las funciones principales (mínimo 10 caracteres).'
  if (largo(d.requisitos) < 10) e.requisitos = 'Indica los requisitos (mínimo 10 caracteres).'
  if (largo(d.beneficios) < 5) e.beneficios = 'Indica los beneficios (mínimo 5 caracteres).'
  const min = Number(d.sueldoMin)
  const max = Number(d.sueldoMax)
  if (!d.sueldoMin || !Number.isInteger(min) || min <= 0) e.sueldoMin = 'Ingresa el sueldo mínimo en pesos.'
  if (!d.sueldoMax || !Number.isInteger(max) || max <= 0) e.sueldoMax = 'Ingresa el sueldo máximo en pesos.'
  else if (!e.sueldoMin && max < min) e.sueldoMax = 'El sueldo máximo no puede ser menor que el mínimo.'
  if (d.fechaCierre && d.fechaCierre !== d.fechaCierreOriginal) {
    if (d.fechaCierre < hoy()) e.fechaCierre = 'El cierre de postulaciones no puede estar en el pasado.'
    else if (d.fechaPublicacion && d.fechaCierre < d.fechaPublicacion) e.fechaCierre = 'El cierre no puede ser anterior a la publicación.'
  }
  return e
}

export function validarArchivoCv(archivo) {
  if (!archivo) return 'Adjunta tu CV en formato PDF.'
  const esPdf = archivo.type === 'application/pdf' && /\.pdf$/i.test(archivo.name)
  if (!esPdf) return 'El CV debe ser un archivo PDF.'
  if (archivo.size > CV_TAMANO_MAXIMO) return 'El CV supera el tamaño máximo de 5 MB.'
  return null
}

export function validarPostulacion(d) {
  const e = {}
  if (!d.rut || !rutValido(d.rut)) e.rut = 'Ingresa un RUT válido, por ejemplo 12.345.678-9.'
  if (!d.nombre || d.nombre.trim().length < 3) e.nombre = 'Ingresa tu nombre completo.'
  if (!d.correo || !REGEX_CORREO.test(d.correo.trim())) e.correo = 'Ingresa un correo válido, por ejemplo nombre@correo.cl.'
  if (!d.telefono || !REGEX_TELEFONO.test(d.telefono.trim())) e.telefono = 'Usa un celular chileno, por ejemplo +56 9 1234 5678.'
  const errorCv = validarArchivoCv(d.cv)
  if (errorCv) e.cv = errorCv
  if (!d.consentimiento) e.consentimiento = 'Debes aceptar el uso de tus datos para postular.'
  return e
}
