import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Usuarios from '../jefatura/Usuarios.jsx'
import { ErrorApi } from '../../lib/api.js'

// Se simula el cliente de la API: nunca se llama al backend real.
const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() } }))
vi.mock('../../lib/api.js', async (original) => ({ ...(await original()), api }))
vi.mock('../../context/AuthContext.jsx', () => ({ useAuth: () => ({ usuario: { id: 'jefatura-1' } }) }))

const USUARIOS = [
  { id: 'jefatura-1', nombre: 'Jefa de Prueba', correo: 'jefa@aquachile.cl', rol: 'jefatura', activo: true },
  { id: 'a1', nombre: 'Analista de Prueba', correo: 'analista@aquachile.cl', rol: 'analista', activo: true },
]

async function abrirCreacion() {
  render(<Usuarios />)
  const usuario = userEvent.setup()
  await screen.findByText('No se encontraron usuarios.')
  await usuario.click(screen.getByRole('button', { name: '+ Nuevo usuario' }))
  return { usuario, modal: await screen.findByRole('dialog') }
}

async function completarFormulario(usuario, modal) {
  await usuario.type(within(modal).getByLabelText('Nombre completo'), 'Usuario de Prueba')
  await usuario.type(within(modal).getByLabelText('Correo electrónico'), 'usuario@aquachile.cl')
  await usuario.type(within(modal).getByLabelText('Contraseña inicial'), 'clave-segura')
  await usuario.click(within(modal).getByRole('button', { name: 'Crear usuario' }))
}

describe('Administración de usuarios', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset())
    api.get.mockResolvedValue([])
  })

  it('muestra los mensajes de error propios y no llama a la API cuando el formulario está vacío', async () => {
    const { usuario, modal } = await abrirCreacion()
    await usuario.click(within(modal).getByRole('button', { name: 'Crear usuario' }))

    expect(within(modal).getByText(/Ingresa el nombre completo/)).toBeInTheDocument()
    expect(within(modal).getByText(/Ingresa un correo válido/)).toBeInTheDocument()
    expect(within(modal).getByText('La contraseña inicial debe tener al menos 8 caracteres.')).toBeInTheDocument()
    expect(within(modal).getByLabelText('Nombre completo')).toHaveClass('is-invalid')
    expect(api.post).not.toHaveBeenCalled()
  })

  it('crea la cuenta con POST /usuarios y lo confirma', async () => {
    const { usuario, modal } = await abrirCreacion()
    api.post.mockResolvedValueOnce({ id: 'nuevo' })

    await completarFormulario(usuario, modal)

    expect(await screen.findByText(/El usuario se creó correctamente/)).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/usuarios', expect.objectContaining({ correo: 'usuario@aquachile.cl', rol: 'analista', password: 'clave-segura' }))
  })

  it('muestra dentro del formulario el error que devuelve el servidor', async () => {
    const { usuario, modal } = await abrirCreacion()
    api.post.mockRejectedValueOnce(new ErrorApi(409, { codigo: 'CONFLICTO', mensaje: 'Ya existe un registro con esos datos.' }))

    await completarFormulario(usuario, modal)

    expect(await within(modal).findByText('Ya existe un registro con esos datos.')).toBeInTheDocument()
    expect(screen.queryByText(/El usuario se creó correctamente/)).toBeNull()
  })

  it('lista usuarios, edita uno y lo desactiva con confirmación', async () => {
    api.get.mockResolvedValue(USUARIOS)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    api.put.mockResolvedValue({})
    api.patch.mockResolvedValue({})
    render(<Usuarios />)
    const usuario = userEvent.setup()
    const fila = (await screen.findByText('Analista de Prueba')).closest('tr')

    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }))
    const modal = await screen.findByRole('dialog')
    await usuario.clear(within(modal).getByLabelText('Nombre completo'))
    await usuario.type(within(modal).getByLabelText('Nombre completo'), 'Analista Editada')
    await usuario.click(within(modal).getByRole('button', { name: /Guardar/ }))
    expect(await screen.findByText('Los datos del usuario se actualizaron.')).toBeInTheDocument()
    expect(api.put).toHaveBeenCalledWith('/usuarios/a1', expect.objectContaining({ nombre: 'Analista Editada' }))

    await usuario.click(within(screen.getByText('Analista de Prueba').closest('tr')).getByRole('button', { name: 'Desactivar' }))
    expect(api.patch).toHaveBeenCalledWith('/usuarios/a1/activo', { activo: false })
    expect(await screen.findByText('Usuario desactivado.')).toBeInTheDocument()
  })

  it('informa si no se pudo cargar el listado', async () => {
    api.get.mockRejectedValue(new Error('No hay conexión con el servidor de AquaData.'))
    render(<Usuarios />)
    expect(await screen.findByText(/No hay conexión/)).toBeInTheDocument()
  })
})
