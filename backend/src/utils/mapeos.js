import { estadoGeneral } from './validaciones.js'

// Convierte filas de PostgreSQL (snake_case) en los objetos JSON que entrega la API (camelCase).

const fecha = (valor) => {
  if (!valor) return null
  if (valor instanceof Date) return valor.toISOString().slice(0, 10)
  return String(valor).slice(0, 10)
}
const fechaHora = (valor) => (valor ? new Date(valor).toISOString() : null)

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
  }
  if (publica) return oferta
  return {
    ...oferta,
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
