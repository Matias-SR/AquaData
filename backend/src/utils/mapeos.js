import { estadoGeneral, hoyChile } from './validaciones.js'

// Convierte filas de PostgreSQL (snake_case) en los objetos JSON que entrega la API (camelCase).

export const fecha = (valor) => {
  if (!valor) return null
  if (valor instanceof Date) return valor.toISOString().slice(0, 10)
  return String(valor).slice(0, 10)
}
const fechaHora = (valor) => (valor ? new Date(valor).toISOString() : null)

// Borrador → Publicada ⇄ Despublicada → Cerrada (final).
export function estadoOferta(row) {
  if (row.cerrada) return 'Cerrada'
  if (row.publicada) return 'Publicada'
  return row.fecha_publicacion ? 'Despublicada' : 'Borrador'
}

export function mapOferta(row, { publica = false } = {}) {
  const oferta = {
    id: row.id,
    cargo: row.cargo,
    familiaCargo: row.familia_cargo,
    ubicacion: row.ubicacion,
    modalidad: row.modalidad,
    fechaPublicacion: fecha(row.fecha_publicacion),
    cupos: row.cupos,
    descripcion: row.descripcion,
    funciones: row.funciones,
    requisitos: row.requisitos,
    beneficios: row.beneficios,
    sueldoMin: row.sueldo_min,
    sueldoMax: row.sueldo_max,
    fechaCierre: fecha(row.fecha_cierre),
    vacantes: row.cupos,
  }
  if (publica) return oferta
  return {
    ...oferta,
    estado: estadoOferta(row),
    motivoCierre: row.motivo_cierre ?? null,
    cerradaEn: fechaHora(row.cerrada_en),
    publicada: row.publicada,
    totalPostulaciones: Number(row.total_postulaciones ?? 0),
    creadaEn: fechaHora(row.created_at),
    actualizadaEn: fechaHora(row.updated_at),
  }
}

// Jefatura no recibe datos de contacto ni RUT (mínimo privilegio).
export function mapPostulante(row) {
  return {
    id: row.id,
    rut: row.rut ?? '',
    nombre: row.nombre_completo ?? '',
    correo: row.correo ?? '',
    telefono: row.telefono ?? '',
    cargo: row.cargo ?? '',
    familiaCargo: row.familia_cargo ?? '',
    origen: row.origen ?? '',
    ubicacion: row.ubicacion ?? '',
    referido: !!row.referido,
    cv: row.cv_nombre_archivo ?? '',
    driveFolderUrl: row.drive_folder_url ?? null,
    cvDriveUrl: row.cv_drive_url ?? null,
    fechaPostulacion: fecha(row.fecha_postulacion ?? row.created_at),
  }
}

export function mapInforme(row) {
  if (!row?.evaluacion_id) return null
  return {
    fecha: fecha(row.fecha_evaluacion),
    categoria: row.resultado ?? '',
    conclusion: row.conclusion ?? '',
    observaciones: row.evaluacion_observaciones ?? '',
    competencias: Array.isArray(row.competencias) ? row.competencias : [],
    informeEnviado: !!row.informe_enviado,
  }
}

// Plazo comprometido: una solicitud sin informe enviado cuyo plazo ya pasó está atrasada.
function plazo(row) {
  const limite = fecha(row.fecha_limite)
  if (!limite) return { atrasada: false, diasRestantes: null }
  const [a, m, d] = limite.split('-').map(Number)
  const [ha, hm, hd] = hoyChile().split('-').map(Number)
  const dias = Math.round((Date.UTC(a, m - 1, d) - Date.UTC(ha, hm - 1, hd)) / 86_400_000)
  const finalizada = row.estado === 'Informe enviado'
  return { atrasada: !finalizada && dias < 0, diasRestantes: finalizada ? null : dias }
}

// Reserva vigente de la entrevista (Google Calendar + Meet), si existe.
export function mapReserva(row) {
  if (!row.reserva_id) return null
  return mapReservaFila({
    id: row.reserva_id, fecha: row.reserva_fecha, hora: row.reserva_hora, duracion_min: row.reserva_duracion,
    estado: row.reserva_estado, google_event_id: row.reserva_google_id, meet_url: row.reserva_meet_url,
    evento_url: row.reserva_evento_url, sincronizada: row.reserva_sincronizada, reprogramaciones: row.reserva_reprogramaciones,
    invitados: row.reserva_invitados, updated_at: row.reserva_actualizada,
  })
}

export function mapReservaFila(r) {
  return {
    id: r.id,
    fecha: fecha(r.fecha),
    hora: r.hora ? String(r.hora).slice(0, 5) : '',
    duracionMin: r.duracion_min,
    estado: r.estado,
    googleEventId: r.google_event_id ?? null,
    meetUrl: r.meet_url ?? null,
    eventoUrl: r.evento_url ?? null,
    sincronizada: !!r.sincronizada,
    reprogramaciones: r.reprogramaciones ?? 0,
    invitados: (Array.isArray(r.invitados) ? r.invitados : []).map((i) => ({ rol: i.rol, nombre: i.nombre, correo: i.correo })),
    actualizadaEn: fechaHora(r.updated_at),
    ...(r.solicitud_id ? { solicitudId: r.solicitud_id } : {}),
    ...(r.candidato_nombre ? { candidato: r.candidato_nombre, cargo: r.cargo, evaluador: r.evaluador_nombre } : {}),
  }
}

export function mapArchivo(row) {
  return {
    id: row.id,
    tipo: row.tipo,
    nombre: row.nombre,
    carpeta: row.carpeta,
    tipoMime: row.tipo_mime,
    tamano: row.tamano,
    subidoPor: row.subido_por_nombre ?? null,
    fecha: fechaHora(row.updated_at ?? row.created_at),
  }
}

export function mapBitacora(row) {
  return { id: row.id, tipo: row.tipo, texto: row.texto, autor: row.autor_nombre ?? 'Sistema', fecha: fechaHora(row.created_at) }
}

export function mapNotificacion(row) {
  return {
    id: row.id,
    evento: row.evento,
    destinatario: row.destinatario,
    enviadoA: row.enviado_a ?? null,
    asunto: row.asunto,
    estado: row.estado,
    proveedorId: row.proveedor_id ?? null,
    error: row.error ?? null,
    solicitudId: row.solicitud_id ?? null,
    postulacionId: row.postulacion_id ?? null,
    fecha: fechaHora(row.created_at),
  }
}

export function mapSolicitud(row, { conContacto = true } = {}) {
  const entrevista = row.fecha_entrevista
    ? { fecha: fecha(row.fecha_entrevista), hora: row.hora_entrevista ? String(row.hora_entrevista).slice(0, 5) : '' }
    : null
  const solicitud = {
    id: row.id,
    postulanteId: row.postulante_id,
    postulacionId: row.postulacion_id ?? null,
    candidato: { nombre: row.postulante_nombre ?? '' },
    cargo: row.cargo,
    familiaCargo: row.familia_cargo,
    analistaId: row.analista_id,
    analista: row.analista_nombre ?? 'Analista',
    analistaCorreo: conContacto ? row.analista_correo ?? '' : '',
    evaluadorId: row.evaluador_id,
    evaluador: row.evaluador_nombre ?? 'Evaluador asignado',
    etapa: row.estado,
    estadoGeneral: estadoGeneral(row.estado),
    observaciones: row.observaciones ?? '',
    fechaSolicitud: fecha(row.created_at),
    entrevista,
    informe: mapInforme(row),
    fechaEnvio: fecha(row.fecha_envio),
    informeRecibido: !!row.informe_recibido,
    fechaLimite: fecha(row.fecha_limite),
    ...plazo(row),
    reserva: mapReserva(row),
  }
  if (conContacto) {
    solicitud.candidato = { ...solicitud.candidato, rut: row.postulante_rut ?? '', correo: row.postulante_correo ?? '' }
  }
  return solicitud
}

export function mapPostulacion(row) {
  return {
    id: row.id,
    estado: row.estado,
    mensaje: row.mensaje ?? '',
    fecha: fechaHora(row.created_at),
    oferta: { id: row.oferta_id, cargo: row.oferta_cargo, familiaCargo: row.oferta_familia, ubicacion: row.oferta_ubicacion },
    postulante: {
      id: row.postulante_id,
      nombre: row.postulante_nombre,
      rut: row.postulante_rut,
      correo: row.postulante_correo,
      telefono: row.postulante_telefono,
      origen: row.postulante_origen,
    },
    cv: { carpeta: row.cv_carpeta, nombreOriginal: row.cv_nombre_original, tipo: row.cv_tipo, tamano: row.cv_tamano },
    solicitudId: row.solicitud_id ?? null,
    tieneAnalisisIa: !!row.tiene_analisis,
  }
}

export function mapAnalisis(row) {
  return {
    id: row.id,
    postulacionId: row.postulacion_id,
    modelo: row.modelo,
    resumen: row.resumen,
    fortalezas: row.fortalezas ?? [],
    brechas: row.brechas ?? [],
    preguntas: row.preguntas ?? [],
    criterios: row.criterios ?? [],
    puntaje: row.puntaje,
    advertencias: row.advertencias ?? '',
    revisado: !!row.revisado,
    revisadoPor: row.revisado_por_nombre ?? null,
    revisadoEn: fechaHora(row.revisado_at),
    comentarioRevision: row.comentario_revision ?? '',
    creadoEn: fechaHora(row.created_at),
  }
}

export function mapUsuario(row) {
  return { id: row.id, nombre: row.nombre, correo: row.correo, rol: row.rol, activo: row.activo }
}
