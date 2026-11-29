---
title: "AquaData · Documento técnico de integración"
subtitle: "Evaluación Parcial 3 · DSY1104 Desarrollo Full Stack II · Caso AquaChile"
lang: es
---

# 1. Resumen

AquaData es el MVP Full Stack de AquaChile para Reclutamiento y Selección. Centraliza **ofertas laborales, postulantes, postulaciones con CV, solicitudes y evaluaciones psicolaborales** en una sola aplicación, con un **portal público** para postular y un **panel interno** protegido con **JWT** para tres roles: Analista de Reclutamiento, Profesional Evaluador y Jefatura.

| Capa | Tecnología | Carpeta |
|---|---|---|
| Frontend | React 18 + Vite, Bootstrap 5 / react-bootstrap, React Router 6 | `src/` |
| Backend (monolito) | Node.js 20+ con Express 5 | `backend/src/` |
| Base de datos | PostgreSQL en Supabase (producción) · PGlite, PostgreSQL embebido (desarrollo y pruebas) | `backend/db/` |
| Almacenamiento de CV | Carpeta privada en disco (desarrollo) · bucket privado `cvs` de Supabase Storage (producción) | `backend/src/services/almacenamiento.js` |
| IA | Google Gemini (`gemini-2.5-flash`) vía API REST | `backend/src/services/ia.js` |
| Documentación de la API | OpenAPI 3.0 con Swagger UI en `/api/docs` | `backend/src/docs/openapi.js` |
| Pruebas | Vitest, Testing Library + user-event, Supertest | `src/**/__tests__`, `backend/tests` |

# 2. Arquitectura

```
 Navegador (React)                  Backend monolítico (Express)                 Servicios
 ───────────────────               ───────────────────────────────              ───────────────────
 Portal público /empleos  ──HTTP──▶ /api/public/*    (sin login)          ┌──▶ PostgreSQL (Supabase)
 Panel interno            ──HTTP──▶ /api/auth/*      (JWT en cookie)      │    tablas + RLS
   src/lib/api.js                   /api/ofertas, /postulaciones,         │
   fetch + credentials              /solicitudes, /postulantes, ...  ─────┼──▶ Storage privado (CV)
                                    middlewares: autenticar, permisos     │
                                    validaciones de negocio               └──▶ Google Gemini (IA)
                                    /api/docs  (Swagger UI)                    Resend · Google Calendar
```

* **Un solo servicio**: el backend expone la API en `/api` y, en producción, también entrega el frontend compilado (`dist/`). Así el navegador habla con **un solo dominio** y la cookie de sesión se puede marcar `SameSite=Strict`.
* **Toda la lógica de negocio está en el backend**: validaciones, transiciones de etapa, permisos, carpetas de CV, cálculo del puntaje de IA e indicadores. El frontend valida para dar una mejor experiencia, pero **el backend vuelve a validar todo**.
* **En desarrollo** Vite (puerto 5173) reenvía `/api` al backend (puerto 3000) con su proxy (`vite.config.js`).

## 2.1 Estructura del backend

| Archivo | Responsabilidad |
|---|---|
| `src/server.js` | Arranca el proceso (`listen`). |
| `src/app.js` | Crea la app Express: cabeceras de seguridad, CORS, cookies, rutas, Swagger y manejo de errores. |
| `src/config.js` | Lee las variables de entorno y valida `JWT_SECRET`. |
| `src/dependencias.js` | Crea la base de datos, el almacenamiento y el servicio de IA según la configuración. |
| `src/db/index.js` | Misma interfaz (`query`, `transaccion`, `exec`) para PostgreSQL (`pg`) y PGlite. |
| `src/middlewares/auth.js` | Firma y verifica JWT, tabla de permisos por rol, `requierePermiso()`. |
| `src/middlewares/errores.js` | Respuestas de error uniformes y traducción de errores de PostgreSQL. |
| `src/middlewares/limite.js` | Límite de intentos (login y postulaciones públicas). |
| `src/routes/*.js` | Un archivo por recurso: auth, publico, ofertas, postulaciones, postulantes, solicitudes, usuarios, dashboard, integraciones. |
| `src/services/almacenamiento.js` | Guardar y leer CV (local, Supabase o memoria) y validar el archivo. |
| `src/services/ia.js` | Prompt, anonimización, llamada a Gemini y cálculo del puntaje. |
| `src/utils/validaciones.js` | Reglas de negocio (RUT módulo 11, ofertas, entrevista, informe, usuarios). |

# 3. Modelo de datos

```
perfiles ─┬─< ofertas (creada_por)
          ├─< solicitudes (analista_id, evaluador_id)
          └─< analisis_ia (solicitado_por, revisado_por)

ofertas ──< postulaciones >── postulantes ──< solicitudes ──1 evaluaciones
                 │                               │
                 └──< analisis_ia                └──< historial_estados
solicitudes.postulacion_id ──▶ postulaciones (la solicitud nace de una postulación)
```

| Tabla | Propósito | Campos clave |
|---|---|---|
| `perfiles` | Usuarios internos y su rol | `correo`, `rol` (analista, evaluador, jefatura), `activo`, `password_hash` (bcrypt) |
| `ofertas` | Ofertas laborales | `cargo`, `familia_cargo`, `ubicacion`, `modalidad` (Presencial, Híbrida, Remota), `fecha_publicacion`, `cupos`, `descripcion`, `funciones`, `requisitos`, `beneficios`, `sueldo_min`, `sueldo_max`, `publicada` |
| `postulantes` | Candidatos internos y externos | `rut`, `nombre_completo`, `correo`, `telefono`, `origen`, `ubicacion` |
| `postulaciones` | Postulación a una oferta con su CV | `oferta_id`, `postulante_id`, `estado` (Recibida, En revisión, Derivada a evaluación, No continúa), `cv_carpeta`, `cv_ruta`, `cv_tipo`, `cv_tamano` · **única por oferta + postulante** |
| `solicitudes` | Solicitud de evaluación psicolaboral | `postulante_id`, `postulacion_id`, `cargo`, `evaluador_id`, `estado` (etapa), `fecha_entrevista`, `hora_entrevista`, `informe_recibido` |
| `evaluaciones` | Informe por competencias | `solicitud_id` (1 a 1), `resultado`, `conclusion`, `competencias` (JSON), `informe_enviado`, `fecha_envio` |
| `historial_estados` | Auditoría de cambios de etapa | `estado_anterior`, `estado_nuevo`, `usuario_id`, `fecha_cambio` (lo llena un trigger) |
| `analisis_ia` | Resultado orientativo de la IA | `puntaje`, `criterios` (JSON con peso y evidencia), `preguntas`, `advertencias`, `revisado`, `revisado_por`, `comentario_revision` |

**Estados de referencia de la pauta.** Las 4 etapas del Planner de AquaChile se agrupan en los 3 estados que pide la evaluación:

| Etapa (detalle) | Estado de referencia |
|---|---|
| Evaluación recibida | **Pendiente** |
| Entrevista agendada · Entrevista realizada | **En proceso** |
| Informe enviado | **Finalizada** |

**Migración.** `backend/db/migracion_ea3.sql` es idempotente: agrega `password_hash`, crea `ofertas`, `postulaciones` y `analisis_ia`, vincula `solicitudes.postulacion_id`, actualiza el trigger del historial y activa **RLS sin políticas** en las tablas nuevas, de modo que nadie puede leerlas con la clave pública de Supabase: solo el backend.

# 4. API REST y Swagger

La documentación interactiva está en **`/api/docs`**, y la especificación en `/api/openapi.json`. Para probar en Swagger: ejecutar `POST /auth/login`, copiar el `token` de la respuesta y pegarlo en **Authorize**.

| Recurso | Endpoints | Acceso |
|---|---|---|
| Autenticación | `POST /auth/login` · `POST /auth/logout` · `GET /auth/me` | Público / sesión |
| Portal público | `GET /public/ofertas?q&familia&modalidad` · `GET /public/ofertas/{id}` · `POST /public/ofertas/{id}/postulaciones` (multipart con `cv`) | Sin login |
| Ofertas | `GET /ofertas` · `POST /ofertas` · `GET/PUT/DELETE /ofertas/{id}` · `PATCH /ofertas/{id}/publicacion` | Analista, Jefatura |
| Postulaciones | `GET /postulaciones` · `GET /postulaciones/{id}` · `PATCH /postulaciones/{id}/estado` · `GET /postulaciones/{id}/cv` | Analista |
| IA | `POST /postulaciones/{id}/analisis-ia` · `PATCH /analisis-ia/{id}/revision` | Analista |
| Postulantes | `GET/POST /postulantes` · `GET/PUT /postulantes/{id}` | Analista (escribe); Evaluador ve solo los asignados |
| Solicitudes | `GET/POST /solicitudes` · `GET/PUT /solicitudes/{id}` · `PATCH …/entrevista` · `PATCH …/etapa` · `PUT …/informe` · `PATCH …/recibido` · `GET …/historial` · `GET …/cv` | Según rol y asignación |
| Usuarios | `GET /usuarios/directorio` · `GET/POST /usuarios` · `PUT /usuarios/{id}` · `PATCH /usuarios/{id}/activo` | Jefatura (directorio: cualquier usuario interno) |
| Dashboard | `GET /dashboard` | Analista, Jefatura |
| Sistema | `GET /salud` · `GET /openapi.json` · `GET /docs` | Público |

**Formato de error único:** `{ "codigo": "VALIDACION", "mensaje": "Revisa los datos ingresados.", "detalles": { "rut": "Ingresa un RUT válido…" } }`

| Código | Cuándo |
|---|---|
| 200 / 201 / 204 | Consulta, creación o eliminación correcta |
| 400 `VALIDACION` | Datos inválidos (incluye `detalles` por campo) |
| 401 `NO_AUTENTICADO` | Sin token, token vencido o inválido, o usuario desactivado |
| 403 `PROHIBIDO` | El rol no tiene permiso, o la solicitud es de otro evaluador |
| 404 `NO_ENCONTRADO` | El recurso no existe (o la oferta no está publicada) |
| 409 `CONFLICTO` | Postulación duplicada, transición de etapa no permitida, oferta con postulaciones, última Jefatura |
| 413 / 415 | CV de más de 5 MB / archivo que no es PDF |
| 429 `DEMASIADOS_INTENTOS` | Fuerza bruta en el login o envíos masivos al portal |
| 503 `SERVICIO_NO_DISPONIBLE` | IA, Resend o Google Calendar no configurados o caídos |

# 5. Autenticación, sesión y permisos (JWT)

1. `POST /auth/login` busca el perfil por correo y compara la contraseña con **bcrypt** (las claves nunca se guardan en texto plano).
2. Si es correcta, firma un **JWT HS256** (`sub`, `rol`, `nombre`; emisor `aquadata-api`, audiencia `aquadata-web`; **vence en 8 horas**) con `JWT_SECRET`.
3. El token se entrega en una **cookie `httpOnly` + `SameSite=Strict` + `Secure`** (en producción). El JavaScript del navegador no puede leerla, lo que protege ante XSS, y no viaja desde otros sitios, lo que protege ante CSRF. La respuesta también incluye el token para usarlo en Swagger o Postman con `Authorization: Bearer`.
4. En cada petición, el middleware `autenticar` verifica firma, vencimiento, emisor y audiencia, y **vuelve a leer el perfil en la base**: si Jefatura desactiva una cuenta, su token deja de servir de inmediato.
5. `requierePermiso('ofertas:gestionar')`, entre otros, aplica la tabla de permisos por rol **en la API**. El frontend usa la misma tabla solo para mostrar u ocultar opciones (`ProtectedRoute`). **Ocultar un botón no reemplaza la autorización**: aunque alguien llame a la API directamente, recibe 403.
6. `POST /auth/logout` borra la cookie. Al recargar la página, `GET /auth/me` recupera la sesión si sigue vigente (persistencia segura, sin `localStorage`).

| Permiso | Analista | Evaluador | Jefatura |
|---|:---:|:---:|:---:|
| Gestionar ofertas | ✔ | | ✔ |
| Ver postulaciones, usar IA | ✔ | | |
| Descargar CV | ✔ | ✔ (solo asignados) | |
| Candidatos (datos personales) | ✔ | ✔ (solo asignados) | |
| Crear y editar solicitudes, recibir informe | ✔ | | |
| Agendar entrevista y redactar informe | | ✔ (solo asignadas) | |
| Dashboard | ✔ | | ✔ |
| Exportar CSV, administrar usuarios | | | ✔ |

# 6. Postulación pública y almacenamiento del CV

1. El postulante elige una oferta publicada y presiona **Postular**.
2. El formulario valida nombre, RUT (módulo 11), correo, celular chileno, **consentimiento** de uso de datos y el CV (**solo PDF, máximo 5 MB**).
3. El backend recibe `multipart/form-data` con **multer en memoria** (límite de 5 MB) y vuelve a validar. Para el archivo revisa **extensión, tipo MIME y la firma `%PDF-`** del contenido: un archivo renombrado a `.pdf` se rechaza con 415.
4. En **una transacción**: busca al postulante por RUT (si no existe lo crea como **Externo**), evita la postulación duplicada (409), registra la postulación y guarda el CV en la carpeta **`<Nombre_Apellido>_<uuid>`**, por ejemplo `Catalina_Fuentes_Demo_3f2c…/CV_Catalina_Fuentes_Demo.pdf`. Si falla el guardado del archivo, la transacción se revierte y no queda una postulación sin CV.
5. El CV **nunca tiene URL pública**: se descarga con `GET /postulaciones/{id}/cv` o `GET /solicitudes/{id}/cv`, que exigen JWT y permiso (Analista o el Evaluador asignado), con `Cache-Control: no-store`.
6. Almacenamiento persistente: en producción, el **bucket privado `cvs` de Supabase Storage** (`backend/db/supabase_storage.sql` lo crea con `public = false`, solo PDF y 5 MB). En desarrollo, la carpeta `backend/storage/cvs`, con protección contra rutas fuera de la carpeta.

# 7. Integración de IA (Google Gemini)

**Qué hace:** desde el detalle de una postulación, el Analista presiona **Analizar CV con IA**. El backend extrae el texto del PDF (`unpdf`), lo compara con las funciones y los requisitos de la oferta, y entrega:

* un resumen de antecedentes, fortalezas y brechas frente a los requisitos;
* 5 preguntas sugeridas para la entrevista;
* un **puntaje orientativo de 0 a 100**.

**Criterios fijos y explicables.** El puntaje no lo inventa la IA. La IA solo estima el cumplimiento (0–100) de cada criterio y entrega la evidencia; el backend calcula la suma ponderada:

| Criterio | Peso |
|---|---|
| Experiencia relacionada con el cargo | 40 % |
| Requisitos técnicos y formación | 35 % |
| Competencias transversales para la familia de cargo | 25 % |

**Límites y resguardos:**

* **No decide**: el prompt prohíbe recomendar contratar o descartar, y crear la solicitud de evaluación es siempre una acción del analista.
* **Revisión humana obligatoria**: cada análisis se guarda como *Pendiente de revisión humana* hasta que el analista registra un comentario (`PATCH /analisis-ia/{id}/revision`), que queda con su nombre y fecha.
* **Minimización de datos**: antes de enviar el texto se reemplazan **RUT, correos y teléfonos** por marcadores. Solo se usan CV ficticios de prueba.
* **Advertencia visible**: "Resultado orientativo generado por IA. Puede omitir información o equivocarse…", más las limitaciones que informa el modelo.
* La respuesta se pide en **JSON con esquema** (`responseSchema`) y temperatura 0,2. Si Gemini falla o no está configurado, la API responde 503 con un mensaje claro y la app sigue funcionando.

# 8. Variables de entorno

**`backend/.env`** (plantilla en `backend/.env.example`; nunca se sube al repositorio):

| Variable | Uso |
|---|---|
| `PORT` | Puerto del backend (3000) |
| `JWT_SECRET` | Secreto para firmar los JWT (≥ 32 caracteres; el backend no arranca sin él) |
| `DB_DRIVER` | `postgres` (Supabase) o `pglite` (base local en `backend/.data`) |
| `DATABASE_URL` | Cadena de conexión de Supabase (Session pooler) |
| `STORAGE_DRIVER` | `local` o `supabase` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | Bucket privado de CV (la service role **solo** vive en el servidor) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | IA |
| `CORS_ORIGIN` | Origen del frontend en desarrollo |
| `DEMO_PASSWORD` | Contraseña de las cuentas ficticias que crea `npm run seed` |

**`.env` de la raíz** (frontend): `RESEND_API_KEY`, `GOOGLE_CALENDAR_ID` y `GOOGLE_ACCESS_TOKEN` (las lee el backend, que reenvía las llamadas de Resend y Calendar agregando las claves en el servidor), y `VITE_RESEND_FROM` y `VITE_RESEND_DESTINO_PRUEBA`.

# 9. Puesta en marcha local

```bash
# 1. Dependencias
npm install
cd backend && npm install && cp .env.example .env   # completar JWT_SECRET, DEMO_PASSWORD, GEMINI_API_KEY y la base

# 2a. Con Supabase: ejecutar backend/db/migracion_ea3.sql en el SQL Editor (o npm run migrar)
# 2b. Sin internet: DB_DRIVER=pglite (la base se crea sola en backend/.data)

npm run seed        # cuentas ficticias, ofertas, postulaciones y solicitudes de demo
npm run dev         # backend en http://localhost:3000  (Swagger: /api/docs)

# 3. En otra terminal, desde la raíz
npm run dev         # frontend en http://localhost:5173  (portal público: /empleos)
```

# 10. Despliegue

`render.yaml` define **un servicio web** en Render (plan gratuito):

* **Build:** `npm ci --include=dev && npm run build && cd backend && npm ci --omit=dev`
* **Start:** `node backend/src/server.js`, con health check en `/api/salud`.
* **Variables:** `JWT_SECRET` se genera en Render; `DATABASE_URL`, `SUPABASE_*` y `GEMINI_API_KEY` se cargan a mano en el panel (no están en el repositorio).
* **Base de datos y CV en Supabase**, para que los datos y archivos persistan aunque Render reinicie el servicio, porque su disco es efímero.

Limitación del plan gratuito: el servicio "duerme" tras 15 minutos sin uso y tarda unos 50 segundos en despertar. Por eso la demostración en vivo se hace en local, con la misma base de Supabase, y la URL pública queda como respaldo.

# 11. Decisiones de seguridad

| Riesgo | Medida |
|---|---|
| Robo de sesión por XSS | JWT en cookie `httpOnly`; React escapa el contenido |
| CSRF | Cookie `SameSite=Strict` y frontend en el mismo dominio |
| Fuerza bruta en el login | Límite de intentos por IP (429) y mensaje genérico ante credenciales incorrectas |
| Claves débiles o expuestas | bcrypt (10 rondas); `JWT_SECRET` ≥ 32 caracteres; secretos solo en variables de entorno |
| Acceso indebido a funciones internas | Permisos verificados en **cada endpoint**; el Evaluador solo ve lo asignado |
| Exposición de datos personales | Jefatura no recibe RUT ni contacto; CV privado sin URL pública; RLS en las tablas nuevas; anonimización antes de la IA |
| Archivos maliciosos | Solo PDF verificado por su firma, máximo 5 MB, nombre de archivo generado por el sistema y ruta protegida |
| Inyección SQL | Consultas siempre parametrizadas (`$1`, `$2`…) |
| Cabeceras | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, sin `X-Powered-By` |
| Datos de prueba | Solo nombres, RUT y CV ficticios (`@ejemplo.cl`); `npm run seed` borra solo esos registros |
