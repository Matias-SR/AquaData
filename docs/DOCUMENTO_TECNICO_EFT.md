---
title: "AquaData · Informe técnico"
subtitle: "Evaluación Final Transversal · DSY1104 Desarrollo Full Stack II · Caso AquaChile"
lang: es
---

# 1. Resumen

AquaData es el MVP Full Stack de AquaChile para **centralizar las solicitudes y evaluaciones psicolaborales**. El portal de empleos es la puerta de entrada al proceso, que sigue así:

**oferta → postulación → carpeta privada → solicitud → entrevista en Google Calendar con Meet → informe → cierre.**

En el camino se envían avisos por correo con Resend, el avance se sigue en un tablero Kanban y Jefatura consulta indicadores con datos reales.

| Capa | Tecnología | Carpeta |
|---|---|---|
| Frontend | React 18 + Vite, Bootstrap 5 / react-bootstrap, React Router 6 | `src/` |
| Backend (monolito) | Node.js 20+ con Express 5 | `backend/src/` |
| Base de datos | PostgreSQL en Supabase (producción) · PGlite, PostgreSQL embebido (desarrollo y pruebas) | `backend/db/` |
| Carpeta privada | Disco local (desarrollo) · bucket privado `cvs` de Supabase Storage (producción) | `backend/src/services/almacenamiento.js` |
| Correos | Resend (API REST), solo desde el backend | `backend/src/services/correo.js` |
| Agenda | Google Calendar API v3 con Google Meet (OAuth 2.0 + refresh token) | `backend/src/services/calendario.js` |
| IA | Google Gemini (`gemini-2.5-flash`) | `backend/src/services/ia.js` |
| API | REST + OpenAPI 3.0 con Swagger UI en `/api/docs` | `backend/src/docs/openapi.js` |
| Pruebas | Vitest, Testing Library + user-event, Supertest | `src/**/__tests__`, `backend/tests` |

## 1.1 Mejoras desde la EA3

| Tema | EA3 | EFT |
|---|---|---|
| Correos | Un solo aviso (informe), enviado desde el navegador a través de un reenvío genérico | **7 eventos** enviados desde el backend con plantillas profesionales y **registro de resultado y errores**. El reenvío genérico se eliminó |
| Google Calendar | Token de 1 hora pegado en `.env`, sin Meet y sin guardar | **OAuth con refresh token**, evento con **enlace Meet**, invitados, **reserva guardada** en la base, **consulta y reprogramación** consistentes |
| Carpeta privada | Solo el CV | CV + **informe psicolaboral en PDF** + **notas en tiempo real** + **transcripción autorizada** |
| Seguimiento | Lista y tablero del evaluador | **Kanban** Pendiente → En proceso → Finalizada con acciones reales, **bitácora**, **plazos** y **casos atrasados** |
| Jefatura | Indicadores calculados en el navegador; podía gestionar ofertas | **Solo consulta**, con indicadores del backend, filtros por evaluador y período, carga, atrasos y gráficos |
| Ofertas | Publicar, despublicar y eliminar | + **Cerrar** (falta de cupos, vacantes cubiertas o decisión administrativa), **fecha de cierre** y vacantes visibles |
| Acceso | Correo y contraseña | Dominio **@aquachile.cl** obligatorio + **simulación de Microsoft Entra ID** (OpenID Connect) |
| Ayuda | Banner de rol | **Tutorial guiado** por rol |
| Datos de prueba | Nombres con la palabra "Demo" | Nombres ficticios verosímiles y cuentas `@aquachile.cl` |

# 2. Arquitectura

| Navegador (React) | | Backend monolítico (Express) | | Servicios externos |
|---|---|---|---|---|
| Portal público `/empleos` | → HTTPS → | `/api/public/*` (sin login) | → | PostgreSQL (Supabase) |
| Panel interno (cookie httpOnly) | → HTTPS → | `/api/auth`, `/api/ofertas`, `/api/postulaciones`, `/api/solicitudes`, `/api/reservas`, `/api/notificaciones`, `/api/dashboard` | → | Storage privado (carpetas) |
| | | Middlewares: JWT, permisos por rol, límites de intentos y validaciones | → | Resend · Google Calendar/Meet · Gemini |
| | | `/api/docs` (Swagger UI) | | |

* **Un solo servicio:** el backend expone la API en `/api` y, desplegado, también entrega el frontend compilado (`dist/`). Hay un solo dominio y la cookie viaja con `SameSite=Strict`.
* **Toda la lógica de negocio vive en el backend:** transiciones de etapa, permisos, plazos, carpetas, agenda, correos e indicadores. El frontend valida para orientar al usuario, pero **el backend vuelve a validar todo**.
* **Las claves externas nunca llegan al navegador.** En la EA3 el navegador llamaba a Resend y a Calendar a través de un reenvío; en la EFT esas integraciones son servicios internos del backend y el reenvío se eliminó.

## 2.1 Estructura del backend

| Archivo | Responsabilidad |
|---|---|
| `src/app.js` | Cabeceras de seguridad, CORS, cookies, rutas, Swagger y manejo de errores. Recibe los servicios por inyección, lo que permite usar dobles de prueba |
| `src/config.js` | Variables de entorno (JWT, base de datos, Resend, Google, dominio corporativo, modo prueba) |
| `src/middlewares/auth.js` | JWT y tabla de permisos por rol (`requierePermiso`) |
| `src/routes/solicitudes.js` | Flujo de evaluación, reserva con Meet, bitácora, carpeta, notas y correos de la solicitud |
| `src/routes/agenda.js` | Agenda de reservas y registro de notificaciones |
| `src/routes/dashboard.js` | Indicadores calculados en SQL, con filtros |
| `src/services/correo.js` | Plantillas, envío por Resend, modo prueba y registro de cada intento |
| `src/services/calendario.js` | OAuth (refresh token), eventos con Meet, invitados de prueba y reprogramación |
| `src/services/almacenamiento.js` | Carpeta privada (local o Supabase) y validación de archivos |
| `src/utils/pdfSimple.js` | PDF de texto sin dependencias (informe, notas, transcripción) |

# 3. Modelo de datos

```
perfiles ─┬─< ofertas (creada_por)
          ├─< solicitudes (analista_id, evaluador_id)
          ├─< bitacora (autor_id) · archivos (subido_por) · reservas (creada_por)
          └─< analisis_ia (solicitado_por, revisado_por)

ofertas ──< postulaciones >── postulantes ──< solicitudes ──1 evaluaciones
                 │                               ├──< historial_estados (trigger)
                 ├──< analisis_ia                ├──1 reservas (vigente)
                 └──< archivos >─────────────────┼──< archivos
                                                 ├──< bitacora
                                                 └──< notificaciones
```

| Tabla nueva / cambio | Para qué |
|---|---|
| `ofertas.fecha_cierre`, `cerrada`, `motivo_cierre`, `cerrada_en` | Cierre de la oferta y fecha límite de postulación |
| `solicitudes.fecha_limite` | Plazo comprometido (por defecto 10 días): permite detectar **casos atrasados** |
| `solicitudes.carpeta`, `notas_entrevista` | Carpeta de candidatos sin postulación y texto editable de las notas |
| `archivos` | Documentos de la carpeta: `CV`, `Informe psicolaboral`, `Notas de entrevista`, `Transcripción` |
| `reservas` | Fecha, hora, duración, estado, **id del evento de Google**, **URL de Meet**, URL del evento, invitados y reprogramaciones. Índice único: **una reserva vigente por solicitud** |
| `bitacora` | Observaciones y hechos del proceso con autor y fecha |
| `notificaciones` | Cada correo: evento, destinatario, casilla real, asunto, estado (`Enviado`/`Error`/`Omitido`), id de Resend y error |

La migración `backend/db/migracion_eft.sql` es **idempotente**: se puede ejecutar varias veces. También registra los CV existentes en `archivos`, calcula los plazos de las solicitudes antiguas y renombra las cuentas `@aquadata.cl` a `@aquachile.cl`. Las tablas nuevas tienen **RLS activado sin políticas**: nadie las lee con la clave pública de Supabase, solo el backend.

**Trazabilidad:** el trigger `registrar_historial_estado` guarda cada cambio de etapa con el usuario (`app.usuario_id`) y la fecha. La bitácora agrega el *por qué* (agenda, reasignación, documentos y observaciones).

# 4. API REST y Swagger

La documentación interactiva está en **`/api/docs`** (OpenAPI 3.0, 42 rutas). Para probarla, se ejecuta `POST /auth/login`, se copia el `token` y se pega en **Authorize**.

| Recurso | Operaciones principales |
|---|---|
| Ofertas | `GET/POST /ofertas`, `GET/PUT/DELETE /ofertas/{id}`, `PATCH /ofertas/{id}/publicacion`, `PATCH /ofertas/{id}/cierre` |
| Postulaciones | `POST /public/ofertas/{id}/postulaciones` (multipart), `GET /postulaciones`, `GET /postulaciones/{id}`, `PATCH /postulaciones/{id}/estado` |
| Archivos (carpeta) | `GET /postulaciones/{id}/cv`, `GET/POST /solicitudes/{id}/archivos`, `GET /solicitudes/{id}/archivos/{archivoId}`, `GET/PUT /solicitudes/{id}/notas` |
| Solicitudes | `GET/POST /solicitudes`, `GET/PUT /solicitudes/{id}`, `?atrasadas=true` |
| Reservas | `POST` (agendar), `PUT` (reprogramar), `GET` (consultar, `?sincronizar=true`) en `/solicitudes/{id}/reserva`; `GET /reservas` |
| Estados | `PATCH /solicitudes/{id}/etapa`, `PUT /solicitudes/{id}/informe`, `PATCH /solicitudes/{id}/recibido`, `GET /solicitudes/{id}/historial` |
| Seguimiento | `GET/POST /solicitudes/{id}/bitacora`, `GET /notificaciones`, `GET /dashboard` |

Todos los errores responden `{ codigo, mensaje, detalles? }` con su código HTTP: 400 datos inválidos, 401 sin sesión, 403 sin permiso, 404 no existe, 409 conflicto con el estado actual, 413 o 415 archivo no permitido, 429 demasiados intentos y 503 servicio externo caído.

# 5. Seguridad: JWT, roles, dominio y Entra ID

* **Sesión:** login con bcrypt → JWT HS256 de 8 h (emisor `aquadata-api`, audiencia `aquadata-web`) en una cookie `httpOnly`, `SameSite=Strict` y `Secure` en producción. Swagger usa `Authorization: Bearer`. En cada petición se verifica que el usuario siga activo.
* **Dominio corporativo:** el login, la simulación de Entra ID y la creación de usuarios exigen **@aquachile.cl**.
* **Permisos (backend `middlewares/auth.js`, espejo en `AuthContext`):**

| Rol | Puede |
|---|---|
| Analista | Ofertas (gestionar y cerrar), postulaciones, IA, candidatos, solicitudes, agenda, bitácora, carpeta (ver), correos, indicadores |
| Evaluador | Solo **sus** solicitudes: agenda, entrevista, notas y transcripción, informe, bitácora y carpeta (ver y subir) |
| Jefatura | **Consulta:** indicadores, Kanban, solicitudes (sin RUT ni contacto), bitácora, agenda (sin enlaces de Meet) y registro de correos. Administra usuarios. **No** modifica evaluaciones ni abre CV, informes o notas |

* **Microsoft Entra ID (simulado):** `POST /auth/entra/autorizar` actúa como el proveedor de identidad y emite un `id_token` (5 min) con emisor `https://login.microsoftonline.com/<tenant>/v2.0`, audiencia, `tid`, `oid` y `preferred_username`. `POST /auth/entra/callback` lo valida (firma, emisor, audiencia, tenant, vigencia y dominio), busca el perfil y su rol, y abre la sesión normal. Se desactiva con `ENTRA_SIMULADO=false`.
* **Migración a Entra ID real:**
  1. Registrar la aplicación en el tenant de AquaChile y su URI de redirección.
  2. Reemplazar el paso 1 por el flujo *Authorization Code + PKCE* con MSAL.
  3. Validar el `id_token` con las claves públicas JWKS de Microsoft en vez del secreto simulado.
  4. Mapear grupos o *app roles* de Entra a analista, evaluador y jefatura.
  5. Mantener el JWT propio de sesión.

  El resto del sistema no cambia.

# 6. Carpeta privada

* Al postular se crea la carpeta **`<Nombre_Apellido>_<uuid>`**, asociada a la oferta y a la postulación (`postulaciones.cv_carpeta` y tabla `archivos`). El CV se valida por **extensión, tipo MIME y firma `%PDF-`**, con un máximo de **5 MB**.
* En la misma carpeta quedan el **informe psicolaboral** (PDF generado al enviarlo), las **notas de entrevista** (se guardan solas cada pocos segundos y se regeneran en PDF) y las **transcripciones** (PDF o TXT de hasta 5 MB; el TXT se convierte a PDF).
* **La transcripción exige autorización:** el evaluador confirma que el candidato aceptó. El dictado por voz usa la Web Speech API del navegador y solo se activa con esa confirmación. El backend rechaza la transcripción sin `consentimiento`.
* **Acceso:** ningún archivo tiene URL pública. Se descargan solo por el backend (`Cache-Control: private, no-store`), con sesión y permiso: el analista o el evaluador asignado. Jefatura no tiene acceso. Los correos **nunca adjuntan** CV ni informes.

# 7. Notificaciones con Resend

| Evento | Destinatario | Disparador |
|---|---|---|
| Confirmación de postulación | Postulante | Postulación recibida |
| Nueva postulación | Analistas activos | Postulación recibida |
| Asignación de evaluación | Evaluador | Solicitud creada o reasignada |
| Entrevista agendada / reprogramada | Candidato (y el evaluador recibe la invitación de Calendar) | Reserva creada o movida |
| Avance del proceso | Candidato | Entrevista realizada |
| Informe enviado | Analista | Informe enviado (sin adjunto) |
| Postulación no continúa / cierre del proceso | Postulante | Estado "No continúa" o cierre de la oferta |

* **Plantilla común** HTML + texto (compatible con Gmail y Outlook), con lenguaje respetuoso en rechazos y cierres.
* **Modo prueba** (`NOTIFICACIONES_MODO_PRUEBA=true`): todos los correos van al destinatario autorizado `CORREO_PRUEBA` con el asunto `[Prueba]` y una franja que indica a quién iba dirigido. Las casillas `@aquachile.cl` se redirigen **siempre**, así nunca se escribe a la empresa real.
* **Manejo de errores:** un fallo de Resend **no revierte** la operación de negocio. Queda en `notificaciones` con estado `Error` y su motivo (rechazo, red o tiempo de espera de 15 s), y se ve en **Correos enviados** y en cada solicitud. Sin clave, el estado queda `Omitido`.

# 8. Google Calendar y Meet

1. **Autorización:** OAuth 2.0 de la cuenta de demostración con `GOOGLE_CLIENT_ID/SECRET` y `GOOGLE_REFRESH_TOKEN` (alcance `calendar.events`). El backend renueva el access token cuando vence y lo guarda en memoria. Guía: `docs/GUIA_GOOGLE_CALENDAR.md`.
2. **Agendar** (`POST /solicitudes/{id}/reserva`):
   * Crea el evento con `conferenceData.createRequest` (Meet), zona `America/Santiago`, recordatorios e invitados con `sendUpdates=all`.
   * Los invitados de prueba son alias del destinatario autorizado (`…+candidato@`, `…+evaluador@`).
   * Si Meet se crea con retraso, se vuelve a consultar el evento.
3. **Consistencia:**
   * Primero se llama a Google y solo si responde bien se guarda la reserva y la etapa en **una transacción**. Si Google falla, la API responde 503 y **no cambia nada**.
   * Reprogramar (`PUT`) **mueve el mismo evento** (`PATCH`), sin duplicarlo, y suma `reprogramaciones`.
   * `GET …/reserva?sincronizar=true` compara la fecha guardada con el evento real.
4. **Sin credenciales** (por ejemplo en otro computador del equipo): la reserva se guarda solo en AquaData (`sincronizada=false`) y la interfaz lo avisa. Al reprogramarla con credenciales, se crea el evento.
5. La descripción del evento lleva solo **cargo, nombres y enlace a la solicitud**: nunca RUT, contacto ni CV.

# 9. Kanban, estados y panel de Jefatura

* **Estados de referencia:** Pendiente (Evaluación recibida) → En proceso (Entrevista agendada o realizada) → Finalizada (Informe enviado).
* **Kanban** (`/kanban`): se mueve una tarjeta arrastrándola o con sus botones, y **cada movimiento ejecuta la acción real**:
  * a "En proceso" se agenda con Meet;
  * a "Finalizada" se envía el informe (solo el evaluador asignado);
  * de "Finalizada" a "En proceso" se reabre el informe si el analista aún no lo recibió.
  * Los movimientos no permitidos se explican en pantalla.
  * Filtros por evaluador, texto y atrasadas. Jefatura ve el tablero en modo consulta.
* **Panel de Jefatura** (`GET /dashboard`):
  * **Indicadores:** postulaciones, pendientes, entrevistas agendadas, en curso, finalizadas, casos atrasados y vencimientos en 3 días.
  * **Por evaluador:** carga de trabajo, atrasos, próximas entrevistas y finalizadas.
  * **Listas:** casos atrasados con días de atraso y próximas entrevistas.
  * **Otros:** resultados de informes, días promedio hasta el informe, ofertas y correos.
  * **Filtros:** evaluador y período.

# 10. IA responsable

* **Modelo:** Google Gemini `gemini-2.5-flash`, con respuesta en JSON validada con un esquema y un tiempo máximo de 60 s.
* **Uso:** resumen del CV, fortalezas, brechas, **preguntas sugeridas para la entrevista** y una **estimación orientativa** de correspondencia con el cargo.
* **Criterios y pesos fijos (calculados en el backend, no por la IA):**
  * Experiencia relacionada con el cargo: 40 %
  * Requisitos técnicos y formación: 35 %
  * Competencias transversales para la familia de cargo: 25 %
* **Privacidad:** antes de enviar el texto se quitan RUT, correo y teléfono. Se usan solo CV ficticios.
* **Sesgos y limitaciones:**
  * El modelo puede favorecer CV más largos o mejor redactados.
  * Puede no reconocer equivalencias de títulos o de experiencia informal.
  * Puede reflejar sesgos de su entrenamiento (género, edad u origen inferidos del texto).
  * Solo lee texto: no interpreta CV escaneados.
  * Sus resultados pueden variar entre ejecuciones.

  Por eso el prompt le prohíbe recomendar contratar o descartar y le pide no considerar datos personales.
* **Revisión humana obligatoria:** el análisis queda "Pendiente de revisión humana" hasta que el analista registre un comentario. **No hay descarte automático:** la decisión de derivar o descartar es siempre de una persona.

# 11. Infraestructura, despliegue y variables

* **Despliegue sugerido:** Render (plan gratuito, `render.yaml`) con un solo servicio web, más Supabase (PostgreSQL y Storage privado). Alternativa académica: ejecución local reproducible (sección 12).
* **Limitaciones conocidas:**
  * Render gratuito se suspende tras 15 minutos sin uso: la primera visita tarda unos 50 s.
  * Resend en modo prueba solo entrega a la casilla dueña de la cuenta; para enviar a terceros se necesita un dominio verificado.
  * El refresh token de Google se vence en 7 días si la app de OAuth queda en modo "Prueba". Debe publicarse o regenerarse antes de la presentación.
  * El dictado por voz requiere Chrome o Edge.
  * PGlite es solo para desarrollo y pruebas.
* **Variables** (ver `backend/.env.example`): `JWT_SECRET`, `DATABASE_URL`, `STORAGE_DRIVER`, `SUPABASE_*`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `RESEND_FROM`, `CORREO_PRUEBA`, `NOTIFICACIONES_MODO_PRUEBA`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_CALENDAR_ID`, `APP_URL`, `DOMINIO_CORPORATIVO`, `ENTRA_SIMULADO`, `PLAZO_DIAS_SOLICITUD` y `DEMO_PASSWORD`. Ninguna clave va en el repositorio ni en el frontend.
* **Uso corporativo:** se migraría a Entra ID real, almacenamiento privado de AquaChile (SharePoint/Blob con cifrado), dominio verificado en Resend o en el correo corporativo, Calendar o Teams corporativo, respaldo y retención de datos según la Ley 19.628 y su actualización (Ley 21.719), y registros de auditoría centralizados.

# 12. Puesta en marcha

```bash
# Backend
cd backend && npm install && cp .env.example .env   # completar valores
npm run migrar      # aplica migracion_ea3.sql y migracion_eft.sql en Supabase (no hace falta con PGlite)
npm run seed        # datos ficticios (borra y recrea solo los datos de demo)
npm run dev         # http://localhost:3000/api · Swagger: /api/docs

# Frontend (raíz)
npm install && npm run dev   # http://localhost:5173
```

**Cuentas ficticias:** `analista@aquachile.cl`, `evaluador@aquachile.cl`, `evaluador2@aquachile.cl` y `jefatura@aquachile.cl`. La contraseña es la de `DEMO_PASSWORD`.

# 13. Manejo de fallos

| Falla | Comportamiento |
|---|---|
| Resend caído o rechaza | La operación se guarda igual. El correo queda con estado `Error` y su motivo visible en la interfaz |
| Google Calendar caído o token inválido | 503 con un mensaje claro; no se guarda la reserva ni cambia la etapa |
| Gemini no responde | 503 tras 60 s; el proceso sigue sin IA |
| Error al guardar un archivo | La transacción se revierte: no queda una postulación sin CV ni un informe sin su PDF |
| Base de datos no disponible | `/api/salud` falla (lo detecta el *health check* de Render) y se responde 500 genérico, sin detalles internos |

El plan de mantenimiento y de actualizaciones de seguridad está en `docs/PLAN_MANTENIMIENTO.md`.
