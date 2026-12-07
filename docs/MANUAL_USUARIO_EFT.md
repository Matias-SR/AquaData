---
title: "AquaData · Manual de usuario"
subtitle: "Reclutamiento y evaluación psicolaboral · AquaChile"
lang: es
---

# 1. Qué es AquaData

AquaData reúne en un solo lugar el proceso de **Reclutamiento y Selección** de AquaChile:

* publicar ofertas;
* recibir postulaciones con CV;
* solicitar la evaluación psicolaboral;
* agendar la entrevista en **Google Calendar con Meet**;
* registrar notas y el informe;
* seguir el avance hasta el cierre.

Todos los datos de esta versión son **ficticios**.

| Perfil | Qué hace |
|---|---|
| Postulante (sin cuenta) | Busca ofertas y postula con su CV en el portal público |
| Analista de Reclutamiento | Gestiona ofertas y postulaciones, crea solicitudes, agenda y hace seguimiento |
| Profesional Evaluador | Agenda y realiza la entrevista, toma notas y redacta el informe |
| Jefatura | Consulta indicadores, el Kanban y la agenda; administra usuarios. No modifica evaluaciones |

# 2. Portal público de empleos

**Dirección:** `/empleos`. No requiere iniciar sesión.

## 2.1 Buscar y ver una oferta

Escribe en el buscador o filtra por **categoría** y **modalidad**. Cada tarjeta muestra la ubicación, la fecha de publicación, la **fecha de cierre** de postulaciones, la renta y las **vacantes**.

![Portal de empleos](capturas-eft/01-portal.png)

Con **Ver detalle** se abren la descripción, las funciones, los requisitos, los beneficios, la renta, las vacantes y las fechas.

![Detalle de la oferta](capturas-eft/02-oferta-detalle.png)

## 2.2 Postular

1. Presiona **Postular**.
2. Completa nombre, RUT, celular y correo. El sistema valida cada campo y muestra el error junto al campo que corresponde.
3. Adjunta tu **CV en PDF (máximo 5 MB)**.
4. Acepta el uso de tus datos y presiona **Enviar postulación**.

Recibirás un **folio** y un **correo de confirmación**. Al mismo tiempo, el sistema crea tu **carpeta privada** con el CV.

![Formulario de postulación](capturas-eft/03-postular.png)

# 3. Acceso interno

Entra en `/login` con tu **correo corporativo @aquachile.cl**. Hay dos formas:

* **Correo y contraseña.**
* **Ingresar con cuenta corporativa (Microsoft Entra ID):** es una simulación académica del acceso corporativo de AquaChile.

![Inicio de sesión](capturas-eft/04-login.png)

![Acceso corporativo simulado](capturas-eft/05-entra-id.png)

La primera vez que entras se abre un **tutorial guiado** que explica tu menú paso a paso. Lo puedes repetir con el botón **Tutorial** del menú lateral.

![Tutorial guiado](capturas-eft/06-tutorial-analista.png)

# 4. Analista de Reclutamiento

## 4.1 Ofertas laborales

En **Ofertas laborales** puedes **crear** (borrador o publicada), **editar**, **publicar**, **despublicar**, **cerrar** y **eliminar** (solo si no tiene postulaciones). Cada oferta muestra su estado (Borrador, Publicada, Despublicada o Cerrada) y sus fechas.

Para **cerrar** una oferta, elige el motivo: falta de cupos, vacantes cubiertas o decisión administrativa. La oferta sale del portal y quienes seguían en revisión reciben un **correo respetuoso** que les informa el cierre.

![Cerrar oferta](capturas-eft/08-cerrar-oferta.png)

## 4.2 Postulaciones y carpeta privada

En **Postulaciones** abres cada caso:

* ves la **carpeta privada** (`Nombre_código`) y el CV, que no tiene enlace público;
* cambias el estado de la postulación. Si eliges "No continúa", se envía un correo respetuoso al postulante;
* pides el **análisis de IA** y registras tu revisión;
* creas la **solicitud de evaluación**.

![Postulación](capturas-eft/09-postulacion.png)

**Apoyo de IA:** entrega un resumen, fortalezas, brechas, preguntas sugeridas y un puntaje **orientativo**. Usa tres criterios: experiencia 40 %, requisitos 35 % y competencias 25 %. Queda "Pendiente de revisión humana" hasta que escribas tu comentario. **La IA no decide:** la decisión es siempre tuya.

## 4.3 Crear la solicitud

En **Nueva solicitud** eliges al postulante, el cargo, el **evaluador** y el **plazo comprometido** (por defecto 10 días). El evaluador recibe un aviso por correo.

![Nueva solicitud](capturas-eft/10-nueva-solicitud.png)

## 4.4 Tablero Kanban

El tablero muestra las columnas **Pendiente → En proceso → Finalizada**, con el responsable, el plazo y una etiqueta roja **Atrasada** cuando el plazo venció. Arrastra una tarjeta a la siguiente columna o usa sus botones:

* **A "En proceso":** se abre la agenda para crear la entrevista con Meet.
* **A "Finalizada":** solo lo hace el evaluador, al enviar el informe.

![Kanban del analista](capturas-eft/07-kanban-analista.png)

## 4.5 Correos enviados

**Correos enviados** registra cada aviso: el evento que lo generó, el destinatario, el resultado (Enviado, Error u Omitido) y el motivo del error. En modo prueba, todos llegan a la casilla autorizada aquadata26@gmail.com con el asunto `[Prueba]`.

![Registro de correos](capturas-eft/11-correos.png)

# 5. Profesional Evaluador

## 5.1 Agendar la entrevista con Google Meet

En la solicitud, el panel **Entrevista · Google Calendar y Meet** permite elegir fecha, hora (de 08:00 a 19:59) y duración. Al presionar **Agendar con Google Meet**:

* se crea el evento en Google Calendar con su enlace de Meet;
* el candidato y el evaluador reciben la invitación;
* la reserva queda guardada y la solicitud pasa a **En proceso**.

Desde el mismo panel puedes:

* **Reprogramar:** mueve el mismo evento, sin duplicarlo, y avisa al candidato;
* **Verificar con Google:** comprueba que la reserva coincide con el calendario;
* **Unirse a Google Meet.**

## 5.2 Notas en tiempo real y transcripción

Durante la entrevista, escribe en **Notas de la entrevista**: se guardan solas cada pocos segundos y quedan en PDF en la carpeta privada.

Si el candidato **autoriza** el registro, marca la casilla y usa **Dictar / transcribir** (funciona en Chrome o Edge). También puedes subir una transcripción en PDF o TXT desde **Carpeta privada**. El sistema no la acepta sin la autorización.

![Solicitud del evaluador](capturas-eft/13-solicitud-evaluador.png)

## 5.3 Registrar la entrevista e informar

1. Presiona **Marcar entrevista como realizada**. El candidato recibe un aviso de avance.
2. Completa el informe por competencias. Puedes **Guardar borrador**.
3. Presiona **Enviar informe al analista**. El informe queda en **PDF en la carpeta** y el analista recibe un aviso **sin adjuntos**.
4. Si detectas un error, puedes **reabrirlo** mientras el analista no lo haya recibido.

## 5.4 Bitácora

En **Bitácora y observaciones** registras los hechos del proceso. La bitácora también guarda automáticamente la agenda, las reasignaciones y los documentos, con su autor y fecha.

# 6. Jefatura (solo consulta)

## 6.1 Panel de gestión

El panel muestra, con datos reales:

* postulaciones, pendientes, entrevistas agendadas, en curso, finalizadas y **casos atrasados**;
* la carga de trabajo por evaluador;
* la lista de atrasos con sus días;
* las próximas entrevistas;
* los resultados de los informes, las ofertas y los correos.

Puedes **filtrar** por evaluador y por período.

![Panel de Jefatura](capturas-eft/14-panel-jefatura.png)

## 6.2 Kanban, agenda y solicitudes

Jefatura ve el **Kanban en modo consulta**, sin mover tarjetas. También ve la **agenda** sin enlaces de Meet y las solicitudes con su bitácora, sin RUT, contacto ni documentos. Puede **exportar** el listado de solicitudes a CSV.

![Kanban en modo consulta](capturas-eft/15-kanban-jefatura.png)

## 6.3 Usuarios

En **Administrar usuarios** se crean, editan, desactivan y reactivan las cuentas internas, siempre con el dominio **@aquachile.cl**.

# 7. Agenda de entrevistas

**Agenda** muestra las entrevistas por día, con su estado (Agendada, Reprogramada o Realizada) y el botón **Meet**. El evaluador ve solo las suyas.

![Agenda](capturas-eft/12-agenda.png)

# 8. Preguntas frecuentes

* **No me llegó el correo.** Revisa en **Correos enviados** si quedó con estado "Error" y su motivo. En modo prueba, todos los correos llegan a aquadata26@gmail.com.
* **La reserva dice "guardada solo en AquaData".** Google Calendar no estaba configurado cuando se agendó. Al reprogramarla con la integración activa, se crea el evento con Meet.
* **No puedo mover una tarjeta.** El tablero explica el motivo: el proceso avanza en orden y solo el evaluador asignado finaliza su solicitud.
* **No puedo ingresar.** Usa tu correo @aquachile.cl. Tras varios intentos fallidos, el acceso se bloquea por 15 minutos.
