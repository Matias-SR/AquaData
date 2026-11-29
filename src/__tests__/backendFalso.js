// Backend simulado en memoria para las pruebas funcionales del frontend.
// Responde las mismas rutas y formas JSON que la API real (backend/src/routes), sin red.

const ETAPA_GENERAL = {
  'Evaluación recibida': 'Pendiente', 'Entrevista agendada': 'En proceso', 'Entrevista realizada': 'En proceso', 'Informe enviado': 'Finalizada',
}

export const USUARIOS = {
  analista: { id: 'u-analista', nombre: 'Ana Analista', correo: 'analista@ejemplo.cl', rol: 'analista' },
  evaluador: { id: 'u-evaluador', nombre: 'Eva Evaluadora', correo: 'evaluador@ejemplo.cl', rol: 'evaluador' },
  jefatura: { id: 'u-jefatura', nombre: 'Jorge Jefatura', correo: 'jefatura@ejemplo.cl', rol: 'jefatura' },
}
export const CLAVE = 'clave-de-prueba'

// Se clona como JSON, igual que una respuesta HTTP real: la app nunca comparte objetos con el "servidor".
const respuesta = (status, cuerpo) => ({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(JSON.stringify(cuerpo)) })
const error = (status, mensaje, detalles) => respuesta(status, { codigo: 'ERROR', mensaje, ...(detalles ? { detalles } : {}) })

export function crearBackendFalso({ sesion = null } = {}) {
  let usuario = sesion ? USUARIOS[sesion] : null
  let secuencia = 100
  const nuevoId = (prefijo) => `${prefijo}-${++secuencia}`

  const ofertas = [
    { id: 'o-calidad', cargo: 'Analista de Calidad', familiaCargo: 'Profesional B C', ubicacion: 'Planta Calbuco', modalidad: 'Presencial', fechaPublicacion: '2026-11-20', cupos: 2, descripcion: 'Asegurar la calidad del producto en línea de proceso.', funciones: 'Muestreo y HACCP.', requisitos: 'Ingeniería en Alimentos.', beneficios: 'Casino y bus.', sueldoMin: 1100000, sueldoMax: 1400000, publicada: true, totalPostulaciones: 1 },
    { id: 'o-datos', cargo: 'Analista de Datos', familiaCargo: 'Profesional A', ubicacion: 'Oficina Central', modalidad: 'Híbrida', fechaPublicacion: '2026-11-18', cupos: 1, descripcion: 'Tableros de producción para la gerencia.', funciones: 'Power BI y SQL.', requisitos: 'Ingeniería Civil Industrial.', beneficios: 'Modalidad híbrida.', sueldoMin: 1600000, sueldoMax: 2000000, publicada: true, totalPostulaciones: 0 },
    { id: 'o-borrador', cargo: 'Ejecutivo de Clientes', familiaCargo: 'Profesional B C', ubicacion: 'Oficina Central', modalidad: 'Remota', fechaPublicacion: null, cupos: 1, descripcion: 'Borrador de oferta.', funciones: 'Atender clientes.', requisitos: 'Inglés avanzado.', beneficios: 'Remoto.', sueldoMin: 900000, sueldoMax: 1100000, publicada: false, totalPostulaciones: 0 },
  ]
  const postulantes = [
    { id: 'p-francisca', rut: '15.678.901-1', nombre: 'Francisca Lagos', correo: 'francisca@ejemplo.cl', telefono: '+56 9 5432 1098', cargo: 'Analista de Calidad', familiaCargo: 'Profesional B C', origen: 'Externo', ubicacion: 'Planta Calbuco', referido: false, cv: 'CV_Francisca.pdf', fechaPostulacion: '2026-11-25' },
    { id: 'p-diego', rut: '16.789.234-5', nombre: 'Diego Muñoz', correo: 'diego@ejemplo.cl', telefono: '+56 9 6123 4502', cargo: 'Técnico en Mantención', familiaCargo: 'Técnico A', origen: 'Interno', ubicacion: 'Planta Pargua', referido: false, cv: 'CV_Diego.pdf', fechaPostulacion: '2026-11-10' },
  ]
  const postulaciones = [
    { id: 'pa-francisca', estado: 'Recibida', mensaje: '', fecha: '2026-11-25T12:00:00.000Z', oferta: { id: 'o-calidad', cargo: 'Analista de Calidad', familiaCargo: 'Profesional B C', ubicacion: 'Planta Calbuco' }, postulante: { id: 'p-francisca', nombre: 'Francisca Lagos', rut: '15.678.901-1', correo: 'francisca@ejemplo.cl', telefono: '+56 9 5432 1098', origen: 'Externo' }, cv: { carpeta: 'Francisca_Lagos_pa-francisca', nombreOriginal: 'CV_Francisca.pdf', tipo: 'application/pdf', tamano: 20480 }, solicitudId: null, tieneAnalisisIa: false, analisisIa: [] },
  ]
  const solicitudes = [
    { id: 's-diego', postulanteId: 'p-diego', postulacionId: null, candidato: { nombre: 'Diego Muñoz', rut: '16.789.234-5' }, cargo: 'Técnico en Mantención', familiaCargo: 'Técnico A', analistaId: 'u-analista', analista: 'Ana Analista', analistaCorreo: 'analista@ejemplo.cl', evaluadorId: 'u-evaluador', evaluador: 'Eva Evaluadora', etapa: 'Evaluación recibida', observaciones: 'Coordinar fuera de turno.', fechaSolicitud: '2026-11-20', entrevista: null, informe: null, fechaEnvio: null, informeRecibido: false },
  ]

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
      const s = { id: nuevoId('s'), postulanteId: c.postulanteId, postulacionId: c.postulacionId ?? null, candidato: { nombre: postulante?.nombre ?? 'Postulante' }, cargo: c.cargo, familiaCargo: c.familiaCargo, analistaId: usuario.id, analista: usuario.nombre, analistaCorreo: usuario.correo, evaluadorId: c.evaluadorId, evaluador: 'Eva Evaluadora', etapa: 'Evaluación recibida', observaciones: c.observaciones, fechaSolicitud: '2026-11-29', entrevista: null, informe: null, fechaEnvio: null, informeRecibido: false }
      solicitudes.unshift(s)
      const postulacion = postulaciones.find((p) => p.id === c.postulacionId)
      if (postulacion) { postulacion.estado = 'Derivada a evaluación'; postulacion.solicitudId = s.id }
      return respuesta(201, conEstado(s))
    }],
    ['PUT', /^\/solicitudes\/([^/]+)$/, (m, c) => { const s = solicitudes.find((x) => x.id === m[1]); Object.assign(s, { cargo: c.cargo, familiaCargo: c.familiaCargo, evaluadorId: c.evaluadorId, observaciones: c.observaciones }); return respuesta(200, conEstado(s)) }],
    ['PATCH', /^\/solicitudes\/([^/]+)\/entrevista$/, (m, c) => { const s = solicitudes.find((x) => x.id === m[1]); Object.assign(s, { entrevista: c, etapa: 'Entrevista agendada' }); return respuesta(200, conEstado(s)) }],
    ['PATCH', /^\/solicitudes\/([^/]+)\/etapa$/, (m) => { const s = solicitudes.find((x) => x.id === m[1]); s.etapa = 'Entrevista realizada'; if (s.informe) s.informe.informeEnviado = false; return respuesta(200, conEstado(s)) }],
    ['PUT', /^\/solicitudes\/([^/]+)\/informe$/, (m, c) => {
      const s = solicitudes.find((x) => x.id === m[1])
      const { enviar, ...informe } = c
      s.informe = { ...informe, informeEnviado: !!enviar }
      if (enviar) { s.etapa = 'Informe enviado'; s.fechaEnvio = '2026-11-29' }
      return respuesta(200, conEstado(s))
    }],
    ['PATCH', /^\/solicitudes\/([^/]+)\/recibido$/, (m) => { const s = solicitudes.find((x) => x.id === m[1]); s.informeRecibido = true; return respuesta(200, conEstado(s)) }],

    ['GET', /^\/ofertas$/, () => respuesta(200, ofertas)],
    ['POST', /^\/ofertas$/, (_m, c) => { const o = { ...c, id: nuevoId('o'), totalPostulaciones: 0, fechaPublicacion: c.publicada ? '2026-11-29' : c.fechaPublicacion }; ofertas.unshift(o); return respuesta(201, o) }],
    ['PUT', /^\/ofertas\/([^/]+)$/, (m, c) => { const o = ofertas.find((x) => x.id === m[1]); Object.assign(o, c); return respuesta(200, o) }],
    ['PATCH', /^\/ofertas\/([^/]+)\/publicacion$/, (m, c) => { const o = ofertas.find((x) => x.id === m[1]); o.publicada = c.publicada; o.fechaPublicacion ??= '2026-11-29'; return respuesta(200, { ...o }) }],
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

  return { fetch, ofertas, postulaciones, solicitudes, postulantes, sesionActual: () => usuario }
}
