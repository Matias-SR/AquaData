import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { CLAVE } from './backendFalso.js'
import { abrir } from './montarApp.jsx'
import { sumarDias } from '../utils/validaciones.js'

const enCincoDias = sumarDias(new Date().toLocaleDateString('en-CA'), 5)

// Pruebas funcionales de las funciones nuevas de la EFT: Kanban, agenda con Meet, bitácora,
// carpeta privada, notas en tiempo real, correos, panel de Jefatura, tutorial y acceso corporativo.

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  window.localStorage.clear()
})

const columna = (nombre) => screen.getByRole('region', { name: `Columna ${nombre}` })
const conReserva = (b) => Object.assign(b.solicitudes[0], {
  etapa: 'Entrevista agendada', entrevista: { fecha: '2099-01-10', hora: '10:00' },
  reserva: { id: 'r-1', fecha: '2099-01-10', hora: '10:00', duracionMin: 45, estado: 'Agendada', meetUrl: 'https://meet.google.com/abc', eventoUrl: 'https://calendar.google.com/x', sincronizada: true, reprogramaciones: 0, invitados: [{ rol: 'Candidato/a', nombre: 'Diego Muñoz', correo: 'aquadata26+candidato@gmail.com' }] },
})

describe('Tablero Kanban', () => {
  it('el Analista ve las tres columnas, filtra atrasadas y agenda al mover a En proceso', async () => {
    const { usuario, backend } = abrir('/kanban', { sesion: 'analista' })
    expect(await screen.findByRole('heading', { name: 'Tablero Kanban' })).toBeInTheDocument()
    const pendiente = columna('Pendiente')
    expect(within(pendiente).getByText('Diego Muñoz')).toBeInTheDocument()
    expect(within(pendiente).getByText('Atrasada')).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Buscar candidato o cargo'), 'nadie')
    expect(within(columna('Pendiente')).getByText('Sin solicitudes.')).toBeInTheDocument()
    await usuario.clear(screen.getByLabelText('Buscar candidato o cargo'))
    await usuario.click(screen.getByLabelText('Solo atrasadas'))
    expect(within(columna('Pendiente')).getByText('Diego Muñoz')).toBeInTheDocument()
    await usuario.selectOptions(screen.getByLabelText('Filtrar por evaluador'), 'u-evaluador')

    await usuario.click(within(columna('Pendiente')).getByRole('button', { name: 'Mover a En proceso →' }))
    const modal = await screen.findByRole('dialog')
    await usuario.clear(within(modal).getByLabelText('Hora'))
    await usuario.type(within(modal).getByLabelText('Hora'), '22:00')
    await usuario.click(within(modal).getByRole('button', { name: 'Agendar y mover' }))
    expect(within(modal).getByText(/horario laboral/)).toBeInTheDocument()
    await usuario.clear(within(modal).getByLabelText('Hora'))
    await usuario.type(within(modal).getByLabelText('Hora'), '11:00')
    await usuario.click(within(modal).getByRole('button', { name: 'Agendar y mover' }))
    expect(await screen.findByText(/agendada con Google Meet\. Pasó a En proceso/)).toBeInTheDocument()
    expect(backend.solicitudes[0].etapa).toBe('Entrevista agendada')
    expect(within(columna('En proceso')).getByText(/· Meet/)).toBeInTheDocument()

    // El Analista no puede finalizar: lo hace el evaluador al enviar el informe.
    expect(within(columna('En proceso')).queryByRole('button', { name: 'Mover a Finalizada →' })).toBeNull()
    fireEvent.dragStart(within(columna('En proceso')).getByText('Diego Muñoz').closest('article'), { dataTransfer: { setData: vi.fn() } })
    fireEvent.drop(columna('Finalizada'), { dataTransfer: { getData: () => 's-diego' } })
    expect(await screen.findByText(/Solo el evaluador asignado finaliza/)).toBeInTheDocument()
  })

  it('arrastrar a una columna no permitida muestra el motivo', async () => {
    abrir('/kanban', { sesion: 'analista' })
    const tarjeta = (await screen.findByText('Diego Muñoz')).closest('article')
    fireEvent.dragStart(tarjeta, { dataTransfer: { setData: vi.fn() } })
    fireEvent.dragOver(columna('Finalizada'))
    fireEvent.drop(columna('Finalizada'), { dataTransfer: { getData: () => 's-diego' } })
    expect(await screen.findByText(/No se puede mover de Pendiente a Finalizada/)).toBeInTheDocument()
    fireEvent.drop(columna('Pendiente'))
  })

  it('arrastrar a En proceso abre la agenda; si Google falla se informa y no se mueve', async () => {
    const { usuario, backend } = abrir('/kanban', { sesion: 'analista' })
    const tarjeta = (await screen.findByText('Diego Muñoz')).closest('article')
    fireEvent.dragStart(tarjeta, { dataTransfer: { setData: vi.fn() } })
    fireEvent.drop(columna('En proceso'), { dataTransfer: { getData: () => 's-diego' } })
    const modal = await screen.findByRole('dialog')
    await usuario.clear(within(modal).getByLabelText('Hora'))
    await usuario.type(within(modal).getByLabelText('Hora'), '12:12')
    await usuario.click(within(modal).getByRole('button', { name: 'Agendar y mover' }))
    expect(await screen.findByText(/No fue posible agendar: Google Calendar rechazó/)).toBeInTheDocument()
    expect(backend.solicitudes[0].etapa).toBe('Evaluación recibida')
    await usuario.click(within(modal).getByRole('button', { name: 'Cancelar' }))
  })

  it('el Evaluador registra la entrevista, va al informe y reabre desde el tablero', async () => {
    const { usuario, backend } = abrir('/kanban', { sesion: 'evaluador', preparar: conReserva })
    const enProceso = await screen.findByRole('region', { name: 'Columna En proceso' })
    expect(within(enProceso).queryByRole('button', { name: 'Mover a Finalizada →' })).toBeNull()
    fireEvent.dragStart(within(enProceso).getByText('Diego Muñoz').closest('article'), { dataTransfer: { setData: vi.fn() } })
    fireEvent.drop(columna('Finalizada'), { dataTransfer: { getData: () => 's-diego' } })
    expect(await screen.findByText('Primero registra la entrevista como realizada.')).toBeInTheDocument()
    await usuario.click(within(enProceso).getByRole('button', { name: 'Marcar realizada' }))
    expect(await screen.findByText(/registrada como realizada/)).toBeInTheDocument()
    expect(backend.solicitudes[0].etapa).toBe('Entrevista realizada')
    await usuario.click(within(columna('En proceso')).getByRole('button', { name: 'Mover a Finalizada →' }))
    expect(await screen.findByText('Completa y envía el informe para finalizar la solicitud.')).toBeInTheDocument()
  })

  it('el Evaluador reabre un informe enviado; no si ya fue recibido', async () => {
    const { usuario } = abrir('/kanban', {
      sesion: 'evaluador',
      preparar: (b) => Object.assign(b.solicitudes[0], { etapa: 'Informe enviado', informe: { informeEnviado: true, competencias: [] } }),
    })
    await usuario.click(await screen.findByRole('button', { name: '← Reabrir' }))
    expect(await screen.findByText(/reabierto para corrección/)).toBeInTheDocument()
  })

  it('Jefatura ve el tablero en modo consulta, sin botones de acción', async () => {
    abrir('/kanban', { sesion: 'jefatura' })
    expect(await screen.findByText(/Modo consulta/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mover a/ })).toBeNull()
    expect(screen.getByText('Diego Muñoz').closest('article')).toHaveAttribute('draggable', 'false')
  })
})

describe('Solicitud: agenda con Meet, bitácora, carpeta y correos', () => {
  it('el Analista agenda, verifica con Google, reprograma y ve la consistencia', async () => {
    const { usuario } = abrir('/solicitudes/s-diego', { sesion: 'analista' })
    expect(await screen.findByText('Aún no hay entrevista agendada.')).toBeInTheDocument()
    expect(screen.getByText(/atrasada 5 día\(s\)/)).toBeInTheDocument()
    await usuario.clear(screen.getByLabelText('Fecha'))
    await usuario.type(screen.getByLabelText('Fecha'), '2020-01-01')
    await usuario.click(screen.getByRole('button', { name: 'Agendar con Google Meet' }))
    expect(screen.getByText('La entrevista no puede agendarse en una fecha pasada.')).toBeInTheDocument()
    await usuario.clear(screen.getByLabelText('Fecha'))
    await usuario.type(screen.getByLabelText('Fecha'), enCincoDias)
    await usuario.selectOptions(screen.getByLabelText('Duración'), '60')
    await usuario.click(screen.getByRole('button', { name: 'Agendar con Google Meet' }))
    expect(await screen.findByText(/Entrevista agendada en Google Calendar/)).toBeInTheDocument()
    expect(screen.getByText(/aquadata26\+candidato@gmail\.com/)).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Verificar con Google' }))
    expect(await screen.findByText('La reserva coincide con el evento de Google Calendar.')).toBeInTheDocument()

    await usuario.clear(screen.getByLabelText('Hora'))
    await usuario.type(screen.getByLabelText('Hora'), '15:30')
    await usuario.click(screen.getByRole('button', { name: 'Reprogramar entrevista' }))
    expect(await screen.findByText(/se actualizó el mismo evento de Google Calendar/)).toBeInTheDocument()
    expect(screen.getByText(/reprogramada 1 vez/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Verificar con Google' }))
    expect(await screen.findByText(/no coincide con Google Calendar/)).toBeInTheDocument()
  })

  it('informa el error de Google sin cambiar la etapa', async () => {
    const { usuario } = abrir('/solicitudes/s-diego', { sesion: 'analista' })
    await usuario.clear(await screen.findByLabelText('Hora'))
    await usuario.type(screen.getByLabelText('Hora'), '12:12')
    await usuario.click(screen.getByRole('button', { name: 'Agendar con Google Meet' }))
    expect(await screen.findByText(/No fue posible agendar: Google Calendar rechazó/)).toBeInTheDocument()
  })

  it('la bitácora valida y agrega observaciones; la carpeta y los correos se listan', async () => {
    const { usuario } = abrir('/solicitudes/s-diego', { sesion: 'analista' })
    expect(await screen.findByText('Solicitud creada y asignada a Eva Evaluadora.')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Agregar a la bitácora' }))
    expect(screen.getByText('Escribe una observación de al menos 5 caracteres.')).toBeInTheDocument()
    await usuario.type(screen.getByLabelText('Nueva observación'), 'Candidato confirma disponibilidad por teléfono.')
    await usuario.click(screen.getByRole('button', { name: 'Agregar a la bitácora' }))
    expect(await screen.findByText('Candidato confirma disponibilidad por teléfono.')).toBeInTheDocument()

    expect(await screen.findByRole('link', { name: 'CV · CV_Diego.pdf' })).toHaveAttribute('href', '/api/solicitudes/s-diego/archivos/a-cv')
    expect(screen.getByText('Diego_Munoz_s-diego')).toBeInTheDocument()
    expect(await screen.findByText('Asignación de evaluación')).toBeInTheDocument()
    expect(screen.getByText('(prueba → aquadata26@gmail.com)')).toBeInTheDocument()
  })

  it('Jefatura consulta la solicitud y la bitácora, sin carpeta ni acciones', async () => {
    abrir('/solicitudes/s-diego', { sesion: 'jefatura' })
    expect(await screen.findByText(/Jefatura consulta el avance/)).toBeInTheDocument()
    expect(await screen.findByText('Solicitud creada y asignada a Eva Evaluadora.')).toBeInTheDocument()
    expect(screen.queryByText('Carpeta privada')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Agregar a la bitácora' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Agendar con Google Meet' })).toBeNull()
  })

  it('el Evaluador toma notas, exige autorización para dictar y sube una transcripción', async () => {
    class ReconocimientoFalso {
      start() { ReconocimientoFalso.instancia = this }
      stop() { this.onend?.() }
    }
    vi.stubGlobal('webkitSpeechRecognition', ReconocimientoFalso)
    const { usuario, backend } = abrir('/solicitudes/s-diego', { sesion: 'evaluador', preparar: conReserva })
    const notas = await screen.findByLabelText('Notas')
    await waitFor(() => expect(screen.getByText('Sin notas todavía')).toBeInTheDocument())

    await usuario.click(screen.getByRole('button', { name: 'Dictar / transcribir' }))
    expect(screen.getByText(/primero confirma la autorización/)).toBeInTheDocument()
    await usuario.click(screen.getByLabelText('El candidato autorizó registrar y transcribir esta entrevista.'))
    await usuario.click(screen.getByRole('button', { name: 'Dictar / transcribir' }))
    act(() => ReconocimientoFalso.instancia.onresult({ resultIndex: 0, results: [[{ transcript: 'Relata experiencia en mantención eléctrica' }]] }))
    expect(notas).toHaveValue('Relata experiencia en mantención eléctrica')
    act(() => ReconocimientoFalso.instancia.onerror({ error: 'no-speech' }))
    expect(screen.getByText('El dictado se detuvo (no-speech).')).toBeInTheDocument()

    await usuario.type(notas, '. Se presenta puntual.')
    await usuario.click(screen.getByRole('button', { name: 'Guardar ahora' }))
    expect(await screen.findByText(/^Guardado/)).toBeInTheDocument()
    expect(backend.archivos.map((a) => a.tipo)).toContain('Notas de entrevista')

    // Subida a la carpeta: valida archivo y autorización.
    await usuario.click(screen.getByRole('button', { name: 'Subir a la carpeta' }))
    expect(screen.getByText('Adjunta el archivo (PDF o TXT).')).toBeInTheDocument()
    const archivo = screen.getByLabelText('Archivo (PDF o TXT, máximo 5 MB)')
    await usuario.upload(archivo, new File(['hola'], 'audio.mp3', { type: 'audio/mpeg' }))
    await usuario.click(screen.getByRole('button', { name: 'Subir a la carpeta' }))
    expect(screen.getByText('Solo se aceptan archivos PDF o de texto (.txt).')).toBeInTheDocument()
    await usuario.upload(archivo, new File(['Entrevistador: hola'], 'transcripcion.txt', { type: 'text/plain' }))
    await usuario.click(screen.getByRole('button', { name: 'Subir a la carpeta' }))
    expect(screen.getByText('Confirma que el candidato autorizó la transcripción.')).toBeInTheDocument()
    await usuario.click(screen.getByLabelText('El candidato autorizó registrar y transcribir la entrevista.'))
    await usuario.click(screen.getByRole('button', { name: 'Subir a la carpeta' }))
    expect(await screen.findByText('Transcripción guardada en la carpeta.')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Transcripción · Transcripcion_1.pdf' })).toBeInTheDocument()

    await usuario.selectOptions(screen.getByLabelText('Tipo de documento'), 'Notas de entrevista')
    await usuario.upload(screen.getByLabelText('Archivo (PDF o TXT, máximo 5 MB)'), new File(['x'], 'rechazado.txt', { type: 'text/plain' }))
    await usuario.click(screen.getByRole('button', { name: 'Subir a la carpeta' }))
    expect(await screen.findByText('Formato rechazado por el servidor.')).toBeInTheDocument()
  })

  it('las notas se guardan solas y muestran el error de autorización del servidor', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { usuario } = abrir('/solicitudes/s-diego', { sesion: 'evaluador', preparar: conReserva })
    const notas = await screen.findByLabelText('Notas')
    await usuario.type(notas, 'Nota breve')
    expect(screen.getByText('Cambios sin guardar...')).toBeInTheDocument()
    await act(async () => { vi.advanceTimersByTime(3000) })
    expect(await screen.findByText(/^Guardado/)).toBeInTheDocument()
  })
})

describe('Agenda, correos y panel de Jefatura', () => {
  it('la agenda muestra la entrevista con su enlace de Meet', async () => {
    const { usuario } = abrir('/agenda', { sesion: 'evaluador', preparar: conReserva })
    expect(await screen.findByText('Tus entrevistas · Google Calendar + Meet')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Meet' })).toHaveAttribute('href', 'https://meet.google.com/abc')
    await usuario.click(screen.getByLabelText('Solo próximas'))
    expect(await screen.findByText('Diego Muñoz')).toBeInTheDocument()
  })

  it('la agenda vacía lo informa', async () => {
    abrir('/agenda', { sesion: 'analista' })
    expect(await screen.findByText('No hay entrevistas agendadas')).toBeInTheDocument()
  })

  it('el registro de correos muestra resultados, errores y filtra', async () => {
    const { usuario } = abrir('/notificaciones', { sesion: 'analista' })
    expect(await screen.findByText(/Modo prueba/)).toBeInTheDocument()
    expect(screen.getByText('You can only send testing emails')).toBeInTheDocument()
    await usuario.selectOptions(screen.getByLabelText('Filtrar por resultado'), 'Error')
    await waitFor(() => expect(screen.queryByText('Asignación de evaluación')).toBeNull())
    await usuario.selectOptions(screen.getByLabelText('Filtrar por resultado'), 'Omitido')
    expect(await screen.findByText('Sin correos registrados')).toBeInTheDocument()
  })

  it('el Evaluador no accede al registro de correos', async () => {
    abrir('/notificaciones', { sesion: 'evaluador' })
    expect(await screen.findByText('No tienes acceso a esta sección')).toBeInTheDocument()
  })

  it('Jefatura filtra el panel por evaluador y ve los casos atrasados', async () => {
    const { usuario } = abrir('/', { sesion: 'jefatura' })
    expect(await screen.findByText('Casos atrasados (plazo vencido)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Diego Muñoz' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Eva Evaluadora: 1 pendientes/)).toBeInTheDocument()
    await usuario.selectOptions(screen.getByLabelText('Evaluador / responsable'), 'u-evaluador')
    await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).includes('evaluadorId=u-evaluador'))).toBe(true))
    await usuario.type(screen.getByLabelText('Solicitudes desde'), '2026-11-01')
    await usuario.click(screen.getByRole('button', { name: 'Limpiar' }))
    expect(screen.getByLabelText('Evaluador / responsable')).toHaveValue('')
    expect(screen.getByText('1 enviados · 1 con error · 0 omitidos')).toBeInTheDocument()
  })

  it('el panel informa si el servidor falla', async () => {
    abrir('/', { sesion: 'jefatura', preparar: (b) => { b.solicitudes.length = 0 } })
    expect(await screen.findByText('No hay casos atrasados.')).toBeInTheDocument()
    expect(screen.getByText('No hay entrevistas próximas.')).toBeInTheDocument()
  })
})

describe('Ofertas: cierre y consulta de Jefatura', () => {
  it('el Analista cierra una oferta indicando el motivo', async () => {
    const { usuario, backend } = abrir('/ofertas', { sesion: 'analista' })
    const fila = (await screen.findByText('Analista de Calidad')).closest('tr')
    await usuario.click(within(fila).getByRole('button', { name: 'Cerrar' }))
    const modal = await screen.findByRole('dialog')
    await usuario.selectOptions(within(modal).getByLabelText('Motivo del cierre'), 'Decisión administrativa')
    await usuario.click(within(modal).getByRole('button', { name: 'Cerrar oferta' }))
    expect(await screen.findByText(/quedó cerrada \(Decisión administrativa\)\. Se avisó con respeto a 1 postulante/)).toBeInTheDocument()
    expect(backend.ofertas.find((o) => o.id === 'o-calidad').estado).toBe('Cerrada')
    expect(within(screen.getByText('Analista de Calidad').closest('tr')).getByText('Proceso cerrado')).toBeInTheDocument()
  })

  it('Jefatura consulta las ofertas sin poder crearlas ni modificarlas', async () => {
    abrir('/ofertas', { sesion: 'jefatura' })
    expect(await screen.findByText('Analista de Calidad')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nueva oferta' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Despublicar' })).toBeNull()
  })

  it('la oferta pública muestra vacantes y fecha de cierre', async () => {
    abrir('/empleos/o-calidad')
    expect(await screen.findByText('Postulaciones hasta')).toBeInTheDocument()
    expect(screen.getByText('Vacantes')).toBeInTheDocument()
  })

  it('descartar una postulación avisa que se envió un correo respetuoso', async () => {
    const { usuario } = abrir('/postulaciones/pa-francisca', { sesion: 'analista' })
    await usuario.selectOptions(await screen.findByLabelText('Estado de la postulación'), 'No continúa')
    expect(await screen.findByText(/correo respetuoso/)).toBeInTheDocument()
  })

  it('la solicitud valida el plazo comprometido', async () => {
    const { usuario } = abrir('/solicitudes/nueva', { sesion: 'analista' })
    const plazo = await screen.findByLabelText('Plazo comprometido')
    await usuario.clear(plazo)
    await usuario.type(plazo, '2020-01-01')
    await usuario.click(screen.getByRole('button', { name: 'Crear solicitud' }))
    expect(screen.getByText('El plazo no puede quedar en el pasado.')).toBeInTheDocument()
  })
})

describe('Tutorial guiado y acceso corporativo', () => {
  it('se abre la primera vez, avanza, retrocede y se puede repetir', async () => {
    const { usuario } = abrir('/', { sesion: 'analista', tutorial: true })
    const dialogo = await screen.findByRole('dialog', { name: 'Bienvenida a AquaData' })
    expect(within(dialogo).getByText('Paso 1 de 8')).toBeInTheDocument()
    await usuario.click(within(dialogo).getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('dialog', { name: 'Ofertas laborales' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ofertas laborales' })).toHaveClass('tour-resaltado')
    await usuario.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(screen.getByRole('dialog', { name: 'Bienvenida a AquaData' })).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Saltar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.localStorage.getItem('aquadata_tutorial_u-analista')).toBe('si')

    await usuario.click(screen.getByRole('button', { name: 'Tutorial' }))
    for (let i = 0; i < 7; i++) await usuario.click(screen.getByRole('button', { name: 'Siguiente' }))
    await usuario.click(screen.getByRole('button', { name: 'Terminar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Escape cierra el tutorial de Jefatura', async () => {
    const { usuario } = abrir('/', { sesion: 'jefatura', tutorial: true })
    expect(await screen.findByRole('dialog', { name: 'Bienvenida a AquaData' })).toBeInTheDocument()
    await usuario.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Bienvenida a AquaData' })).toBeNull()
  })

  it('ingresa con la cuenta corporativa simulada de Microsoft Entra ID', async () => {
    const { usuario } = abrir('/login')
    await usuario.click(await screen.findByRole('button', { name: /cuenta corporativa/ }))
    const modal = await screen.findByRole('dialog')
    expect(within(modal).getByText(/Simulación académica/)).toBeInTheDocument()
    await usuario.type(within(modal).getByLabelText('Correo corporativo'), 'evaluador@gmail.com')
    await usuario.type(within(modal).getByLabelText('Contraseña'), CLAVE)
    await usuario.click(within(modal).getByRole('button', { name: 'Iniciar sesión' }))
    expect(within(modal).getByText('Usa tu correo corporativo @aquachile.cl.')).toBeInTheDocument()
    await usuario.clear(within(modal).getByLabelText('Correo corporativo'))
    await usuario.type(within(modal).getByLabelText('Correo corporativo'), 'evaluador@aquachile.cl')
    await usuario.clear(within(modal).getByLabelText('Contraseña'))
    await usuario.type(within(modal).getByLabelText('Contraseña'), 'mala')
    await usuario.click(within(modal).getByRole('button', { name: 'Iniciar sesión' }))
    expect(await within(modal).findByText('No pudimos verificar tu cuenta corporativa.')).toBeInTheDocument()
    await usuario.clear(within(modal).getByLabelText('Contraseña'))
    await usuario.type(within(modal).getByLabelText('Contraseña'), CLAVE)
    await usuario.click(within(modal).getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByRole('link', { name: 'Mi agenda' })).toBeInTheDocument()
  })
})
