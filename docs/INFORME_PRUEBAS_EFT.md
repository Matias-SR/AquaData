---
title: "AquaData · Informe de pruebas"
subtitle: "Evaluación Final Transversal · DSY1104 Desarrollo Full Stack II"
lang: es
---

# 1. Resumen

| Capa | Herramientas | Archivos | Pruebas | Cobertura de líneas |
|---|---|---|---|---|
| Frontend | Vitest + React Testing Library + user-event (jsdom) | 25 | **194 aprobadas** | **94,54 %** |
| Backend | Vitest + Supertest + PGlite (PostgreSQL real en memoria) | 8 | **99 aprobadas** | **98,51 %** |

Las dos capas superan el **85 %** exigido, cada una por separado. Ambas configuraciones (`vite.config.js` y `backend/vitest.config.js`) tienen un **umbral de 85 % de líneas**: si la cobertura baja, el comando falla. Los reportes completos están en `docs/evidencia-eft/cobertura-frontend.txt` y `docs/evidencia-eft/cobertura-backend.txt`.

# 2. Cómo reproducirlo

```bash
# Frontend (raíz del repositorio)
npm install
npm run coverage            # 194 pruebas + tabla de cobertura

# Backend
cd backend && npm install
npm run coverage            # 99 pruebas + tabla de cobertura
```

No se necesita internet ni claves. El backend usa PGlite, una base PostgreSQL en memoria con las mismas migraciones que Supabase. Resend y Google Calendar se reemplazan por un **doble de prueba** (`crearServiciosFalsos` en `backend/tests/helpers.js`) que responde como las API reales y registra cada llamada.

# 3. Casos funcionales exigidos por la EFT

| Requisito | Prueba (archivo › caso) | Qué verifica |
|---|---|---|
| Creación de carpeta | `backend/tests/eft.test.js` › *al postular crea la carpeta con el CV…* | Carpeta `Nombre_uuid`, registro en `archivos`, CV privado |
| Creación de carpeta | `backend/tests/publico.test.js` | Validación de PDF (extensión, MIME, firma `%PDF-`), 5 MB, RUT duplicado |
| Control de acceso | `backend/tests/eft.test.js` › *notas…*, *bitácora…*, *agenda…* | 401 sin sesión, 403 de Jefatura a la carpeta, evaluador ajeno sin acceso, Jefatura sin enlaces de Meet |
| Control de acceso | `backend/tests/auth.test.js`, `eft.test.js` › *Dominio corporativo y Entra ID* | JWT, expiración, usuario desactivado, dominio @aquachile.cl, id_token adulterado, tenant y dominio incorrectos |
| Envíos con Resend | `eft.test.js` › *Postulación… correos con Resend* | Confirmación + aviso al analista, modo prueba, sin adjuntos, registro `Enviado` con id |
| Envíos con Resend | `eft.test.js` › *Errores de Resend* | Rechazo (403), sin red y sin clave: la postulación se guarda y el error queda registrado |
| Envíos con Resend | `eft.test.js` › *…avance, informe, reasignación, cierre* | Correos de asignación, agenda, reprogramación, avance, informe, "no continúa" y cierre |
| Agendamiento Calendar/Meet | `eft.test.js` › *agenda la entrevista creando el evento con Meet…* | OAuth con refresh token, `conferenceData` (hangoutsMeet), zona horaria, invitados de prueba, reserva guardada |
| Agendamiento Calendar/Meet | `eft.test.js` › *reprograma el mismo evento…*, *consulta la reserva…* | `PATCH` del mismo evento (sin duplicar), reprogramaciones, comparación con Google |
| Agendamiento Calendar/Meet | `eft.test.js` › *Consistencia cuando Google Calendar falla* | 503 sin cambios en la base, token expirado, Meet con retraso |
| Cambios de estado | `backend/tests/solicitudes.test.js` | Pendiente → En proceso → Finalizada, transiciones inválidas (409), historial con usuario |
| Cambios de estado | `src/__tests__/flujoEft.test.jsx` › *Tablero Kanban* | Mover tarjetas con botones y arrastre, modal de agenda, movimientos no permitidos, Jefatura en modo consulta |
| Interfaz React | `src/__tests__/flujoIntegrado.test.jsx`, `flujoEft.test.jsx` | App completa con backend simulado: portal, postulación, login, Entra ID, ofertas, Kanban, agenda, notas, carpeta, bitácora, panel |

# 4. Otras pruebas destacadas

* **Cierre de ofertas:** el motivo es obligatorio, se avisa a quienes estaban en revisión, la oferta sale del portal y no se puede volver a publicar ni editar.
* **Plazos:** solicitudes atrasadas, un plazo en el pasado es rechazado y un plazo vencido sin cambios se mantiene válido.
* **Notas y transcripción:** sin autorización se rechazan; los formatos no permitidos reciben 415; el TXT se convierte a PDF; el dictado simulado y el autoguardado funcionan.
* **Panel de Jefatura:** totales, atrasos, carga por evaluador, filtros y validación de fechas.
* **Servicios unitarios:** plantilla de correo (escapa HTML), redirección de cuentas internas, *timeout*, caché del token de Google, alias de invitados y PDF de varias páginas.
* **Tutorial guiado:** se abre la primera vez, avanza, retrocede, se cierra con Escape y se puede repetir.

# 5. Pruebas manuales con servicios reales (evidencia)

Se realizan con la cuenta de demostración, después de configurar `RESEND_API_KEY` y las credenciales de Google (`docs/GUIA_GOOGLE_CALENDAR.md`):

| # | Paso | Resultado esperado | Evidencia |
|---|---|---|---|
| 1 | Postular desde `/empleos` con un CV ficticio | Folio en pantalla, correo de confirmación y aviso al analista en aquadata26@gmail.com | Captura del correo |
| 2 | Crear la solicitud y asignar evaluador | Correo "Nueva evaluación asignada" | Captura del correo |
| 3 | Agendar con Google Meet | Evento en Google Calendar con enlace Meet y 2 invitados; correo al candidato | Captura del calendario y del evento |
| 4 | Reprogramar | El mismo evento cambia de hora; correo "Reprogramamos tu entrevista" | Captura |
| 5 | Verificar con Google | Mensaje "La reserva coincide con el evento de Google Calendar" | Captura |
| 6 | Enviar el informe | PDF en la carpeta; correo "Informe psicolaboral listo" sin adjuntos | Captura |
| 7 | Correos enviados | Todos con estado "Enviado" y su id de Resend | Captura |

Las capturas se guardan en `Evidencia fotografica/EFT/`.

# 6. Cuentas ficticias de prueba

| Cuenta | Rol |
|---|---|
| analista@aquachile.cl | Analista de Reclutamiento (Carolina Muñoz Paredes) |
| evaluador@aquachile.cl | Profesional Evaluador (Patricio Soto Venegas) |
| evaluador2@aquachile.cl | Profesional Evaluador (Daniela Ruiz Ortega) |
| jefatura@aquachile.cl | Jefatura (Andrés Vidal Rojas) |

La contraseña es la definida en `DEMO_PASSWORD` y se entrega por un canal privado, nunca en el repositorio. Los postulantes usan el dominio ficticio `@ejemplo.cl`.

# 7. Qué no cubren las pruebas automáticas

* Las entregas reales de Resend y de Google, que se verifican en forma manual (sección 5). En las pruebas automáticas se usan dobles que imitan sus respuestas.
* El reconocimiento de voz real del navegador, que se simula en las pruebas.
* El despliegue en Render, que se verifica con `/api/salud`.
