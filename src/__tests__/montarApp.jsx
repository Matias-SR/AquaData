import { vi } from 'vitest'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.jsx'
import { AuthProvider } from '../context/AuthContext.jsx'
import { DataProvider } from '../context/DataContext.jsx'
import { USUARIOS, crearBackendFalso } from './backendFalso.js'

// Monta la app completa (rutas, contextos y páginas) con un backend simulado que responde
// las peticiones HTTP como lo haría la API real.
export function abrir(ruta, { sesion, preparar, tutorial = false } = {}) {
  // El tutorial guiado se abre solo la primera vez; en estas pruebas se marca como visto.
  if (!tutorial) Object.values(USUARIOS).forEach((u) => window.localStorage.setItem(`aquadata_tutorial_${u.id}`, 'si'))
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
  return { backend, usuario: userEvent.setup({ applyAccept: false }) }
}

export const pdf = (nombre = 'cv.pdf', tipo = 'application/pdf', tamano = 2048) => new File([new Uint8Array(tamano)], nombre, { type: tipo })

