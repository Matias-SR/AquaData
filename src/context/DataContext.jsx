import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api.js'
import { useAuth } from './AuthContext.jsx'
import { documentosPorFamilia } from '../utils/estados.js'

const DataContext = createContext(null)

// La API entrega la solicitud con nombres "de backend"; aquí se adapta a lo que usan las pantallas.
export function mapSolicitud(s, candidatos = []) {
  const candidato = candidatos.find((c) => c.id === s.postulanteId)
  return {
    id: s.id,
    candidatoId: s.postulanteId,
    postulacionId: s.postulacionId ?? null,
    candidato: s.candidato ?? null,
    cargo: s.cargo ?? '',
    familiaCargo: s.familiaCargo ?? '',
    responsableId: s.evaluadorId,
    responsable: s.evaluador,
    creadaPorId: s.analistaId,
    creadaPor: s.analista,
    creadaPorCorreo: s.analistaCorreo ?? '',
    fechaSolicitud: s.fechaSolicitud,
    estado: s.etapa,
    estadoGeneral: s.estadoGeneral,
    observaciones: s.observaciones ?? '',
    entrevista: s.entrevista,
    informe: s.informe,
    fechaEnvio: s.fechaEnvio,
    informeRecibido: !!s.informeRecibido,
    fechaLimite: s.fechaLimite ?? null,
    atrasada: !!s.atrasada,
    diasRestantes: s.diasRestantes ?? null,
    reserva: s.reserva ?? null,
    cv: candidato?.cv || (s.postulacionId ? 'CV del portal AquaData' : 'CV pendiente de vincular'),
    ...documentosPorFamilia(s.familiaCargo),
  }
}

// Jefatura no recibe datos personales: su "lista de candidatos" se arma solo con el nombre.
function candidatosDesdeSolicitudes(solicitudes) {
  const mapa = new Map()
  solicitudes.forEach((s) => {
    if (!mapa.has(s.postulanteId)) mapa.set(s.postulanteId, { id: s.postulanteId, nombre: s.candidato?.nombre ?? '', rut: '' })
  })
  return [...mapa.values()]
}

export function DataProvider({ children }) {
  const { usuario, cargando: authCargando } = useAuth()
  const [candidatos, setCandidatos] = useState([])
  const [solicitudes, setSolicitudes] = useState([])
  const [evaluadores, setEvaluadores] = useState([])
  const [ofertas, setOfertas] = useState([])
  const [postulaciones, setPostulaciones] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const rol = usuario?.rol

  // "silencioso" recarga sin mostrar la pantalla de carga: así la página abierta no se desmonta
  // y conserva sus mensajes y formularios después de guardar.
  const cargar = useCallback(async ({ silencioso = false } = {}) => {
    if (!rol) {
      setCandidatos([]); setSolicitudes([]); setEvaluadores([]); setOfertas([]); setPostulaciones([])
      setLoading(false)
      return
    }
    if (!silencioso) setLoading(true)
    setError('')
    try {
      const conCandidatos = rol !== 'jefatura'
      const [postulantesApi, solicitudesApi, directorio, ofertasApi, postulacionesApi] = await Promise.all([
        conCandidatos ? api.get('/postulantes') : Promise.resolve(null),
        api.get('/solicitudes'),
        api.get('/usuarios/directorio'),
        rol !== 'evaluador' ? api.get('/ofertas') : Promise.resolve([]),
        rol === 'analista' ? api.get('/postulaciones') : Promise.resolve([]),
      ])
      const lista = postulantesApi ?? candidatosDesdeSolicitudes(solicitudesApi)
      setCandidatos(lista)
      setSolicitudes(solicitudesApi.map((s) => mapSolicitud(s, lista)))
      setEvaluadores(directorio.filter((p) => p.rol === 'evaluador'))
      setOfertas(ofertasApi)
      setPostulaciones(postulacionesApi)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [rol])

  useEffect(() => {
    if (!authCargando) cargar()
  }, [authCargando, cargar])

  const recargarSilencioso = () => cargar({ silencioso: true })

  const datosCandidato = (c) => ({
    rut: c.rut.trim(), nombre: c.nombre.trim(), correo: c.correo.trim(), telefono: c.telefono.trim(),
    cargo: c.cargo.trim(), familiaCargo: c.familiaCargo, origen: c.origen, ubicacion: c.ubicacion, referido: !!c.referido,
  })

  const agregarCandidato = async (candidato) => {
    const nuevo = await api.post('/postulantes', datosCandidato(candidato))
    setCandidatos((actuales) => [nuevo, ...actuales])
    return nuevo
  }

  const actualizarCandidato = async (id, cambios) => {
    const actual = candidatos.find((c) => c.id === id) ?? {}
    const actualizado = await api.put(`/postulantes/${id}`, datosCandidato({ ...actual, ...cambios }))
    setCandidatos((actuales) => actuales.map((c) => (c.id === id ? actualizado : c)))
    return actualizado
  }

  const agregarSolicitud = async (solicitud) => {
    const creada = await api.post('/solicitudes', {
      postulanteId: solicitud.candidatoId,
      postulacionId: solicitud.postulacionId || undefined,
      cargo: solicitud.cargo.trim(),
      familiaCargo: solicitud.familiaCargo,
      evaluadorId: solicitud.responsableId,
      observaciones: solicitud.observaciones || '',
      ...(solicitud.fechaLimite ? { fechaLimite: solicitud.fechaLimite } : {}),
    })
    await recargarSilencioso()
    return mapSolicitud(creada, candidatos)
  }

  // Traduce cada cambio de la interfaz al endpoint del flujo que corresponde.
  const actualizarSolicitud = async (id, cambios) => {
    const actual = solicitudes.find((s) => s.id === id)
    if (!actual) throw new Error('No encontramos la solicitud que intentas actualizar.')

    if (['cargo', 'familiaCargo', 'responsableId', 'observaciones', 'fechaLimite'].some((campo) => cambios[campo] !== undefined)) {
      await api.put(`/solicitudes/${id}`, {
        cargo: cambios.cargo ?? actual.cargo,
        familiaCargo: cambios.familiaCargo ?? actual.familiaCargo,
        evaluadorId: cambios.responsableId ?? actual.responsableId,
        observaciones: cambios.observaciones ?? actual.observaciones,
        fechaLimite: cambios.fechaLimite ?? actual.fechaLimite,
      })
    }
    if (cambios.entrevista) {
      // Crea el evento en Google Calendar con Meet, o reprograma el mismo evento si ya existía.
      const { fecha, hora, duracionMin } = cambios.entrevista
      const cuerpo = { fecha, hora, ...(duracionMin ? { duracionMin: Number(duracionMin) } : {}) }
      if (actual.reserva) await api.put(`/solicitudes/${id}/reserva`, cuerpo)
      else await api.post(`/solicitudes/${id}/reserva`, cuerpo)
    } else if (cambios.informe) {
      await api.put(`/solicitudes/${id}/informe`, { ...cambios.informe, enviar: cambios.estado === 'Informe enviado' })
    } else if (cambios.estado === 'Entrevista realizada') {
      await api.patch(`/solicitudes/${id}/etapa`, { etapa: 'Entrevista realizada' })
    } else if (cambios.informeRecibido === true) {
      await api.patch(`/solicitudes/${id}/recibido`)
    }
    await recargarSilencioso()
    return true
  }

  const guardarOferta = async (id, oferta) => {
    const guardada = id ? await api.put(`/ofertas/${id}`, oferta) : await api.post('/ofertas', oferta)
    setOfertas((actuales) => (id ? actuales.map((o) => (o.id === id ? guardada : o)) : [guardada, ...actuales]))
    return guardada
  }

  const cambiarPublicacion = async (id, publicada) => {
    const actualizada = await api.patch(`/ofertas/${id}/publicacion`, { publicada })
    setOfertas((actuales) => actuales.map((o) => (o.id === id ? actualizada : o)))
    return actualizada
  }

  const cerrarOferta = async (id, motivo) => {
    const cerrada = await api.patch(`/ofertas/${id}/cierre`, { motivo })
    setOfertas((actuales) => actuales.map((o) => (o.id === id ? cerrada : o)))
    return cerrada
  }

  const eliminarOferta = async (id) => {
    await api.delete(`/ofertas/${id}`)
    setOfertas((actuales) => actuales.filter((o) => o.id !== id))
  }

  const candidatoPorId = useCallback((id) => candidatos.find((c) => String(c.id) === String(id)), [candidatos])
  const solicitudPorId = useCallback((id) => solicitudes.find((s) => String(s.id) === String(id)), [solicitudes])
  const ofertaPorId = useCallback((id) => ofertas.find((o) => String(o.id) === String(id)), [ofertas])

  const value = useMemo(() => ({
    candidatos, solicitudes, evaluadores, ofertas, postulaciones, loading, error, recargar: cargar, refrescar: recargarSilencioso,
    agregarCandidato, actualizarCandidato, agregarSolicitud, actualizarSolicitud,
    guardarOferta, cambiarPublicacion, cerrarOferta, eliminarOferta,
    candidatoPorId, solicitudPorId, ofertaPorId,
  }), [candidatos, solicitudes, evaluadores, ofertas, postulaciones, loading, error, cargar]) // eslint-disable-line react-hooks/exhaustive-deps

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  return useContext(DataContext)
}
