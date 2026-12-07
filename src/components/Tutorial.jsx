import { useEffect, useState } from 'react'
import { Button } from 'react-bootstrap'

// Recorrido guiado para los perfiles internos: explica la navegación y las acciones básicas.
// Resalta cada opción del menú (atributo data-tour) y se puede repetir desde el botón "Tutorial".
export const PASOS = {
  analista: [
    { titulo: 'Bienvenida a AquaData', texto: 'Este recorrido te muestra cómo gestionar el proceso completo: desde la oferta hasta el informe psicolaboral.' },
    { destino: 'menu-ofertas', titulo: 'Ofertas laborales', texto: 'Crea ofertas en borrador, publícalas en el portal, despublícalas o ciérralas por falta de cupos o decisión administrativa.' },
    { destino: 'menu-postulaciones', titulo: 'Postulaciones', texto: 'Cada postulación crea una carpeta privada con el CV. Puedes pedir un análisis de IA orientativo, que siempre requiere tu revisión.' },
    { destino: 'menu-solicitudes-nueva', titulo: 'Nueva solicitud', texto: 'Crea la solicitud de evaluación, asigna al evaluador y fija el plazo. El evaluador recibe un aviso por correo.' },
    { destino: 'menu-kanban', titulo: 'Tablero Kanban', texto: 'Sigue cada caso en Pendiente → En proceso → Finalizada. Al mover una tarjeta se ejecuta la acción real (por ejemplo, agendar con Meet).' },
    { destino: 'menu-agenda', titulo: 'Agenda', texto: 'Entrevistas creadas en Google Calendar con enlace de Meet. Se pueden consultar y reprogramar desde cada solicitud.' },
    { destino: 'menu-notificaciones', titulo: 'Correos', texto: 'Registro de todos los avisos enviados con Resend, con su resultado o error.' },
    { destino: 'boton-tutorial', titulo: 'Repetir el tutorial', texto: 'Puedes volver a ver este recorrido cuando quieras con este botón.' },
  ],
  evaluador: [
    { titulo: 'Bienvenida a AquaData', texto: 'Aquí gestionas las evaluaciones psicolaborales que te asignan.' },
    { destino: 'menu-kanban', titulo: 'Tu tablero Kanban', texto: 'Tus solicitudes en Pendiente, En proceso y Finalizada, con su plazo. Las atrasadas se marcan en rojo.' },
    { destino: 'menu-solicitudes', titulo: 'Tus solicitudes', texto: 'En cada solicitud agendas la entrevista con Google Meet, tomas notas en tiempo real (con dictado autorizado) y redactas el informe.' },
    { destino: 'menu-agenda', titulo: 'Agenda', texto: 'Tus próximas entrevistas con el enlace de Meet para unirte.' },
    { destino: 'boton-tutorial', titulo: 'Repetir el tutorial', texto: 'Vuelve a ver este recorrido cuando quieras.' },
  ],
  jefatura: [
    { titulo: 'Bienvenida a AquaData', texto: 'Tu perfil es de consulta: sigues la gestión sin modificar evaluaciones.' },
    { destino: 'menu-inicio', titulo: 'Panel de gestión', texto: 'Indicadores con datos reales: postulaciones, pendientes, entrevistas, en curso, finalizadas y casos atrasados. Filtra por evaluador y período.' },
    { destino: 'menu-kanban', titulo: 'Kanban en modo consulta', texto: 'Ves el avance de cada caso y su responsable, sin poder mover tarjetas.' },
    { destino: 'menu-agenda', titulo: 'Agenda', texto: 'Entrevistas programadas de todo el equipo.' },
    { destino: 'menu-notificaciones', titulo: 'Correos', texto: 'Resultado de cada aviso enviado por el sistema.' },
    { destino: 'menu-usuarios', titulo: 'Usuarios', texto: 'Administra las cuentas internas con dominio @aquachile.cl.' },
    { destino: 'boton-tutorial', titulo: 'Repetir el tutorial', texto: 'Vuelve a ver este recorrido cuando quieras.' },
  ],
}

const claveVisto = (usuarioId) => `aquadata_tutorial_${usuarioId}`

export function tutorialVisto(usuarioId) {
  try { return localStorage.getItem(claveVisto(usuarioId)) === 'si' } catch { return false }
}

function marcarVisto(usuarioId) {
  try { localStorage.setItem(claveVisto(usuarioId), 'si') } catch { /* navegación privada: se mostrará otra vez */ }
}

export default function Tutorial({ usuario, abierto, onCerrar }) {
  const pasos = PASOS[usuario.rol] ?? []
  const [indice, setIndice] = useState(0)
  const paso = pasos[indice]

  useEffect(() => { if (abierto) setIndice(0) }, [abierto])

  // Resalta el elemento del paso actual y lo trae a la vista.
  useEffect(() => {
    if (!abierto || !paso?.destino) return undefined
    const elemento = document.querySelector(`[data-tour="${paso.destino}"]`)
    if (!elemento) return undefined
    elemento.classList.add('tour-resaltado')
    elemento.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    return () => elemento.classList.remove('tour-resaltado')
  }, [abierto, paso])

  useEffect(() => {
    if (!abierto) return undefined
    const alPresionar = (ev) => { if (ev.key === 'Escape') cerrar() }
    document.addEventListener('keydown', alPresionar)
    return () => document.removeEventListener('keydown', alPresionar)
  })

  if (!abierto || !paso) return null

  function cerrar() {
    marcarVisto(usuario.id)
    onCerrar()
  }
  const ultimo = indice === pasos.length - 1

  return (
    <div className="tutorial" role="dialog" aria-modal="false" aria-labelledby="tutorial-titulo" aria-describedby="tutorial-texto">
      <div className="small text-secondary mb-1">Paso {indice + 1} de {pasos.length}</div>
      <h2 id="tutorial-titulo" className="h6">{paso.titulo}</h2>
      <p id="tutorial-texto" className="small mb-3">{paso.texto}</p>
      <div className="d-flex justify-content-between gap-2">
        <Button size="sm" variant="link" className="px-0" onClick={cerrar}>Saltar</Button>
        <div className="d-flex gap-2">
          {indice > 0 && <Button size="sm" variant="outline-secondary" onClick={() => setIndice(indice - 1)}>Anterior</Button>}
          <Button size="sm" onClick={() => (ultimo ? cerrar() : setIndice(indice + 1))}>{ultimo ? 'Terminar' : 'Siguiente'}</Button>
        </div>
      </div>
    </div>
  )
}
