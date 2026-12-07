// Punto único de entrada para todas las páginas del proyecto.
// Cada ruta de App.jsx se sirve desde un archivo de esta carpeta.
export { default as Login } from './Login.jsx'
export { default as Inicio } from './Inicio.jsx'
export { default as Candidatos } from './Candidatos.jsx'
export { default as CandidatoForm } from './CandidatoForm.jsx'
export { default as Solicitudes } from './Solicitudes.jsx'
export { default as SolicitudForm } from './SolicitudForm.jsx'
export { default as SolicitudDetalle } from './SolicitudDetalle.jsx'
export { default as NoEncontrada } from './NoEncontrada.jsx'

// Vistas de inicio según el rol.
export { default as AnalistaInicio } from './inicio/AnalistaInicio.jsx'
export { default as EvaluadorInicio } from './inicio/EvaluadorInicio.jsx'
export { default as JefaturaInicio } from './inicio/JefaturaInicio.jsx'

export { default as Usuarios } from './jefatura/Usuarios.jsx'

// EA3: portal público, ofertas y postulaciones.
export { default as PortalLayout } from './publico/PortalLayout.jsx'
export { default as Portal } from './publico/Portal.jsx'
export { default as OfertaPublica } from './publico/OfertaPublica.jsx'
export { default as Postular } from './publico/Postular.jsx'
export { default as Ofertas } from './ofertas/Ofertas.jsx'
export { default as OfertaForm } from './ofertas/OfertaForm.jsx'
export { default as Postulaciones } from './postulaciones/Postulaciones.jsx'
export { default as PostulacionDetalle } from './postulaciones/PostulacionDetalle.jsx'

// EFT: gestión interna (Kanban, agenda de Google Meet y registro de correos).
export { default as Kanban } from './gestion/Kanban.jsx'
export { default as Agenda } from './gestion/Agenda.jsx'
export { default as Notificaciones } from './gestion/Notificaciones.jsx'
