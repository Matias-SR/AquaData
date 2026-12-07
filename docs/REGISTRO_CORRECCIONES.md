---
title: "AquaData · Registro de correcciones"
subtitle: "Observaciones de EA2, EA3 y AquaChile, y su solución en la versión final"
lang: es
---

> **Cómo leer este registro:** cada fila indica el origen de la observación, el cambio hecho, quién lo hizo y dónde se puede verificar (commit, archivo o pantalla). Los commits están en la rama `maxi-eft` del repositorio `Matias-SR/AquaData`.

# 1. Observaciones del cliente AquaChile (presentaciones EA3, 25 de noviembre)

Los temas corresponden a las recomendaciones del cliente que recoge el documento de la EFT: gestión de evaluaciones, roles y permisos, seguimiento de jefatura, notificaciones, privacidad, explicación técnica y presentación.

| # | Observación | Cambio implementado | Responsable | Evidencia |
|---|---|---|---|---|
| C1 | Centrar el MVP en la **gestión de evaluaciones psicolaborales**, no en el portal | Flujo completo de la solicitud: agenda, notas, informe y bitácora; el Kanban y el panel giran en torno a la evaluación | Maximiliano Cáceres | `src/pages/gestion/Kanban.jsx`, `SolicitudDetalle.jsx` |
| C2 | **Roles y permisos** más claros; Jefatura no debe modificar evaluaciones | Jefatura pasa a solo consulta (indicadores, Kanban, agenda y bitácora); sin acceso a CV, informes ni notas | Maximiliano Cáceres | `backend/src/middlewares/auth.js`; prueba *Jefatura consulta…* |
| C3 | **Seguimiento de Jefatura** con carga, plazos y atrasos | Plazo por solicitud, casos atrasados y panel con filtros por evaluador y período | Maximiliano Cáceres | `backend/src/routes/dashboard.js`; captura 14 |
| C4 | **Notificaciones** al postulante y al equipo | 7 eventos enviados con Resend desde el backend, con plantillas y registro de errores | Maximiliano Cáceres | `backend/src/services/correo.js`; `/notificaciones` |
| C5 | **Privacidad** de CV e informes | Carpeta privada con informe y notas, descarga solo autorizada y correos sin adjuntos | Maximiliano Cáceres | `docs/DOCUMENTO_TECNICO_EFT.md` §6 |
| C6 | Mejor **explicación técnica** y **presentación** | Informe técnico, manual con capturas, tutorial guiado y presentación de 10 minutos | Equipo | `docs/` |

# 2. Observaciones de la EA3

| # | Observación o hallazgo | Cambio implementado | Responsable | Evidencia |
|---|---|---|---|---|
| E3-1 | Google Calendar con token de 1 hora, sin Meet y sin guardar | OAuth con refresh token, Meet, invitados, reserva en la base, reprogramación y verificación | Maximiliano Cáceres | `backend/src/services/calendario.js`; pruebas *Reserva en Google Calendar…* |
| E3-2 | Correo de informe enviado desde el navegador; error poco claro ("Resend no pudo enviar") | Envío desde el backend con el motivo real guardado; se eliminó el reenvío genérico `/api/resend` | Maximiliano Cáceres | `backend/src/routes/integraciones.js` (eliminado) |
| E3-3 | Datos de prueba con la palabra "Demo" | Nombres verosímiles y cuentas `@aquachile.cl` | Maximiliano Cáceres | `backend/src/db/semilla.js`, `supabase/seed_demo.sql` |
| E3-4 | Sin estado de cierre de ofertas | Cierre con motivo, fecha de cierre y vacantes visibles; aviso a los postulantes | Maximiliano Cáceres | `PATCH /ofertas/{id}/cierre` |
| E3-5 | La carpeta solo contenía el CV | Informe PDF, notas en tiempo real y transcripción autorizada | Maximiliano Cáceres | Tabla `archivos`; captura 13 |
| E3-6 | Sin Kanban ni bitácora | Tablero Pendiente → En proceso → Finalizada y bitácora por solicitud | Maximiliano Cáceres | `/kanban`; captura 07 |
| E3-7 | Acceso sin dominio corporativo | Validación @aquachile.cl y simulación de Entra ID | Maximiliano Cáceres | `backend/src/routes/auth.js` |
| E3-8 | Sin guía para usuarios nuevos | Tutorial guiado por rol | Maximiliano Cáceres | `src/components/Tutorial.jsx` |
| E3-9 | *(Completar con la observación textual del docente en la EA3)* | | | |

# 3. Observaciones de la EA2 (resueltas en la EA3 y vigentes)

| # | Observación | Cambio implementado | Responsable | Evidencia |
|---|---|---|---|---|
| E2-1 | Datos solo en el navegador o en Supabase directo, sin backend propio | Backend monolítico Express con PostgreSQL y API REST documentada | Equipo (EA3) | `backend/`; `/api/docs` |
| E2-2 | Autenticación y permisos solo en la interfaz | JWT, cookie httpOnly y permisos verificados en cada endpoint | Equipo (EA3) | `backend/src/middlewares/auth.js` |
| E2-3 | Sin portal público ni CV | Portal `/empleos` y postulación con CV privado | Equipo (EA3) | `src/pages/publico/` |
| E2-4 | Cobertura de pruebas | Frontend 94,5 % y backend 98,5 % de líneas | Equipo | `docs/INFORME_PRUEBAS_EFT.md` |
| E2-5 | *(Completar con la observación textual del docente en la EA2)* | | | |

# 4. Verificación

Cada cambio de este registro tiene pruebas automáticas (ver `docs/INFORME_PRUEBAS_EFT.md`, sección 3) y aparece en el manual de usuario con su captura.
