// Backend simulado en memoria para las pruebas funcionales del frontend.
// Responde las mismas rutas y formas JSON que la API real (backend/src/routes), sin red.

const ETAPA_GENERAL = {
  'Evaluación recibida': 'Pendiente', 'Entrevista agendada': 'En proceso', 'Entrevista realizada': 'En proceso', 'Informe enviado': 'Finalizada',
}

export const USUARIOS = {
  analista: { id: 'u-analista', nombre: 'Ana Analista', correo: 'analista@aquachile.cl', rol: 'analista' },
  evaluador: { id: 'u-evaluador', nombre: 'Eva Evaluadora', correo: 'evaluador@aquachile.cl', rol: 'evaluador' },
  jefatura: { id: 'u-jefatura', nombre: 'Jorge Jefatura', correo: 'jefatura@aquachile.cl', rol: 'jefatura' },
}
export const CLAVE = 'clave-de-prueba'
const MANANA = new Date(Date.now() + 86400000).toLocaleDateString('en-CA')

// Se clona como JSON, igual que una respuesta HTTP real: la app nunca comparte objetos con el "servidor".
const respuesta = (status, cuerpo) => ({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(JSON.stringify(cuerpo)) })
const error = (status, mensaje, detalles) => respuesta(status, { codigo: 'ERROR', mensaje, ...(detalles ? { detalles } : {}) })

export function crearBackendFalso({ sesion = null } = {}) {
  let usuario = sesion ? USUARIOS[sesion] : null
  let secuencia = 100
  const nuevoId = (prefijo) => `${prefijo}-${++secuencia}`

  const ofertas = [
    { id: 'o-calidad', cargo: 'Analista de Calidad', familiaCargo: 'Profesional B C', ubicacion: 'Planta Calbuco', modalidad: 'Presencial', fechaPublicacion: '2026-11-20', cupos: 2, descripcion: 'Asegurar la calidad del producto en línea de proceso.', funciones: 'Muestreo y HACCP.', requisitos: 'Ingeniería en Alimentos.', beneficios: 'Casino y bus.', sueldoMin: 1100000, sueldoMax: 1400000, publicada: true, totalPostulaciones: 1, estado: 'Publicada', fechaCierre: '2099-12-31', vacantes: 2 },
    { id: 'o-datos', cargo: 'Analista de Datos', familiaCargo: 'Profesional A', ubicacion: 'Oficina Central', modalidad: 'Híbrida', fechaPublicacion: '2026-11-18', cupos: 1, descripcion: 'Tableros de producción para la gerencia.', funciones: 'Power BI y SQL.', requisitos: 'Ingeniería Civil Industrial.', beneficios: 'Modalidad híbrida.', sueldoMin: 1600000, sueldoMax: 2000000, publicada: true, totalPostulaciones: 0, estado: 'Publicada', fechaCierre: null, vacantes: 1 },
    { id: 'o-borrador', cargo: 'Ejecutivo de Clientes', familiaCargo: 'Profesional B C', ubicacion: 'Oficina Central', modalidad: 'Remota', fechaPublicacion: null, cupos: 1, descripcion: 'Borrador de oferta.', funciones: 'Atender clientes.', requisitos: 'Inglés avanzado.', beneficios: 'Remoto.', sueldoMin: 900000, sueldoMax: 1100000, publicada: false, totalPostulaciones: 0, estado: 'Borrador', fechaCierre: null, vacantes: 1 },
  ]
  const postulantes = [
    { id: 'p-francisca', rut: '15.678.901-1', nombre: 'Francisca Lagos', correo: 'francisca@ejemplo.cl', telefono: '+56 9 5432 1098', cargo: 'Analista de Calidad', familiaCargo: 'Profesional B C', origen: 'Externo', ubicacion: 'Planta Calbuco', referido: false, cv: 'CV_Francisca.pdf', fechaPostulacion: '2026-11-25' },
    { id: 'p-diego', rut: '16.789.234-5', nombre: 'Diego Muñoz', correo: 'diego@ejemplo.cl', telefono: '+56 9 6123 4502', cargo: 'Técnico en Mantención', familiaCargo: 'Técnico A', origen: 'Interno', ubicacion: 'Planta Pargua', referido: false, cv: 'CV_Diego.pdf', fechaPostulacion: '2026-11-10' },
  ]
  const postulaciones = [
    { id: 'pa-francisca', estado: 'Recibida', mensaje: '', fecha: '2026-11-25T12:00:00.000Z', oferta: { id: 'o-calidad', cargo: 'Analista de Calidad', familiaCargo: 'Profesional B C', ubicacion: 'Planta Calbuco' }, postulante: { id: 'p-francisca', nombre: 'Francisca Lagos', rut: '15.678.901-1', correo: 'francisca@ejemplo.cl', telefono: '+56 9 5432 1098', origen: 'Externo' }, cv: { carpeta: 'Francisca_Lagos_pa-francisca', nombreOriginal: 'CV_Francisca.pdf', tipo: 'application/pdf', tamano: 20480 }, solicitudId: null, tieneAnalisisIa: false, analisisIa: [], archivos: [{ id: 'a-1', tipo: 'CV' }] },
  ]
  const solicitudes = [
    { id: 's-diego', postulanteId: 'p-diego', postulacionId: null, candidato: { nombre: 'Diego Muñoz', rut: '16.789.234-5' }, cargo: 'Técnico en Mantención', familiaCargo: 'Técnico A', analistaId: 'u-analista', analista: 'Ana Analista', analistaCorreo: 'analista@ejemplo.cl', evaluadorId: 'u-evaluador', evaluador: 'Eva Evaluadora', etapa: 'Evaluación recibida', observaciones: 'Coordinar fuera de turno.', fechaSolicitud: '2026-11-20', entrevista: null, informe: null, fechaEnvio: null, informeRecibido: false, fechaLimite: '2026-11-30', atrasada: true, diasRestantes: -5, reserva: null },
  ]
  const bitacora = [{ id: 'b-1', solicitudId: 's-diego', tipo: 'Cambio de estado', texto: 'Solicitud creada y asignada a Eva Evaluadora.', autor: 'Ana Analista', fecha: '2026-11-20T12:00:00.000Z' }]
  const archivos = [{ id: 'a-cv', solicitudId: 's-diego', tipo: 'CV', nombre: 'CV_Diego.pdf', carpeta: 'Diego_Munoz_s-diego', tipoMime: 'application/pdf', tamano: 20480, subidoPor: null, fecha: '2026-11-20T12:00:00.000Z' }]
  const notificaciones = [
    { id: 'n-1', evento: 'Asignación de evaluación', destinatario: 'evaluador@aquachile.cl', enviadoA: 'aquadata26@gmail.com', asunto: '[Prueba] Nueva evaluación asignada', estado: 'Enviado', proveedorId: 'abcdef123456', error: null, solicitudId: 's-diego', fecha: '2026-11-20T12:00:00.000Z' },
    { id: 'n-2', evento: 'Confirmación de postulación', destinatario: 'francisca@ejemplo.cl', enviadoA: 'aquadata26@gmail.com', asunto: '[Prueba] Recibimos tu postulación', estado: 'Error', proveedorId: null, error: 'You can only send testing emails', solicitudId: null, fecha: '2026-11-25T12:00:00.000Z' },
  ]
  let notas = { texto: '', actualizadas: null }
  const anotar = (solicitudId, tipo, texto) => bitacora.unshift({ id: nuevoId('b'), solicitudId, tipo, texto, autor: usuario?.nombre ?? 'Sistema', fecha: new Date().toISOString() })

  const conEstado = (s) => ({ ...s, estadoGeneral: ETAPA_GENERAL[s.etapa] })
  const leer = (opciones) => (opciones?.body && typeof opciones.body === 'string' ? JSON.parse(opciones.body) : {})

  const rutas = [
    ['GET', /^\/auth\/me$/, () => (usuario ? respuesta(200, { usuario }) : error(401, 'Debes iniciar sesión.'))],
    ['POST', /^\/auth\/login$/, (_m, cuerpo) => {
      const encontrado = Object.values(USUARIOS).find((u) => u.correo === cuerpo.correo)
      if (!encontrado || cuerpo.password !== CLAVE) return error(401, 'Correo o contraseña incorrectos.')
      usuario = encontrado
      return respuesta(200, { usuario, token: 'jwt-de-prueba' })
    }],
    ['POST', /^\/auth\/logout$/, () => { usuario = null; return respuesta(204, null) }],
    ['POST', /^\/auth\/entra\/autorizar$/, (_m, c) => {
      const encontrado = Object.values(USUARIOS).find((u) => u.correo === c.correo)
      if (!encontrado || c.password !== CLAVE) return error(401, 'No pudimos verificar tu cuenta corporativa.')
      return respuesta(200, { idToken: `id-token-${encontrado.id}` })
    }],
    ['POST', /^\/auth\/entra\/callback$/, (_m, c) => {
      usuario = Object.values(USUARIOS).find((u) => c.idToken === `id-token-${u.id}`)
      return respuesta(200, { usuario, metodo: 'entra-id-simulado' })
    }],

    ['GET', /^\/public\/ofertas(\?.*)?$/, (m) => {
      const q = new URLSearchParams(m[1]?.slice(1) ?? '')
      const texto = (q.get('q') ?? '').toLowerCase()
      return respuesta(200, ofertas.filter((o) => o.publicada &&
        (!texto || o.cargo.toLowerCase().includes(texto)) &&
        (!q.get('familia') || o.familiaCargo === q.get('familia')) &&
        (!q.get('modalidad') || o.modalidad === q.get('modalidad'))))
    }],
    ['GET', /^\/public\/ofertas\/([^/]+)$/, (m) => {
      const oferta = ofertas.find((o) => o.id === m[1] && o.publicada)
      return oferta ? respuesta(200, oferta) : error(404, 'La oferta no existe o ya no está publicada.')
    }],
    ['POST', /^\/public\/ofertas\/([^/]+)\/postulaciones$/, (m, _c, opciones) => {
      const datos = opciones.body
      if (datos.get('rut') === '11.111.111-1') return error(409, 'Ya existe una postulación con este RUT para esta oferta.', { rut: 'Ya postulaste.' })
      const id = nuevoId('pa')
      const oferta = ofertas.find((o) => o.id === m[1])
      postulaciones.unshift({ id, estado: 'Recibida', fecha: new Date().toISOString(), oferta, postulante: { id: nuevoId('p'), nombre: datos.get('nombre'), rut: datos.get('rut'), correo: datos.get('correo') }, cv: { carpeta: `X_${id}`, nombreOriginal: datos.get('cv').name, tamano: datos.get('cv').size }, analisisIa: [] })
      return respuesta(201, { folio: id, mensaje: 'Recibimos tu postulación.' })
    }],

    ['GET', /^\/usuarios\/directorio$/, () => respuesta(200, Object.values(USUARIOS).map(({ id, nombre, rol }) => ({ id, nombre, rol })))],
    ['GET', /^\/postulantes$/, () => (usuario.rol === 'jefatura' ? error(403, 'Prohibido') : respuesta(200, postulantes))],
    ['POST', /^\/postulantes$/, (_m, c) => { const p = { ...c, id: nuevoId('p'), cv: '' }; postulantes.unshift(p); return respuesta(201, p) }],
    ['PUT', /^\/postulantes\/([^/]+)$/, (m, c) => { const i = postulantes.findIndex((p) => p.id === m[1]); postulantes[i] = { ...postulantes[i], ...c }; return respuesta(200, postulantes[i]) }],

    ['GET', /^\/solicitudes$/, () => respuesta(200, solicitudes
      .filter((s) => usuario.rol !== 'evaluador' || s.evaluadorId === usuario.id)
      .map((s) => conEstado(usuario.rol === 'jefatura' ? { ...s, candidato: { nombre: s.candidato.nombre }, analistaCorreo: '' } : s)))],
    ['POST', /^\/solicitudes$/, (_m, c) => {
      const postulante = postulantes.find((p) => p.id === c.postulanteId) ?? postulaciones.find((p) => p.postulante.id === c.postulanteId)?.postulante
      const s = { id: nuevoId('s'), postulanteId: c.postulanteId, postulacionId: c.postulacionId ?? null, candidato: { nombre: postulante?.nombre ?? 'Postulante' }, cargo: c.cargo, familiaCargo: c.familiaCargo, analistaId: usuario.id, analista: usuario.nombre, analistaCorreo: usuario.correo, evaluadorId: c.evaluadorId, evaluador: 'Eva Evaluadora', etapa: 'Evaluación recibida', observaciones: c.observaciones, fechaSolicitud: '2026-11-29', entrevista: null, informe: null, fechaEnvio: null, informeRecibido: false, fechaLimite: c.fechaLimite ?? MANANA, atrasada: false, diasRestantes: 10, reserva: null }
      solicitudes.unshift(s)
      const postulacion = postulaciones.find((p) => p.id === c.postulacionId)
      if (postulacion) { postulacion.estado = 'Derivada a evaluación'; postulacion.solicitudId = s.id }
      return respuesta(201, conEstado(s))
    }],
    ['PUT', /^\/solicitudes\/([^/]+)$/, (m, c) => { const s = solicitudes.find((x) => x.id === m[1]); Object.assign(s, { cargo: c.cargo, familiaCargo: c.familiaCargo, evaluadorId: c.evaluadorId, observaciones: c.observaciones, fechaLimite: c.fechaLimite }); return respuesta(200, conEstado(s)) }],
    ['POST', /^\/solicitudes\/([^/]+)\/reserva$/, (m, c) => {
      const s = solicitudes.find((x) => x.id === m[1])
      if (c.hora === '12:12') return error(503, 'Google Calendar rechazó la operación: Backend Error.')
      s.reserva = { id: nuevoId('r'), fecha: c.fecha, hora: c.hora, duracionMin: c.duracionMin ?? 45, estado: 'Agendada', googleEventId: 'evento1', meetUrl: 'https://meet.google.com/abc-defg-hij', eventoUrl: 'https://calendar.google.com/event?eid=1', sincronizada: true, reprogramaciones: 0, invitados: [{ rol: 'Candidato/a', nombre: s.candidato.nombre, correo: 'aquadata26+candidato@gmail.com' }, { rol: 'Evaluador/a', nombre: s.evaluador, correo: 'aquadata26+evaluador@gmail.com' }], actualizadaEn: new Date().toISOString() }
      Object.assign(s, { entrevista: { fecha: c.fecha, hora: c.hora }, etapa: 'Entrevista agendada' })
      anotar(s.id, 'Agenda', `Entrevista agendada para el ${c.fecha} a las ${c.hora}.`)
      return respuesta(201, conEstado(s))
    }],
    ['PUT', /^\/solicitudes\/([^/]+)\/reserva$/, (m, c) => {
      const s = solicitudes.find((x) => x.id === m[1])
      Object.assign(s.reserva, { fecha: c.fecha, hora: c.hora, estado: 'Reprogramada', reprogramaciones: s.reserva.reprogramaciones + 1, actualizadaEn: new Date().toISOString() })
      s.entrevista = { fecha: c.fecha, hora: c.hora }
      return respuesta(200, conEstado(s))
    }],
    ['GET', /^\/solicitudes\/([^/]+)\/reserva\?sincronizar=true$/, (m) => {
      const s = solicitudes.find((x) => x.id === m[1])
      return respuesta(200, { reserva: s.reserva, google: { id: 'evento1' }, consistente: s.reserva.reprogramaciones === 0 })
    }],
    ['GET', /^\/solicitudes\/([^/]+)\/bitacora$/, (m) => respuesta(200, bitacora.filter((b) => b.solicitudId === m[1]))],
    ['POST', /^\/solicitudes\/([^/]+)\/bitacora$/, (m, c) => { anotar(m[1], 'Observación', c.texto); return respuesta(201, bitacora[0]) }],
    ['GET', /^\/solicitudes\/([^/]+)\/archivos$/, (m) => (usuario.rol === 'jefatura' ? error(403, 'Prohibido') : respuesta(200, { carpeta: 'Diego_Munoz_s-diego', archivos: archivos.filter((a) => a.solicitudId === m[1]) }))],
    ['POST', /^\/solicitudes\/([^/]+)\/archivos$/, (m, _c, opciones) => {
      const datos = opciones.body
      if (datos.get('archivo').name === 'rechazado.txt') return error(415, 'Solo se aceptan archivos PDF o de texto (.txt).', { archivo: 'Formato rechazado por el servidor.' })
      const a = { id: nuevoId('a'), solicitudId: m[1], tipo: datos.get('tipo'), nombre: 'Transcripcion_1.pdf', carpeta: 'Diego_Munoz_s-diego', tipoMime: 'application/pdf', tamano: 4096, subidoPor: usuario.nombre, fecha: new Date().toISOString() }
      archivos.push(a)
      return respuesta(201, a)
    }],
    ['GET', /^\/solicitudes\/([^/]+)\/notas$/, () => respuesta(200, notas)],
    ['PUT', /^\/solicitudes\/([^/]+)\/notas$/, (m, c) => {
      if (c.incluyeTranscripcion && !c.consentimiento) return error(400, 'Revisa los datos ingresados.', { consentimiento: 'La transcripción por voz requiere la autorización del candidato.' })
      notas = { texto: c.texto, actualizadas: new Date().toISOString() }
      if (!archivos.some((a) => a.tipo === 'Notas de entrevista')) archivos.push({ id: nuevoId('a'), solicitudId: m[1], tipo: 'Notas de entrevista', nombre: 'Notas_Entrevista.pdf', carpeta: 'Diego_Munoz_s-diego', tipoMime: 'application/pdf', tamano: 2048, fecha: notas.actualizadas })
      return respuesta(200, notas)
    }],
    ['GET', /^\/solicitudes\/([^/]+)\/notificaciones$/, (m) => respuesta(200, notificaciones.filter((n) => n.solicitudId === m[1]))],
    ['GET', /^\/notificaciones(\?estado=(.*))?$/, (m) => respuesta(200, {
      configuracion: { resend: true, modoPrueba: true },
      notificaciones: notificaciones.filter((n) => !m[2] || n.estado === decodeURIComponent(m[2])),
    })],
    ['GET', /^\/reservas(\?.*)?$/, () => respuesta(200, solicitudes.filter((s) => s.reserva).map((s) => ({ ...s.reserva, solicitudId: s.id, candidato: s.candidato.nombre, cargo: s.cargo, evaluador: s.evaluador })))],
    ['GET', /^\/dashboard(\?.*)?$/, (m) => {
      const q = new URLSearchParams(m[1]?.slice(1) ?? '')
      const lista = solicitudes.filter((s) => !q.get('evaluadorId') || s.evaluadorId === q.get('evaluadorId'))
      const contar = (g) => lista.filter((s) => ETAPA_GENERAL[s.etapa] === g).length
      return respuesta(200, {
        resumen: { postulaciones: postulaciones.length, postulacionesUltimaSemana: 1, pendientes: contar('Pendiente'), entrevistasAgendadas: lista.filter((s) => s.etapa === 'Entrevista agendada').length, enCurso: contar('En proceso'), finalizadas: contar('Finalizada'), atrasadas: lista.filter((s) => s.atrasada).length, vencenEn3Dias: 0 },
        solicitudes: { total: lista.length, porEstadoGeneral: { Pendiente: contar('Pendiente'), 'En proceso': contar('En proceso'), Finalizada: contar('Finalizada') }, resultados: [{ resultado: 'Recomendado', total: 2 }], diasPromedioHastaInforme: 6.5 },
        porEvaluador: lista.length ? [{ id: 'u-evaluador', nombre: 'Eva Evaluadora', pendientes: contar('Pendiente'), enProceso: contar('En proceso'), finalizadas: contar('Finalizada'), atrasadas: lista.filter((s) => s.atrasada).length, entrevistasProximas: 0, carga: lista.length }] : [],
        atrasadas: lista.filter((s) => s.atrasada).map((s) => ({ id: s.id, candidato: s.candidato.nombre, cargo: s.cargo, evaluador: s.evaluador, estadoGeneral: ETAPA_GENERAL[s.etapa], diasAtraso: 5 })),
        proximasEntrevistas: lista.filter((s) => s.reserva).map((s) => ({ id: s.id, candidato: s.candidato.nombre, cargo: s.cargo, evaluador: s.evaluador, fecha: s.reserva.fecha, hora: s.reserva.hora, conMeet: true })),
        notificaciones: { enviados: 1, errores: 1, omitidos: 0 },
        ofertas: { publicadas: 2, cerradas: 0, cupos: 3 },
        postulacionesPorOferta: [{ cargo: 'Analista de Calidad', total: 1 }],
      })
    }],
    ['PATCH', /^\/solicitudes\/([^/]+)\/etapa$/, (m) => { const s = solicitudes.find((x) => x.id === m[1]); s.etapa = 'Entrevista realizada'; if (s.informe) s.informe.informeEnviado = false; if (s.reserva) s.reserva.estado = 'Realizada'; return respuesta(200, conEstado(s)) }],
    ['PUT', /^\/solicitudes\/([^/]+)\/informe$/, (m, c) => {
      const s = solicitudes.find((x) => x.id === m[1])
      const { enviar, ...informe } = c
      s.informe = { ...informe, informeEnviado: !!enviar }
      if (enviar) { s.etapa = 'Informe enviado'; s.fechaEnvio = '2026-11-29'; s.atrasada = false; s.diasRestantes = null }
      return respuesta(200, conEstado(s))
    }],
    ['PATCH', /^\/solicitudes\/([^/]+)\/recibido$/, (m) => { const s = solicitudes.find((x) => x.id === m[1]); s.informeRecibido = true; return respuesta(200, conEstado(s)) }],

    ['GET', /^\/ofertas$/, () => respuesta(200, ofertas)],
    ['POST', /^\/ofertas$/, (_m, c) => { const o = { ...c, id: nuevoId('o'), totalPostulaciones: 0, fechaPublicacion: c.publicada ? '2026-11-29' : c.fechaPublicacion, estado: c.publicada ? 'Publicada' : 'Borrador' }; ofertas.unshift(o); return respuesta(201, o) }],
    ['PATCH', /^\/ofertas\/([^/]+)\/cierre$/, (m, c) => { const o = ofertas.find((x) => x.id === m[1]); Object.assign(o, { estado: 'Cerrada', publicada: false, motivoCierre: c.motivo, fechaCierre: '2026-11-29' }); return respuesta(200, { ...o, postulantesNotificados: o.totalPostulaciones }) }],
    ['PUT', /^\/ofertas\/([^/]+)$/, (m, c) => { const o = ofertas.find((x) => x.id === m[1]); Object.assign(o, c); return respuesta(200, o) }],
    ['PATCH', /^\/ofertas\/([^/]+)\/publicacion$/, (m, c) => { const o = ofertas.find((x) => x.id === m[1]); o.publicada = c.publicada; o.fechaPublicacion ??= '2026-11-29'; o.estado = c.publicada ? 'Publicada' : 'Despublicada'; return respuesta(200, { ...o }) }],
    ['DELETE', /^\/ofertas\/([^/]+)$/, (m) => { ofertas.splice(ofertas.findIndex((x) => x.id === m[1]), 1); return respuesta(204, null) }],

    ['GET', /^\/postulaciones$/, () => respuesta(200, postulaciones.map(({ analisisIa, ...p }) => ({ ...p, tieneAnalisisIa: analisisIa.length > 0 })))],
    ['GET', /^\/postulaciones\/([^/]+)$/, (m) => { const p = postulaciones.find((x) => x.id === m[1]); return p ? respuesta(200, p) : error(404, 'No encontramos la postulación.') }],
    ['PATCH', /^\/postulaciones\/([^/]+)\/estado$/, (m, c) => { const p = postulaciones.find((x) => x.id === m[1]); p.estado = c.estado; return respuesta(200, p) }],
    ['POST', /^\/postulaciones\/([^/]+)\/analisis-ia$/, (m) => {
      const p = postulaciones.find((x) => x.id === m[1])
      const analisis = {
        id: nuevoId('ia'), modelo: 'gemini-2.5-flash', resumen: 'Tres años en control de calidad de salmón.', fortalezas: ['HACCP'], brechas: ['Sin Power BI'],
        preguntas: ['¿Cómo gestionas una no conformidad?'], criterios: [{ nombre: 'Experiencia relacionada con el cargo', peso: 40, cumplimiento: 90, evidencia: '3 años.' }],
        puntaje: 79, advertencias: 'Resultado orientativo generado por IA. Requiere revisión humana.', revisado: false, creadoEn: '2026-11-29T15:00:00.000Z',
      }
      p.analisisIa.unshift(analisis)
      p.estado = 'En revisión'
      return respuesta(201, analisis)
    }],
    ['PATCH', /^\/analisis-ia\/([^/]+)\/revision$/, (m, c) => {
      const analisis = postulaciones.flatMap((p) => p.analisisIa).find((a) => a.id === m[1])
      Object.assign(analisis, { revisado: true, revisadoPor: usuario.nombre, comentarioRevision: c.comentario })
      return respuesta(200, analisis)
    }],
  ]

  const fetch = async (url, opciones = {}) => {
    const ruta = String(url).replace(/^\/api/, '')
    const metodo = opciones.method ?? 'GET'
    for (const [verbo, patron, manejar] of rutas) {
      const m = ruta.match(patron)
      if (verbo === metodo && m) return manejar(m, leer(opciones), opciones)
    }
    return error(404, `Ruta no simulada: ${metodo} ${ruta}`)
  }

  return { fetch, ofertas, postulaciones, solicitudes, postulantes, bitacora, archivos, sesionActual: () => usuario }
}
