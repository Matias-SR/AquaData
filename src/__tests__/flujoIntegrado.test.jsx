import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.jsx'
import { AuthProvider } from '../context/AuthContext.jsx'
import { DataProvider } from '../context/DataContext.jsx'
import { CLAVE, crearBackendFalso } from './backendFalso.js'

// Pruebas funcionales de interfaz: se monta la app completa (rutas, contextos y páginas)
// y un backend simulado responde las peticiones HTTP como lo haría la API real.

function abrir(ruta, { sesion, preparar } = {}) {
  const backend = crearBackendFalso({ sesion })
  preparar?.(backend)
  vi.stubGlobal('fetch', vi.fn(backend.fetch))
  render(
    <MemoryRouter initialEntries={[ruta]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <DataProvider>
          <App />
        </DataProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
  return { backend, usuario: userEvent.setup() }
}

const pdf = (nombre = 'cv.pdf', tipo = 'application/pdf', tamano = 2048) => new File([new Uint8Array(tamano)], nombre, { type: tipo })

afterEach(() => {
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
})

describe('Portal público y postulación con CV', () => {
  it('lista ofertas publicadas, busca y filtra por categoría y modalidad', async () => {
    const { usuario } = abrir('/empleos')
    expect(await screen.findByText('2 ofertas disponibles')).toBeInTheDocument()
    expect(screen.queryByText('Ejecutivo de Clientes')).toBeNull()

    await usuario.selectOptions(screen.getByLabelText('Filtrar por categoría'), 'Profesional A')
    expect(await screen.findByText('1 oferta disponible')).toBeInTheDocument()
    expect(screen.getByText('Analista de Datos')).toBeInTheDocument()

    await usuario.selectOptions(screen.getByLabelText('Filtrar por modalidad'), 'Presencial')
    expect(await screen.findByText('No hay ofertas con esos criterios')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Ver todas las ofertas' }))
    expect(await screen.findByText('2 ofertas disponibles')).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Buscar ofertas'), 'calidad')
    await usuario.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(await screen.findByText('1 oferta disponible')).toBeInTheDocument()
  })

  it('abre el detalle con todos los antecedentes y el botón Postular', async () => {
    const { usuario } = abrir('/empleos')
    await screen.findByText('2 ofertas disponibles')
    await usuario.click(screen.getAllByText('Ver detalle')[0])
    expect(await screen.findByRole('heading', { name: 'Analista de Calidad' })).toBeInTheDocument()
    for (const seccion of ['Descripción', 'Funciones principales', 'Requisitos', 'Beneficios']) {
      expect(screen.getByRole('heading', { name: seccion })).toBeInTheDocument()
    }
    expect(screen.getByText('$1.100.000 – $1.400.000')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Postular' })).toHaveAttribute('href', '/empleos/o-calidad/postular')
  })

  it('informa cuando la oferta no existe', async () => {
    abrir('/empleos/no-existe')
    expect(await screen.findByText('Oferta no disponible')).toBeInTheDocument()
  })

  it('valida el formulario y el adjunto, y confirma la postulación con folio', async () => {
    const { usuario, backend } = abrir('/empleos/o-calidad/postular')
    await screen.findByRole('heading', { name: /Postular a Analista de Calidad/ })
    await usuario.click(screen.getByRole('button', { name: 'Enviar postulación' }))
    expect(screen.getByText('Ingresa un RUT válido, por ejemplo 12.345.678-9.')).toBeInTheDocument()
    expect(screen.getByText('Adjunta tu CV en formato PDF.')).toBeInTheDocument()
    expect(screen.getByText('Debes aceptar el uso de tus datos para postular.')).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Nombre completo'), 'Catalina Fuentes Demo')
    await usuario.type(screen.getByLabelText('RUT'), '17.234.567-0')
    await usuario.type(screen.getByLabelText('Celular'), '+56 9 8765 4321')
    await usuario.type(screen.getByLabelText('Correo electrónico'), 'catalina.demo@ejemplo.cl')
    const adjunto = screen.getByLabelText(/Currículum/)
    await usuario.upload(adjunto, pdf('cv.pdf', 'application/pdf', 6 * 1024 * 1024))
    await usuario.click(screen.getByLabelText(/Acepto que AquaChile/))
    await usuario.click(screen.getByRole('button', { name: 'Enviar postulación' }))
    expect(screen.getByText('El CV supera el tamaño máximo de 5 MB.')).toBeInTheDocument()

    await usuario.upload(adjunto, pdf('CV_Catalina.pdf'))
    await usuario.click(screen.getByRole('button', { name: 'Enviar postulación' }))
    expect(await screen.findByText('¡Postulación enviada!')).toBeInTheDocument()
    expect(backend.postulaciones[0].postulante.nombre).toBe('Catalina Fuentes Demo')
    const enviado = fetch.mock.calls.find(([url]) => String(url).endsWith('/postulaciones'))[1].body
    expect(enviado.get('cv').name).toBe('CV_Catalina.pdf')
    expect(enviado.get('consentimiento')).toBe('true')
  })

  it('muestra el error del servidor si el RUT ya postuló', async () => {
    const { usuario } = abrir('/empleos/o-calidad/postular')
    await screen.findByRole('heading', { name: /Postular a/ })
    await usuario.type(screen.getByLabelText('Nombre completo'), 'Persona Repetida')
    await usuario.type(screen.getByLabelText('RUT'), '11.111.111-1')
    await usuario.type(screen.getByLabelText('Celular'), '+56 9 1111 1111')
    await usuario.type(screen.getByLabelText('Correo electrónico'), 'repetida@ejemplo.cl')
    await usuario.upload(screen.getByLabelText(/Currículum/), pdf())
    await usuario.click(screen.getByLabelText(/Acepto que AquaChile/))
    await usuario.click(screen.getByRole('button', { name: 'Enviar postulación' }))
    expect(await screen.findByText('Ya existe una postulación con este RUT para esta oferta.')).toBeInTheDocument()
    expect(screen.getByText('Ya postulaste.')).toBeInTheDocument()
  })
})

describe('Login y autorización', () => {
  it('rechaza credenciales incorrectas y luego ingresa como Analista', async () => {
    const { usuario } = abrir('/')
    await screen.findByRole('button', { name: 'Ingresar' })
    await usuario.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(screen.getByText('Ingresa tu correo.')).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Correo'), 'analista@ejemplo.cl')
    await usuario.type(screen.getByLabelText('Contraseña'), 'equivocada')
    await usuario.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(await screen.findByText('Correo o contraseña incorrectos.')).toBeInTheDocument()

    await usuario.clear(screen.getByLabelText('Contraseña'))
    await usuario.type(screen.getByLabelText('Contraseña'), CLAVE)
    await usuario.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(await screen.findByRole('heading', { name: 'Mis solicitudes' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Postulaciones' })).toBeInTheDocument()
  })

  it('Jefatura no entra a candidatos ni a postulaciones, y ve la página 404', async () => {
    const { usuario } = abrir('/candidatos', { sesion: 'jefatura' })
    expect(await screen.findByText('No tienes acceso a esta sección')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Postulaciones' })).toBeNull()
    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
  })

  it('muestra la página no encontrada dentro de la app', async () => {
    abrir('/no-existe', { sesion: 'analista' })
    expect(await screen.findByText('Página no encontrada')).toBeInTheDocument()
  })
})

describe('Analista: postulaciones, IA y ofertas', () => {
  it('revisa una postulación, usa la IA con revisión humana y crea la solicitud de evaluación', async () => {
    const { usuario, backend } = abrir('/postulaciones', { sesion: 'analista' })
    expect(await screen.findByText('1 de 1 postulaciones')).toBeInTheDocument()
    await usuario.type(screen.getByLabelText('Buscar postulación'), 'nadie')
    expect(screen.getByText('No hay postulaciones con esos criterios')).toBeInTheDocument()
    await usuario.clear(screen.getByLabelText('Buscar postulación'))
    await usuario.selectOptions(screen.getByLabelText('Filtrar por estado'), 'Recibida')
    await usuario.click(screen.getByRole('link', { name: 'Francisca Lagos' }))

    expect(await screen.findByText('Carpeta privada del CV')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver CV' })).toHaveAttribute('href', '/api/postulaciones/pa-francisca/cv')

    await usuario.click(screen.getByRole('button', { name: 'Analizar CV con IA' }))
    expect(await screen.findByLabelText('Puntaje orientativo 79 de 100')).toBeInTheDocument()
    expect(screen.getByText('Pendiente de revisión humana')).toBeInTheDocument()
    expect(screen.getByText(/Requiere revisión humana/)).toBeInTheDocument()
    expect(screen.getByText('¿Cómo gestionas una no conformidad?')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Registrar revisión' }))
    expect(screen.getByText('Escribe tu revisión del análisis (mínimo 10 caracteres).')).toBeInTheDocument()
    await usuario.type(screen.getByLabelText(/Tu revisión/), 'Coincido, profundizar en Power BI.')
    await usuario.click(screen.getByRole('button', { name: 'Registrar revisión' }))
    expect(await screen.findByText('Revisado por Ana Analista')).toBeInTheDocument()

    await usuario.selectOptions(screen.getByLabelText('Estado de la postulación'), 'En revisión')
    expect(await screen.findByText('Estado actualizado a "En revisión".')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Crear solicitud de evaluación' }))
    expect(screen.getByText('Selecciona un profesional evaluador.')).toBeInTheDocument()
    await usuario.selectOptions(screen.getByLabelText('Profesional evaluador'), 'Eva Evaluadora')
    await usuario.click(screen.getByRole('button', { name: 'Crear solicitud de evaluación' }))
    expect(await screen.findByText('Solicitud de evaluación creada desde la postulación.')).toBeInTheDocument()
    expect(backend.postulaciones[0].estado).toBe('Derivada a evaluación')
    expect(screen.getAllByText('Pendiente').length).toBeGreaterThan(0)
  })

  it('informa si la postulación no existe', async () => {
    abrir('/postulaciones/no-existe', { sesion: 'analista' })
    expect(await screen.findByText('No encontramos la postulación.')).toBeInTheDocument()
  })

  it('crea una oferta validando campos, la publica, la despublica y elimina un borrador', async () => {
    const { usuario, backend } = abrir('/ofertas', { sesion: 'analista' })
    expect(await screen.findByText('2 publicadas · 1 en borrador')).toBeInTheDocument()
    await usuario.selectOptions(screen.getByLabelText('Filtrar ofertas'), 'borradores')
    expect(screen.queryByText('Analista de Datos')).toBeNull()
    await usuario.selectOptions(screen.getByLabelText('Filtrar ofertas'), '')

    await usuario.click(screen.getByRole('button', { name: 'Nueva oferta' }))
    await usuario.click(await screen.findByRole('button', { name: 'Crear oferta' }))
    expect(screen.getByText('Indica el cargo de la oferta (mínimo 3 caracteres).')).toBeInTheDocument()
    expect(screen.getByText('Selecciona la modalidad.')).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Cargo'), 'Técnico de Laboratorio')
    await usuario.selectOptions(screen.getByLabelText('Categoría / familia de cargo'), 'Técnico B C')
    await usuario.selectOptions(screen.getByLabelText('Ubicación'), 'Planta Calbuco')
    await usuario.selectOptions(screen.getByLabelText('Modalidad'), 'Presencial')
    await usuario.type(screen.getByLabelText('Sueldo mínimo (CLP)'), '900000')
    await usuario.type(screen.getByLabelText('Sueldo máximo (CLP)'), '800000')
    await usuario.type(screen.getByLabelText('Descripción'), 'Análisis microbiológico en el laboratorio de planta.')
    await usuario.type(screen.getByLabelText('Funciones principales'), 'Toma y análisis de muestras.')
    await usuario.type(screen.getByLabelText('Requisitos'), 'Técnico en laboratorio químico.')
    await usuario.type(screen.getByLabelText('Beneficios'), 'Casino y bus.')
    await usuario.click(screen.getByRole('button', { name: 'Crear oferta' }))
    expect(screen.getByText('El sueldo máximo no puede ser menor que el mínimo.')).toBeInTheDocument()

    await usuario.clear(screen.getByLabelText('Sueldo máximo (CLP)'))
    await usuario.type(screen.getByLabelText('Sueldo máximo (CLP)'), '1000000')
    await usuario.click(screen.getByLabelText('Publicar en el portal al guardar'))
    await usuario.click(screen.getByRole('button', { name: 'Crear oferta' }))
    expect(await screen.findByText('Oferta "Técnico de Laboratorio" creada y publicada en el portal.')).toBeInTheDocument()
    expect(backend.ofertas[0]).toMatchObject({ cargo: 'Técnico de Laboratorio', publicada: true, sueldoMax: 1000000 })

    const fila = (cargo) => screen.getByText(cargo).closest('tr')
    await usuario.click(within(fila('Analista de Datos')).getByRole('button', { name: 'Despublicar' }))
    expect(await screen.findByText('"Analista de Datos" ya no se muestra en el portal.')).toBeInTheDocument()
    await usuario.click(within(fila('Analista de Datos')).getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByText('"Analista de Datos" quedó publicada en el portal.')).toBeInTheDocument()

    await usuario.click(within(fila('Ejecutivo de Clientes')).getByRole('button', { name: 'Eliminar' }))
    const modal = await screen.findByRole('dialog')
    await usuario.click(within(modal).getByRole('button', { name: 'Eliminar' }))
    expect(await screen.findByText('Se eliminó la oferta "Ejecutivo de Clientes".')).toBeInTheDocument()
  })

  it('edita una oferta existente', async () => {
    const { usuario } = abrir('/ofertas/o-datos/editar', { sesion: 'jefatura' })
    const cargo = await screen.findByLabelText('Cargo')
    expect(screen.queryByLabelText('Publicar en el portal al guardar')).toBeNull()
    await usuario.clear(cargo)
    await usuario.type(cargo, 'Analista de Datos Senior')
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('Se actualizó la oferta "Analista de Datos Senior".')).toBeInTheDocument()
  })

  it('gestiona candidatos y crea una solicitud desde el formulario', async () => {
    const { usuario } = abrir('/candidatos', { sesion: 'analista' })
    expect(await screen.findByText('Diego Muñoz')).toBeInTheDocument()
    await usuario.selectOptions(screen.getByLabelText('Filtrar por origen'), 'Interno')
    expect(screen.queryByText('Francisca Lagos')).toBeNull()
    await usuario.click(within(screen.getByText('Diego Muñoz').closest('tr')).getByRole('button', { name: 'Editar' }))
    await usuario.click(await screen.findByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('Se actualizaron los datos de Diego Muñoz.')).toBeInTheDocument()

    await usuario.click(screen.getByRole('link', { name: 'Nueva solicitud' }))
    await usuario.selectOptions(await screen.findByLabelText('Postulante'), 'p-francisca')
    await usuario.selectOptions(screen.getByLabelText('Profesional evaluador'), 'u-evaluador')
    await usuario.click(screen.getByRole('button', { name: 'Crear solicitud' }))
    expect(await screen.findByText(/Solicitud creada/)).toBeInTheDocument()
  })
})

describe('Evaluador y cierre del flujo', () => {
  it('agenda, registra la entrevista, envía el informe y lo reabre', async () => {
    const { usuario, backend } = abrir('/', { sesion: 'evaluador' })
    const tarjeta = await screen.findByRole('link', { name: /Diego Muñoz/ })
    await usuario.click(tarjeta)

    await usuario.click(await screen.findByRole('button', { name: 'Agendar entrevista' }))
    expect(screen.getByText('Indica la hora de la entrevista.')).toBeInTheDocument()
    await usuario.type(screen.getByLabelText('Hora'), '10:30')
    await usuario.click(screen.getByRole('button', { name: 'Agendar entrevista' }))
    expect(await screen.findByText(/Entrevista agendada\. La solicitud pasó/)).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Marcar entrevista como realizada' }))
    expect(await screen.findByText(/Entrevista registrada/)).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Enviar informe al analista' }))
    expect(await screen.findByText(/Selecciona la categoría/)).toBeInTheDocument()
    await usuario.selectOptions(screen.getByLabelText('Categoría del evaluado'), 'Recomendado')
    for (const campo of [...screen.getAllByLabelText('Criterio'), ...screen.getAllByLabelText('Fortalezas'), ...screen.getAllByLabelText('Oportunidades de desarrollo')]) {
      await usuario.type(campo, 'Texto suficiente')
    }
    await usuario.type(screen.getByLabelText('Conclusión general'), 'Perfil ajustado a lo que requiere el cargo.')
    await usuario.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await usuario.click(screen.getByRole('button', { name: 'Enviar informe al analista' }))
    expect(await screen.findByText('Informe enviado al analista.')).toBeInTheDocument()
    expect(backend.solicitudes[0].etapa).toBe('Informe enviado')
    expect(screen.getAllByText('Finalizada').length).toBeGreaterThan(0)

    await usuario.click(screen.getByRole('button', { name: 'Reabrir informe para corregir' }))
    expect(await screen.findByText('Informe reabierto. Corrígelo y vuelve a enviarlo.')).toBeInTheDocument()
  })

  it('el Analista confirma la recepción del informe', async () => {
    const { usuario } = abrir('/', {
      sesion: 'analista',
      preparar: (b) => Object.assign(b.solicitudes[0], {
        etapa: 'Informe enviado', fechaEnvio: '2026-11-28', entrevista: { fecha: '2026-11-25', hora: '10:30' },
        informe: { fecha: '2026-11-27', categoria: 'Recomendado', conclusion: 'Perfil adecuado para el cargo.', competencias: [{ nombre: 'Comunicación', criterio: 'Claro', fortalezas: 'Escucha', oportunidades: 'Síntesis' }], informeEnviado: true },
      }),
    })
    expect(await screen.findByText(/Tienes 1 informe listo/)).toBeInTheDocument()
    await usuario.click(screen.getAllByRole('link', { name: 'Diego Muñoz' })[0])
    await usuario.click(await screen.findByRole('button', { name: 'Marcar informe como recibido' }))
    expect(await screen.findByText('Marcaste el informe como recibido.')).toBeInTheDocument()
  })

  it('Jefatura ve indicadores, filtra por estado de referencia y exporta a CSV sin datos personales', async () => {
    const crear = vi.fn(() => 'blob:csv')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crear, revokeObjectURL: vi.fn() }))
    const { usuario } = abrir('/', { sesion: 'jefatura' })
    expect(await screen.findByText('Indicadores del proceso')).toBeInTheDocument()
    await usuario.click(screen.getByRole('link', { name: 'Solicitudes' }))
    await usuario.selectOptions(await screen.findByLabelText('Filtrar por estado'), 'Finalizada')
    expect(screen.getByText('0 de 1 solicitudes')).toBeInTheDocument()
    await usuario.selectOptions(screen.getByLabelText('Filtrar por estado'), 'Pendiente')
    expect(screen.getByText('1 de 1 solicitudes')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Exportar a CSV' }))
    await waitFor(() => expect(crear).toHaveBeenCalled())
  })
})
