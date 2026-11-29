---
title: "AquaData · Informe de pruebas"
subtitle: "Evaluación Parcial 3 · Cobertura independiente frontend y backend"
lang: es
---

# 1. Resumen

| Proyecto | Herramientas | Archivos | Pruebas | Líneas | Sentencias | Ramas | Funciones |
|---|---|---|---|---|---|---|---|
| **Frontend** (`/`) | Vitest + React Testing Library + **user-event** + jsdom | 27 | **185 ✔** | **94,04 %** | 92,26 % | 80,64 % | 89,79 % |
| **Backend** (`/backend`) | Vitest + **Supertest** + PGlite (PostgreSQL en memoria) | 7 | **72 ✔** | **97,95 %** | 97,42 % | 88,34 % | 96,80 % |

Las dos capas superan el **85 % de cobertura de líneas exigido**, medido por separado con `@vitest/coverage-v8`. Cada proyecto tiene además un umbral configurado (`thresholds: { lines: 85 }`): si la cobertura baja de 85 %, el comando falla.

# 2. Cómo reproducirlo

```bash
# Frontend (desde la raíz del repositorio)
npm install
npm run test:run        # 185 pruebas
npm run coverage        # reporte en coverage/index.html

# Backend
cd backend
npm install
npm run test:run        # 72 pruebas
npm run coverage        # reporte en backend/coverage/index.html
```

* **No requieren internet ni claves.** El backend usa una base PostgreSQL embebida (PGlite) que se crea y se llena con los datos ficticios en cada archivo de prueba. Gemini, Resend y Google Calendar se reemplazan por respuestas simuladas.
* El frontend se prueba contra un **backend simulado** (`src/__tests__/backendFalso.js`) que responde las mismas rutas y formas JSON que la API real.
* Las salidas completas de cobertura están en `docs/evidencia-ea3/cobertura-frontend.txt` y `docs/evidencia-ea3/cobertura-backend.txt`.

# 3. Escenarios exigidos por la pauta

| Escenario | Frontend (funcional, RTL + user-event) | Backend (API, Supertest) |
|---|---|---|
| **Login y autorización** | Credenciales incorrectas, ingreso correcto, menú por rol, Jefatura sin acceso a candidatos, cierre de sesión, `ProtectedRoute` por permiso (`flujoIntegrado`, `AuthProvider`, `ProtectedRoute`) | JWT firmado y cookie `httpOnly`/`SameSite`; Bearer; token inválido o vencido → 401; usuario desactivado; 403 por rol; límite de intentos → 429 (`auth.test.js`) |
| **Publicación y filtrado de ofertas** | Crear con validaciones, publicar, despublicar, eliminar borrador, editar; portal con búsqueda y filtros por categoría y modalidad, y detalle | CRUD, publicar con fecha, borradores ocultos al público, filtros, 404 y 409, permisos (`ofertas.test.js`, `publico.test.js`) |
| **Postulación y adjunto de CV** | Formulario con errores por campo, CV > 5 MB, consentimiento, envío `multipart` con el archivo, folio, error 409 del servidor | Carpeta `<Nombre>_<uuid>`, PDF falso o Word → 415, > 5 MB → 413, duplicado → 409, oferta no publicada → 404, **reversión si falla el guardado**, descarga privada del CV con permisos |
| **Validaciones** | RUT módulo 11, correo, celular, oferta (rango de sueldo), entrevista, informe por competencias (`validaciones.test.js` y formularios) | Las mismas reglas en el servidor, con `detalles` por campo (`sistema.test.js` y cada recurso) |
| **Cambio de estados** | Agendar → realizada → informe enviado → reabrir; recibido; estado de la postulación; Pendiente / En proceso / Finalizada en tablas y filtros | Transiciones permitidas y bloqueadas (409), historial de etapas con el usuario que hizo el cambio, estados de referencia (`solicitudes.test.js`) |
| **Flujo integrado** | `flujoIntegrado.test.jsx` monta la app completa: postulación pública → postulaciones → IA con revisión humana → solicitud → evaluador → informe → recepción → indicadores y CSV de Jefatura | `solicitudes.test.js` recorre el mismo flujo contra la base real de pruebas |
| **IA** | Panel con puntaje, criterios, advertencia y revisión obligatoria | Puntaje ponderado (40/35/25), **anonimización** de correo y teléfono antes del envío, 503 sin clave, error de Gemini, JSON inválido, CV sin texto |

# 4. Otras pruebas destacadas

* **Seguridad:** cabeceras `nosniff`, sin `X-Powered-By`, protección contra rutas fuera de la carpeta de CV, JSON mal formado → 400, `JWT_SECRET` corto impide arrancar.
* **Privacidad:** Jefatura recibe las solicitudes sin RUT ni correo; el Evaluador solo ve sus solicitudes y postulantes.
* **Integraciones:** el backend reenvía Resend y Google Calendar agregando la clave en el servidor; responde 503 si no está configurado.
* **Despliegue:** el backend entrega el frontend compilado y Swagger responde en `/api/docs`.

# 5. Pruebas manuales en navegador

Se recorrió el flujo completo en Chromium (escritorio de 1366 px y celular de 375 px) con el backend y el frontend levantados. Las capturas están en `Evidencia fotografica/Tercer Avance/` (01 a 18), incluida Swagger UI (18).

| Prueba | Resultado |
|---|---|
| Portal, filtros, detalle y postulación con CV real (PDF) | ✔ |
| Analista: postulación, Ver CV, solicitud desde la postulación | ✔ |
| IA sin clave configurada → mensaje claro (503), la app sigue funcionando | ✔ |
| IA con `GEMINI_API_KEY` | Se demuestra en la presentación con un CV ficticio |
| Evaluador: agendar, realizada, informe | ✔ |
| Jefatura: indicadores, solicitudes, sin acceso a candidatos | ✔ |
| Portal en celular | ✔ |

# 6. Credenciales ficticias de prueba

`npm run seed` crea o actualiza estas cuentas con la contraseña definida en `DEMO_PASSWORD` (`backend/.env`). La contraseña se entrega al docente aparte y no se sube al repositorio.

| Rol | Correo |
|---|---|
| Analista de Reclutamiento | `analista@aquadata.cl` |
| Profesional Evaluador | `evaluador@aquadata.cl` |
| Jefatura | `jefatura@aquadata.cl` |

Postulantes, RUT y CV de demostración son ficticios (correos `@ejemplo.cl`).

# 7. Qué no cubren las pruebas automáticas

* El **diseño visual y el responsive** se revisan a mano, porque jsdom no calcula diseño.
* La **respuesta real de Gemini** depende de un servicio externo con cuota; se prueba con respuestas simuladas y se demuestra en vivo.
* `backend/src/server.js` (solo ejecuta `listen`) se excluye de la cobertura: su lógica está en `app.js` y `dependencias.js`, que sí se prueban.
