import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../lib/api.js'

// Misma tabla de permisos que el backend (backend/src/middlewares/auth.js).
// Aquí solo decide qué se muestra; la autorización real la hace la API en cada petición.
const PERMISOS = {
  analista: [
    'ofertas:gestionar', 'postulaciones:ver', 'ia:usar', 'cv:descargar',
    'candidatos:ver', 'candidatos:escribir', 'solicitudes:crear', 'solicitudes:editar', 'informe:recibir',
  ],
  evaluador: ['entrevista:gestionar', 'informe:redactar', 'cv:descargar'],
  jefatura: ['ofertas:gestionar', 'solicitudes:exportar', 'usuarios:administrar'],
}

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
    'Publicar ofertas y revisar las postulaciones del portal',
    'Registrar candidatos y crear solicitudes de evaluación',
    'Usar la IA como apoyo y confirmar la recepción de informes',
  ],
  evaluador: [
    'Ver las solicitudes que tienes asignadas',
    'Agendar entrevistas y registrar su realización',
    'Redactar, guardar y enviar informes',
  ],
  jefatura: [
    'Supervisar indicadores y resultados del proceso',
    'Administrar ofertas laborales y usuarios',
    'Exportar el listado de solicitudes a CSV',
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
