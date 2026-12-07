import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Button, Col, Row } from 'react-bootstrap'
import { useData } from '../context/DataContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import EstadoBadge from '../components/EstadoBadge.jsx'
import EstadoGeneralBadge from '../components/EstadoGeneralBadge.jsx'
import AlertaTemporal from '../components/AlertaTemporal.jsx'
import InformeEditor from '../components/InformeEditor.jsx'
import InformeVista from '../components/InformeVista.jsx'
import ReservaPanel from '../components/ReservaPanel.jsx'
import BitacoraPanel from '../components/BitacoraPanel.jsx'
import CarpetaPanel from '../components/CarpetaPanel.jsx'
import NotasEntrevista from '../components/NotasEntrevista.jsx'
import NotificacionesSolicitud from '../components/NotificacionesSolicitud.jsx'
import { ESTADOS, formatearFecha, hoyISO } from '../utils/estados.js'
import { puedeEditarSolicitud } from '../utils/flujo.js'
import { useMensajeNavegacion } from '../hooks/useMensajeNavegacion.js'

const exito = (texto) => ({ variant: 'success', texto })
const fallo = (texto) => ({ variant: 'danger', texto })

export function TextoPlazo({ solicitud }) {
  if (!solicitud.fechaLimite) return '—'
  if (solicitud.estado === 'Informe enviado') return `${formatearFecha(solicitud.fechaLimite)} · cumplido`
  if (solicitud.atrasada) return <span className="text-danger fw-semibold">{formatearFecha(solicitud.fechaLimite)} · atrasada {Math.abs(solicitud.diasRestantes)} día(s)</span>
  return `${formatearFecha(solicitud.fechaLimite)} · quedan ${solicitud.diasRestantes} día(s)`
}

export default function SolicitudDetalle() {
  const { id } = useParams()
  const { solicitudPorId, candidatoPorId, actualizarSolicitud } = useData()
  const { usuario, can } = useAuth()
  const solicitud = solicitudPorId(id)
  const mensajeInicial = useMensajeNavegacion()
  const [mensaje, setMensaje] = useState(mensajeInicial ? exito(mensajeInicial) : null)
  // Cada cambio del flujo vuelve a cargar la bitácora, la carpeta y los correos.
  const [version, setVersion] = useState(0)
  const avanzar = () => setVersion((v) => v + 1)

  if (!solicitud) {
    return (
      <>
        <p className="text-secondary">No encontramos esa solicitud.</p>
        <Link to="/solicitudes">Volver al listado</Link>
      </>
    )
  }

  const candidato = candidatoPorId(solicitud.candidatoId)
  const indiceActual = ESTADOS.indexOf(solicitud.estado)
  const esEvaluador = can('informe:redactar')
  const esResponsable = esEvaluador && solicitud.responsableId === usuario.id
  const esAnalista = can('solicitudes:editar')
  const { estado } = solicitud

  const ejecutar = async (accion, textoExito) => {
    try {
      await accion()
      setMensaje(exito(textoExito))
      avanzar()
    } catch (error) {
      setMensaje(fallo(`No fue posible guardar: ${error.message}`))
    }
  }

  const agendar = async (entrevista) => {
    await actualizarSolicitud(solicitud.id, { entrevista })
    avanzar()
  }
  const marcarRealizada = () => ejecutar(
    () => actualizarSolicitud(solicitud.id, { estado: 'Entrevista realizada' }),
    'Entrevista registrada. Se avisó al candidato que su proceso sigue avanzando. Ahora puedes redactar el informe.',
  )
  const reabrirInforme = () => ejecutar(
    () => actualizarSolicitud(solicitud.id, { estado: 'Entrevista realizada', informeRecibido: false }),
    'Informe reabierto. Corrígelo y vuelve a enviarlo.',
  )
  const marcarRecibido = () => ejecutar(
    () => actualizarSolicitud(solicitud.id, { informeRecibido: true }),
    'Marcaste el informe como recibido. El proceso quedó finalizado.',
  )
  const guardarBorrador = (informe) => actualizarSolicitud(solicitud.id, { informe })
  // Si falla, el error vuelve al editor, que sigue abierto.
  const enviarInforme = async (informe) => {
    await actualizarSolicitud(solicitud.id, { informe, estado: 'Informe enviado', fechaEnvio: hoyISO(), informeRecibido: false })
    setMensaje(exito('Informe enviado: quedó en la carpeta privada en PDF y se avisó al analista por correo.'))
    avanzar()
  }

  // Acciones que corresponden al rol y a la etapa actual (la agenda tiene su propio panel).
  const acciones = () => {
    if (esEvaluador) {
      if (!esResponsable) return <p className="text-secondary mb-0">Esta solicitud está asignada a {solicitud.responsable}. Puedes verla, pero no modificarla.</p>
      if (estado === 'Evaluación recibida') return <p className="mb-0">Siguiente paso: agenda la entrevista con Google Meet en el panel de abajo.</p>
      if (estado === 'Entrevista agendada') {
        return (
          <>
            <p className="mb-3">Durante la entrevista toma notas abajo. Al terminar, regístrala como realizada.</p>
            <Button onClick={marcarRealizada}>Marcar entrevista como realizada</Button>
          </>
        )
      }
      if (estado === 'Entrevista realizada') return <p className="mb-0">La entrevista ya se realizó. Completa el informe más abajo y envíalo al analista.</p>
      return (
        <>
          <p className="mb-3">El informe fue enviado el {formatearFecha(solicitud.fechaEnvio)} y el analista recibió el aviso por correo. Si detectas un error, puedes reabrirlo.</p>
          {!solicitud.informeRecibido && <Button variant="outline-secondary" onClick={reabrirInforme}>Reabrir informe para corregir</Button>}
        </>
      )
    }
    if (esAnalista) {
      if (estado === 'Informe enviado') {
        return solicitud.informeRecibido
          ? <p className="mb-0">Ya marcaste este informe como recibido. Proceso finalizado.</p>
          : (
            <>
              <p className="mb-3">El informe está listo. Revísalo abajo o en la carpeta privada y confirma que lo recibiste.</p>
              <Button onClick={marcarRecibido}>Marcar informe como recibido</Button>
            </>
          )
      }
      return (
        <>
          <p className="mb-3">El evaluador {solicitud.responsable} está a cargo. Mientras el informe no se envíe, puedes corregir los datos, el plazo o agendar la entrevista.</p>
          {puedeEditarSolicitud(solicitud) && <Button as={Link} to={`/solicitudes/${solicitud.id}/editar`} variant="outline-secondary">Editar solicitud</Button>}
        </>
      )
    }
    return <p className="text-secondary mb-0">Jefatura consulta el avance de la solicitud; no puede modificar la evaluación.</p>
  }

  const mostrarEditor = esResponsable && estado === 'Entrevista realizada'
  const mostrarVista = !mostrarEditor && solicitud.informe && (estado === 'Informe enviado' || esEvaluador)
  const mostrarNotas = esResponsable && ['Entrevista agendada', 'Entrevista realizada'].includes(estado)
  const puedeAgendar = can('agenda:gestionar') && (esResponsable || esAnalista)

  return (
    <>
      <Link to="/solicitudes" className="small">← Volver a solicitudes</Link>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 my-3">
        <div>
          <h1 className="h3 mb-1">{candidato?.nombre ?? solicitud.candidato?.nombre ?? 'Candidato'}</h1>
          <p className="text-secondary mb-0">{solicitud.cargo} · {solicitud.familiaCargo}</p>
        </div>
        <div className="d-flex gap-2 align-items-center">
          {solicitud.atrasada && <Badge bg="danger">Atrasada</Badge>}
          <EstadoGeneralBadge etapa={estado} />
          <EstadoBadge estado={estado} />
        </div>
      </div>

      <ol className="etapas" aria-label="Avance de la solicitud">
        {ESTADOS.map((e, i) => (
          <li key={e} className={i < indiceActual ? 'hecha' : i === indiceActual ? 'actual' : ''} aria-current={i === indiceActual ? 'step' : undefined}>{e}</li>
        ))}
      </ol>

      {mensaje && (
        <AlertaTemporal variant={mensaje.variant} duracion={mensaje.variant === 'success' ? 7000 : undefined} desplazar className="mt-3" onClose={() => setMensaje(null)}>
          {mensaje.texto}
        </AlertaTemporal>
      )}

      <Row className="g-4 mt-1">
        <Col lg={5}>
          <section className="bloque h-100">
            <h2 className="h6 mb-3">Datos de la solicitud</h2>
            <dl className="datos mb-0">
              <dt>Solicitada por</dt>
              <dd>{solicitud.creadaPor} el {formatearFecha(solicitud.fechaSolicitud)}</dd>
              <dt>Profesional evaluador (responsable)</dt>
              <dd>{solicitud.responsable}</dd>
              <dt>Plazo comprometido</dt>
              <dd><TextoPlazo solicitud={solicitud} /></dd>
              {candidato?.rut && (<><dt>RUT</dt><dd>{candidato.rut}</dd></>)}
              {candidato?.correo && (<><dt>Contacto</dt><dd>{candidato.correo} · {candidato.telefono}</dd></>)}
              <dt>Aspectos a indagar</dt>
              <dd>{solicitud.observaciones || 'Sin indicaciones.'}</dd>
              <dt>Documentos de referencia</dt>
              <dd className="small">{solicitud.plantillaInforme} · {solicitud.pautaEntrevista}</dd>
            </dl>
          </section>
        </Col>
        <Col lg={7}>
          <section className="bloque h-100">
            <h2 className="h6 mb-3">Qué puedes hacer aquí</h2>
            {acciones()}
          </section>
        </Col>
      </Row>

      <div className="mt-4">
        <ReservaPanel key={`${solicitud.id}-${solicitud.reserva?.actualizadaEn ?? 'nueva'}`} solicitud={solicitud}
          puedeGestionar={puedeAgendar} onAgendar={agendar} onMensaje={setMensaje} />
      </div>

      {mostrarNotas && <div className="mt-4"><NotasEntrevista solicitudId={solicitud.id} onGuardado={avanzar} /></div>}

      <div className="mt-4">
        {mostrarEditor && (
          <InformeEditor key={`${solicitud.id}-${solicitud.estado}`} solicitud={solicitud} onGuardarBorrador={guardarBorrador} onEnviar={enviarInforme} />
        )}
        {mostrarVista && <InformeVista informe={solicitud.informe} candidato={candidato} solicitud={solicitud} />}
      </div>

      <Row className="g-4 mt-1">
        {can('archivos:ver') && (
          <Col lg={6}>
            <CarpetaPanel solicitudId={solicitud.id} puedeSubir={esResponsable && estado !== 'Evaluación recibida'} version={version} />
          </Col>
        )}
        <Col lg={can('archivos:ver') ? 6 : 12}>
          <BitacoraPanel solicitudId={solicitud.id} puedeEscribir={can('bitacora:escribir') && (esAnalista || esResponsable)} version={version} />
        </Col>
      </Row>

      {can('notificaciones:ver') && <div className="mt-4"><NotificacionesSolicitud solicitudId={solicitud.id} version={version} /></div>}
    </>
  )
}
