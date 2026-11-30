import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthProvider, useAuth } from '../AuthContext.jsx'
import { ErrorApi } from '../../lib/api.js'

// El backend se simula: AuthProvider solo habla con /auth/me, /auth/login y /auth/logout.
const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../lib/api.js', async (original) => ({ ...(await original()), api }))

const ANALISTA = { id: 'u1', nombre: 'Analista de Prueba', correo: 'analista@ejemplo.cl', rol: 'analista' }

function Sesion() {
  const { usuario, cargando, etiquetaRol, can, login, logout } = useAuth()
  const [error, setError] = useState('')
  if (cargando) return <p>Verificando sesión</p>
  return (
    <>
      <p>Usuario: {usuario?.nombre ?? 'ninguno'}</p>
      <p>Rol: {etiquetaRol || 'sin rol'}</p>
      <p>Puede ver postulantes: {can('candidatos:ver') ? 'sí' : 'no'}</p>
      <p>Puede gestionar ofertas: {can('ofertas:gestionar') ? 'sí' : 'no'}</p>
      <button type="button" onClick={() => login(' analista@ejemplo.cl ', 'clave').catch((e) => setError(e.message))}>Ingresar</button>
      <button type="button" onClick={() => logout()}>Salir</button>
      {error && <p>Error: {error}</p>}
    </>
  )
}

const renderSesion = () => render(<AuthProvider><Sesion /></AuthProvider>)

describe('AuthProvider (JWT en cookie httpOnly)', () => {
  beforeEach(() => {
    api.get.mockRejectedValue(new ErrorApi(401, { mensaje: 'Debes iniciar sesión.' }))
    api.post.mockResolvedValue(null)
  })
  afterEach(() => vi.clearAllMocks())

  it('sin sesión vigente termina de cargar sin usuario ni permisos', async () => {
    renderSesion()
    expect(await screen.findByText('Usuario: ninguno')).toBeInTheDocument()
    expect(screen.getByText('Puede ver postulantes: no')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/auth/me')
  })

  it('recupera la sesión desde la cookie y entrega rol y permisos', async () => {
    api.get.mockResolvedValue({ usuario: ANALISTA })
    renderSesion()
    expect(await screen.findByText('Usuario: Analista de Prueba')).toBeInTheDocument()
    expect(screen.getByText('Rol: Analista de Reclutamiento')).toBeInTheDocument()
    expect(screen.getByText('Puede ver postulantes: sí')).toBeInTheDocument()
    expect(screen.getByText('Puede gestionar ofertas: sí')).toBeInTheDocument()
  })

  it('inicia sesión con el correo sin espacios', async () => {
    api.post.mockResolvedValueOnce({ usuario: ANALISTA, token: 'jwt' })
    renderSesion()
    await screen.findByText('Usuario: ninguno')

    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    expect(await screen.findByText('Usuario: Analista de Prueba')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/auth/login', { correo: 'analista@ejemplo.cl', password: 'clave' })
  })

  it('informa el error cuando las credenciales son incorrectas', async () => {
    api.post.mockRejectedValueOnce(new ErrorApi(401, { mensaje: 'Correo o contraseña incorrectos.' }))
    renderSesion()
    await screen.findByText('Usuario: ninguno')

    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    expect(await screen.findByText('Error: Correo o contraseña incorrectos.')).toBeInTheDocument()
  })

  it('cierra la sesión en el backend y en la interfaz al salir', async () => {
    api.get.mockResolvedValue({ usuario: ANALISTA })
    renderSesion()
    await screen.findByText('Usuario: Analista de Prueba')

    await userEvent.click(screen.getByRole('button', { name: 'Salir' }))

    expect(await screen.findByText('Usuario: ninguno')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/auth/logout')
  })
})
