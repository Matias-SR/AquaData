// Notificaciones por correo con Resend, enviadas SIEMPRE desde el backend (la clave nunca llega al navegador).
//
// Reglas:
//   - Nunca se adjunta el CV ni el informe: el correo solo avisa y lleva un enlace a la aplicación.
//   - Modo prueba (por defecto): todo correo se redirige al destinatario de prueba autorizado
//     (CORREO_PRUEBA) e indica a quién iba dirigido. Así no se escribe a personas reales.
//   - Cada intento queda registrado en la tabla "notificaciones" con su resultado o error.
//   - Un fallo de Resend NO revierte la operación de negocio (la postulación o la agenda se guardan igual):
//     el error queda registrado y se puede revisar en el panel de notificaciones.

const COLORES = { fiordo: '#12303f', mar: '#1f6f8b', espuma: '#eef3f5', texto: '#1c2b33', gris: '#5b6b73' }

const escapar = (texto) => String(texto ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Plantilla HTML profesional común a todos los avisos (tablas + estilos en línea: compatibles con Gmail y Outlook).
export function plantillaCorreo({ titulo, saludo, parrafos = [], datos = [], boton, aviso, cierre }) {
  const filas = datos.map(([etiqueta, valor]) => `
          <tr>
            <td style="padding:6px 12px 6px 0;color:${COLORES.gris};font-size:14px;white-space:nowrap;vertical-align:top">${escapar(etiqueta)}</td>
            <td style="padding:6px 0;color:${COLORES.texto};font-size:14px;font-weight:600">${escapar(valor)}</td>
          </tr>`).join('')
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapar(titulo)}</title></head>
<body style="margin:0;background:${COLORES.espuma};font-family:Arial,Helvetica,sans-serif;color:${COLORES.texto}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORES.espuma};padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden">
        <tr><td style="background:${COLORES.fiordo};padding:20px 28px;color:#ffffff">
          <div style="font-size:20px;font-weight:700;letter-spacing:.02em">AquaChile</div>
          <div style="font-size:13px;opacity:.8">Reclutamiento y Selección · AquaData</div>
        </td></tr>
        ${aviso ? `<tr><td style="background:#fff4e5;color:#7a4b00;padding:10px 28px;font-size:12px">${escapar(aviso)}</td></tr>` : ''}
        <tr><td style="padding:28px">
          <h1 style="margin:0 0 16px;font-size:20px;color:${COLORES.fiordo}">${escapar(titulo)}</h1>
          ${saludo ? `<p style="margin:0 0 12px;font-size:15px">${escapar(saludo)}</p>` : ''}
          ${parrafos.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${escapar(p)}</p>`).join('')}
          ${filas ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px">${filas}</table>` : ''}
          ${boton ? `<p style="margin:20px 0"><a href="${escapar(boton.url)}" style="background:${COLORES.mar};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600;display:inline-block">${escapar(boton.texto)}</a></p>` : ''}
          <p style="margin:20px 0 0;font-size:15px">${escapar(cierre ?? 'Saludos cordiales,')}<br><strong>Equipo de Reclutamiento y Selección · AquaChile</strong></p>
        </td></tr>
        <tr><td style="padding:16px 28px;background:${COLORES.espuma};color:${COLORES.gris};font-size:12px;line-height:1.4">
          Este es un mensaje automático del MVP académico AquaData. No respondas a este correo.
          Tus datos se usan solo para este proceso de selección y nunca se envían documentos adjuntos por correo.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`
  const texto = [
    titulo, '', saludo, ...parrafos, '',
    ...datos.map(([etiqueta, valor]) => `${etiqueta}: ${valor}`),
    boton ? `\n${boton.texto}: ${boton.url}` : '',
    '', cierre ?? 'Saludos cordiales,', 'Equipo de Reclutamiento y Selección · AquaChile',
  ].filter((linea) => linea !== undefined && linea !== null).join('\n')
  return { html, texto }
}

const fechaLarga = (fecha) => {
  if (!fecha) return '—'
  const iso = fecha instanceof Date ? fecha.toISOString().slice(0, 10) : String(fecha).slice(0, 10)
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d)).toLocaleDateString('es-CL', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  })
}
const primerNombre = (nombre) => String(nombre ?? '').trim().split(/\s+/)[0] || ''

// Mensajes de cada evento del proceso. Cada función recibe los datos mínimos necesarios.
export const MENSAJES = {
  postulacionRecibida: ({ nombre, cargo, folio, fechaCierre }) => ({
    asunto: `Recibimos tu postulación a ${cargo}`,
    titulo: 'Tu postulación fue recibida',
    saludo: `Hola ${primerNombre(nombre)}:`,
    parrafos: [
      `Gracias por tu interés en trabajar en AquaChile. Recibimos correctamente tu postulación y tu CV para el cargo ${cargo}.`,
      'El equipo de Reclutamiento revisará tus antecedentes. Si tu perfil avanza a la siguiente etapa, te contactaremos por este medio.',
    ],
    datos: [['Cargo', cargo], ['Folio de postulación', folio], ...(fechaCierre ? [['Cierre de postulaciones', fechaLarga(fechaCierre)]] : [])],
  }),
  nuevaPostulacion: ({ nombre, cargo, folio, url }) => ({
    asunto: `Nueva postulación: ${cargo}`,
    titulo: 'Llegó una nueva postulación',
    parrafos: [`Se recibió una postulación desde el portal de empleos. El CV quedó guardado en su carpeta privada y solo se puede abrir iniciando sesión.`],
    datos: [['Cargo', cargo], ['Postulante', nombre], ['Folio', folio]],
    boton: { texto: 'Revisar postulación', url },
  }),
  solicitudAsignada: ({ evaluador, candidato, cargo, plazo, url }) => ({
    asunto: `Nueva evaluación asignada: ${cargo}`,
    titulo: 'Se te asignó una evaluación psicolaboral',
    saludo: `Hola ${primerNombre(evaluador)}:`,
    parrafos: ['Tienes una nueva solicitud de evaluación psicolaboral. Coordina la entrevista desde AquaData.'],
    datos: [['Cargo', cargo], ['Candidato/a', candidato], ['Plazo comprometido', fechaLarga(plazo)]],
    boton: { texto: 'Abrir solicitud', url },
  }),
  entrevistaAgendada: ({ nombre, cargo, fecha, hora, meetUrl, reprogramada }) => ({
    asunto: reprogramada ? `Reprogramamos tu entrevista para ${cargo}` : `Tu entrevista para ${cargo} fue agendada`,
    titulo: reprogramada ? 'Tu entrevista cambió de fecha' : 'Agendamos tu entrevista psicolaboral',
    saludo: `Hola ${primerNombre(nombre)}:`,
    parrafos: [
      reprogramada
        ? 'Por motivos de agenda debimos cambiar la fecha de tu entrevista. Te pedimos disculpas por el inconveniente.'
        : 'Tu postulación avanzó a la etapa de evaluación psicolaboral. La entrevista será por videollamada.',
      'También recibirás la invitación de Google Calendar. Si no puedes asistir, responde a la invitación para coordinar otro horario.',
    ],
    datos: [['Cargo', cargo], ['Fecha', fechaLarga(fecha)], ['Hora', `${String(hora).slice(0, 5)} (hora de Chile)`], ['Enlace', meetUrl || 'Lo recibirás en la invitación de calendario']],
    boton: meetUrl ? { texto: 'Unirse con Google Meet', url: meetUrl } : undefined,
  }),
  entrevistaRealizada: ({ nombre, cargo }) => ({
    asunto: `Tu proceso para ${cargo} sigue avanzando`,
    titulo: 'Gracias por asistir a tu entrevista',
    saludo: `Hola ${primerNombre(nombre)}:`,
    parrafos: [
      'Gracias por tu tiempo en la entrevista psicolaboral. El profesional evaluador está preparando su informe.',
      'Te informaremos el resultado del proceso apenas exista una decisión.',
    ],
    datos: [['Cargo', cargo]],
  }),
  informeEnviado: ({ analista, candidato, cargo, evaluador, url }) => ({
    asunto: `Informe psicolaboral listo: ${candidato}`,
    titulo: 'El informe psicolaboral está disponible',
    saludo: `Hola ${primerNombre(analista)}:`,
    parrafos: ['El evaluador envió el informe. Por resguardo de la información no se adjunta: revísalo en la carpeta privada de la solicitud.'],
    datos: [['Candidato/a', candidato], ['Cargo', cargo], ['Evaluador/a', evaluador]],
    boton: { texto: 'Ver informe', url },
  }),
  postulacionNoContinua: ({ nombre, cargo }) => ({
    asunto: `Resultado de tu postulación a ${cargo}`,
    titulo: 'Gracias por postular a AquaChile',
    saludo: `Hola ${primerNombre(nombre)}:`,
    parrafos: [
      `Queremos agradecer sinceramente tu interés y el tiempo que dedicaste a postular al cargo ${cargo}.`,
      'Después de revisar con atención los antecedentes, en esta oportunidad decidimos avanzar con otros perfiles que se ajustan más a los requisitos específicos del cargo.',
      'Esta decisión no es un juicio sobre tu valor profesional. Te invitamos a seguir atento/a a nuevas oportunidades en nuestro portal de empleos.',
    ],
    datos: [['Cargo', cargo]],
    cierre: 'Te deseamos mucho éxito,',
  }),
  ofertaCerrada: ({ nombre, cargo, motivo }) => ({
    asunto: `Cierre del proceso ${cargo}`,
    titulo: 'El proceso de selección fue cerrado',
    saludo: `Hola ${primerNombre(nombre)}:`,
    parrafos: [
      `Te escribimos para informarte que el proceso de selección para el cargo ${cargo} fue cerrado${motivo === 'Falta de cupos' || motivo === 'Vacantes cubiertas' ? ' porque las vacantes ya fueron cubiertas' : ' por una decisión administrativa'}.`,
      'Agradecemos tu interés en AquaChile y te invitamos a postular a futuras ofertas en nuestro portal de empleos.',
    ],
    datos: [['Cargo', cargo]],
    cierre: 'Muchas gracias,',
  }),
}

export const etiquetaResend = (texto) => String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 256) || 'aviso'

export function crearServicioCorreo({ db, config, fetchImpl = fetch }) {
  const { resendApiKey, correoRemitente, correoPrueba, modoPrueba } = config.integraciones
  const dominioInterno = `@${config.dominioCorporativo}`

  async function registrar(fila) {
    try {
      const { rows } = await db.query(
        `insert into notificaciones (evento, destinatario, enviado_a, asunto, estado, proveedor_id, error, solicitud_id, postulacion_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`,
        [fila.evento, fila.destinatario, fila.enviadoA ?? null, fila.asunto, fila.estado, fila.proveedorId ?? null,
          fila.error ?? null, fila.solicitudId ?? null, fila.postulacionId ?? null],
      )
      return rows[0]
    } catch (error) {
      console.error('No se pudo registrar la notificación:', error.message)
      return null
    }
  }

  // Decide a qué casilla se envía realmente. Las cuentas internas (@aquachile.cl) son ficticias:
  // siempre se redirigen al destinatario de prueba, aunque el modo prueba esté apagado.
  function destinoReal(destinatario) {
    const interno = destinatario.endsWith(dominioInterno)
    if (modoPrueba || interno) return correoPrueba || null
    return destinatario
  }

  return {
    get configurado() { return Boolean(resendApiKey) },
    modoPrueba,

    /**
     * Envía un aviso con la plantilla común. Nunca lanza errores: devuelve la fila registrada.
     * @param {{ evento: string, para: string, mensaje: object, solicitudId?: string, postulacionId?: string }} opciones
     */
    async enviar({ evento, para, mensaje, solicitudId, postulacionId }) {
      const destinatario = String(para ?? '').trim().toLowerCase()
      const base = { evento, destinatario, asunto: mensaje.asunto, solicitudId, postulacionId }
      if (!destinatario) return registrar({ ...base, destinatario: '—', estado: 'Omitido', error: 'Sin destinatario.' })
      if (!resendApiKey) return registrar({ ...base, estado: 'Omitido', error: 'Resend no está configurado (falta RESEND_API_KEY).' })
      const enviadoA = destinoReal(destinatario)
      if (!enviadoA) return registrar({ ...base, estado: 'Omitido', error: 'Modo prueba sin CORREO_PRUEBA configurado.' })

      const redirigido = enviadoA !== destinatario
      const { html, texto } = plantillaCorreo({
        ...mensaje,
        aviso: redirigido ? `Correo de prueba: en producción este aviso se enviaría a ${destinatario}.` : undefined,
      })
      try {
        const respuesta = await fetchImpl('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: correoRemitente,
            to: [enviadoA],
            subject: redirigido ? `[Prueba] ${mensaje.asunto}` : mensaje.asunto,
            html,
            text: texto,
            // Resend solo acepta letras ASCII, números, _ y - en las etiquetas.
            tags: [{ name: 'evento', value: etiquetaResend(evento) }],
          }),
          signal: AbortSignal.timeout(15000),
        })
        const cuerpo = await respuesta.json().catch(() => ({}))
        if (!respuesta.ok) {
          const motivo = cuerpo?.message || cuerpo?.error || `Resend respondió ${respuesta.status}.`
          return registrar({ ...base, enviadoA, estado: 'Error', error: String(motivo).slice(0, 500) })
        }
        return registrar({ ...base, enviadoA, estado: 'Enviado', proveedorId: cuerpo?.id ?? null })
      } catch (error) {
        const motivo = error.name === 'TimeoutError' ? 'Resend no respondió a tiempo.' : `No fue posible conectar con Resend: ${error.message}`
        return registrar({ ...base, enviadoA, estado: 'Error', error: motivo })
      }
    },
  }
}
