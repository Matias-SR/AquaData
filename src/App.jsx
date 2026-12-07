import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import AppLayout from './components/AppLayout.jsx'
import {
  Login,
  Inicio,
  Candidatos,
  CandidatoForm,
  Solicitudes,
  SolicitudForm,
  SolicitudDetalle,
  Usuarios,
  NoEncontrada,
  PortalLayout,
  Portal,
  OfertaPublica,
  Postular,
  Ofertas,
  OfertaForm,
  Postulaciones,
  PostulacionDetalle,
  Kanban,
  Agenda,
  Notificaciones,
} from './pages/index.js'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {/* Portal público: no requiere iniciar sesión */}
      <Route path="/empleos" element={<PortalLayout />}>
        <Route index element={<Portal />} />
        <Route path=":id" element={<OfertaPublica />} />
        <Route path=":id/postular" element={<Postular />} />
      </Route>
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Inicio />} />
        <Route
          path="candidatos"
          element={
            <ProtectedRoute permiso="candidatos:ver">
              <Candidatos />
            </ProtectedRoute>
          }
        />
        <Route
          path="candidatos/nuevo"
          element={
            <ProtectedRoute permiso="candidatos:escribir">
              <CandidatoForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="candidatos/:id/editar"
          element={
            <ProtectedRoute permiso="candidatos:escribir">
              <CandidatoForm />
            </ProtectedRoute>
          }
        />
        <Route path="solicitudes" element={<Solicitudes />} />
        <Route
          path="solicitudes/nueva"
          element={
            <ProtectedRoute permiso="solicitudes:crear">
              <SolicitudForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="solicitudes/:id/editar"
          element={
            <ProtectedRoute permiso="solicitudes:editar">
              <SolicitudForm />
            </ProtectedRoute>
          }
        />
        <Route path="solicitudes/:id" element={<SolicitudDetalle />} />
        <Route path="kanban" element={<Kanban />} />
        <Route path="agenda" element={<ProtectedRoute permiso="agenda:ver"><Agenda /></ProtectedRoute>} />
        <Route path="notificaciones" element={<ProtectedRoute permiso="notificaciones:ver"><Notificaciones /></ProtectedRoute>} />
        <Route path="ofertas" element={<ProtectedRoute permiso="ofertas:ver"><Ofertas /></ProtectedRoute>} />
        <Route path="ofertas/nueva" element={<ProtectedRoute permiso="ofertas:gestionar"><OfertaForm /></ProtectedRoute>} />
        <Route path="ofertas/:id/editar" element={<ProtectedRoute permiso="ofertas:gestionar"><OfertaForm /></ProtectedRoute>} />
        <Route path="postulaciones" element={<ProtectedRoute permiso="postulaciones:ver"><Postulaciones /></ProtectedRoute>} />
        <Route path="postulaciones/:id" element={<ProtectedRoute permiso="postulaciones:ver"><PostulacionDetalle /></ProtectedRoute>} />
        <Route
          path="usuarios"
          element={
            <ProtectedRoute permiso="usuarios:administrar">
              <Usuarios />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NoEncontrada />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
