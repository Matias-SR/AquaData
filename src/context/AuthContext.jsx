import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../lib/api.js'

// Misma tabla de permisos que el backend (backend/src/middlewares/auth.js).
// Aquí solo decide qué se muestra; la autorización real la hace la API en cada petición.
const PERMISOS = {
  analista: [
    'ofertas:ver', 'ofertas:gestionar', 'postulaciones:ver', 'ia:usar', 'cv:descargar',
    'candidatos:ver', 'candidatos:escribir', 'solicitudes:crear', 'solicitudes:editar', 'informe:recibir',
    'dashboard:ver', 'agenda:ver', 'agenda:gestionar', 'bitacora:escribir', 'archivos:ver', 'notificaciones:ver',
  ],
  evaluador: [
    'entrevista:gestionar', 'informe:redactar', 'cv:descargar', 'agenda:ver', 'agenda:gestionar',
    'bitacora:escribir', 'archivos:ver', 'archivos:subir',
  ],
  // Jefatura consulta: indicadores, Kanban, agenda, ofertas y correos. No modifica evaluaciones.
  jefatura: ['ofertas:ver', 'solicitudes:exportar', 'dashboard:ver', 'agenda:ver', 'notificaciones:ver', 'usuarios:administrar'],
}

export const DOMINIO_CORPORATIVO = 'aquachile.cl'

export function tienePermiso(rol, permiso) {
  return (PERMISOS[rol] ?? []).includes(permiso)
}

const ROLES = {
  analista: 'Analista de Reclutamiento',
  evaluador: 'Profesional Evaluador',
  jefatura: 'Jefatura',
}

export const RESUMEN_ROL = {
  analista: [
    'Publicar, despublicar y cerrar ofertas; revisar las postulaciones del portal',
    'Crear solicitudes con plazo, asignar evaluadores y agendar entrevistas con Google Meet',
    'Seguir el proceso en el Kanban, la bitácora y el registro de correos',
  ],
  evaluador: [
    'Ver tus solicitudes en el Kanban y agendar o reprogramar entrevistas con Meet',
    'Tomar notas durante la entrevista (con dictado autorizado) en la carpeta privada',
    'Redactar, guardar y enviar el informe psicolaboral',
  ],
  jefatura: [
    'Consultar indicadores por evaluador, plazos y casos atrasados',
    'Ver el Kanban, la agenda y las bitácoras sin modificar evaluaciones',
    'Administrar las cuentas de usuario y exportar solicitudes a CSV',
  ],
}

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null)
  const [cargando, setCargando] = useState(true)

  // Al abrir la app se pregunta al backend si la cookie de sesión sigue vigente.
  useEffect(() => {
    let activo = true
    api.get('/auth/me')
      .then((datos) => { if (activo) setUsuario(datos.usuario) })
      .catch(() => { if (activo) setUsuario(null) })
      .finally(() => { if (activo) setCargando(false) })
    return () => { activo = false }
  }, [])

  const login = async (correo, clave) => {
    const datos = await api.post('/auth/login', { correo: correo.trim(), password: clave })
    setUsuario(datos.usuario)
    return datos.usuario
  }

  // Acceso corporativo con Microsoft Entra ID (simulado): el "proveedor" entrega un id_token
  // y el backend lo valida antes de abrir la sesión con su propio JWT.
  const loginCorporativo = async (correo, clave) => {
    const { idToken } = await api.post('/auth/entra/autorizar', { correo: correo.trim(), password: clave })
    const datos = await api.post('/auth/entra/callback', { idToken })
    setUsuario(datos.usuario)
    return datos.usuario
  }

  const logout = async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      setUsuario(null)
    }
  }

  const can = (permiso) => !!usuario && tienePermiso(usuario.rol, permiso)

  return (
    <AuthContext.Provider value={{
      usuario,
      cargando,
      login,
      loginCorporativo,
      logout,
      can,
      etiquetaRol: usuario ? ROLES[usuario.rol] ?? usuario.rol : '',
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
