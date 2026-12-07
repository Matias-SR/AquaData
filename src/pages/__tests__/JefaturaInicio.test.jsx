import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import JefaturaInicio from '../inicio/JefaturaInicio.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock('../../lib/api.js', () => ({ api }))
vi.mock('../../context/DataContext.jsx', () => ({
  useData: () => ({ evaluadores: [{ id: 'e1', nombre: 'Patricio Soto' }, { id: 'e2', nombre: 'Daniela Ruiz' }] }),
}))

const DASHBOARD = {
  resumen: { postulaciones: 12, postulacionesUltimaSemana: 4, pendientes: 3, entrevistasAgendadas: 2, enCurso: 4, finalizadas: 3, atrasadas: 2, vencenEn3Dias: 1 },
  solicitudes: { total: 10, porEstadoGeneral: { Pendiente: 3, 'En proceso': 4, Finalizada: 3 }, resultados: [{ resultado: 'Recomendado', total: 2 }], diasPromedioHastaInforme: 6.3 },
  porEvaluador: [
    { id: 'e1', nombre: 'Patricio Soto', pendientes: 2, enProceso: 2, finalizadas: 2, atrasadas: 2, entrevistasProximas: 1, carga: 4 },
    { id: 'e2', nombre: 'Daniela Ruiz', pendientes: 1, enProceso: 2, finalizadas: 1, atrasadas: 0, entrevistasProximas: 1, carga: 3 },
  ],
  atrasadas: [{ id: 's1', candidato: 'Sebastián Pino', cargo: 'Técnico', evaluador: 'Patricio Soto', estadoGeneral: 'Pendiente', diasAtraso: 3 }],
  proximasEntrevistas: [{ id: 's2', candidato: 'Diego Muñoz', cargo: 'Técnico', evaluador: 'Patricio Soto', fecha: '2026-12-10', hora: '10:00', conMeet: true }],
  notificaciones: { enviados: 8, errores: 1, omitidos: 0 },
  ofertas: { publicadas: 5, cerradas: 1, cupos: 21 },
  postulacionesPorOferta: [{ cargo: 'Analista de Calidad', total: 3 }],
}

function renderPanel() {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><JefaturaInicio /></MemoryRouter>)
  return userEvent.setup()
}

const tarjeta = (titulo) => screen.getByText(titulo).closest('.stat')

describe('Panel de gestión de Jefatura', () => {
  beforeEach(() => {
    api.get.mockReset()
    api.get.mockResolvedValue(DASHBOARD)
  })

  it('muestra los indicadores calculados por el backend', async () => {
    renderPanel()
    expect(await screen.findByText('Casos atrasados')).toBeInTheDocument()
    expect(within(tarjeta('Postulaciones')).getByText('12')).toBeInTheDocument()
    expect(within(tarjeta('Entrevistas agendadas')).getByText('2')).toBeInTheDocument()
    expect(within(tarjeta('Casos atrasados')).getByText('1 vencen en 3 días')).toBeInTheDocument()
    expect(tarjeta('Casos atrasados')).toHaveClass('stat-alerta')
    expect(screen.getByText('6.3')).toBeInTheDocument()
    expect(screen.getByText('5 publicadas · 1 cerradas · 21 vacantes abiertas')).toBeInTheDocument()
  })

  it('muestra la carga por evaluador, los atrasos y las próximas entrevistas', async () => {
    renderPanel()
    expect(await screen.findByLabelText('Patricio Soto: 2 pendientes, 2 en proceso, 2 finalizadas')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sebastián Pino' })).toHaveAttribute('href', '/solicitudes/s1')
    expect(screen.getByText('3 día(s)')).toBeInTheDocument()
    expect(screen.getByText('Patricio Soto · Google Meet')).toBeInTheDocument()
  })

  it('filtra por evaluador y período, y limpia los filtros', async () => {
    const usuario = renderPanel()
    await screen.findByText('Casos atrasados')
    await usuario.selectOptions(screen.getByLabelText('Evaluador / responsable'), 'e2')
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/dashboard?evaluadorId=e2'))
    await usuario.type(screen.getByLabelText('Solicitudes desde'), '2026-11-01')
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/dashboard?evaluadorId=e2&desde=2026-11-01'))
    await usuario.click(screen.getByRole('button', { name: 'Limpiar' }))
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/dashboard'))
  })

  it('muestra estados vacíos sin datos', async () => {
    api.get.mockResolvedValue({
      ...DASHBOARD, porEvaluador: [], atrasadas: [], proximasEntrevistas: [], postulacionesPorOferta: [],
      solicitudes: { ...DASHBOARD.solicitudes, resultados: [], diasPromedioHastaInforme: null },
      resumen: { ...DASHBOARD.resumen, atrasadas: 0 },
    })
    renderPanel()
    expect(await screen.findByText('No hay casos atrasados.')).toBeInTheDocument()
    expect(screen.getByText('No hay entrevistas próximas.')).toBeInTheDocument()
    expect(screen.getByText('Aún no hay informes enviados.')).toBeInTheDocument()
    expect(screen.getByText('—')).toBeInTheDocument()
    expect(tarjeta('Casos atrasados')).not.toHaveClass('stat-alerta')
  })

  it('informa el error si el servidor no responde', async () => {
    api.get.mockRejectedValue(new Error('No hay conexión con el servidor de AquaData.'))
    renderPanel()
    expect(await screen.findByText('No hay conexión con el servidor de AquaData.')).toBeInTheDocument()
  })
})
