---
title: "AquaData · Plan de mantenimiento y actualización de seguridad"
lang: es
---

# 1. Objetivo

Mantener AquaData disponible, seguro y con sus dependencias al día mientras se usa como prototipo, y dejar definido qué cambiaría en un uso corporativo.

# 2. Tareas periódicas

| Frecuencia | Tarea | Responsable | Cómo |
|---|---|---|---|
| Cada cambio | Ejecutar las pruebas y la cobertura de ambas capas antes de unir a `main` | Quien abre el PR | `npm run coverage` y `npm run coverage:backend` (umbral de 85 %) |
| Semanal | Revisar **Correos enviados** y corregir los envíos con error | Analista líder | Panel `/notificaciones` |
| Semanal | Revisar `/api/salud` y los registros de Render | Responsable técnico | Panel de Render |
| Mensual | Auditar dependencias y aplicar parches menores y de seguridad | Responsable técnico | `npm audit` y `npm outdated` en la raíz y en `backend/`; probar y desplegar |
| Mensual | Respaldar la base y el bucket privado | Responsable técnico | Backups de Supabase y exportación del bucket `cvs` |
| Trimestral | Rotar secretos: `JWT_SECRET`, clave de Resend, secreto de Google y clave de Gemini | Responsable técnico | Cambiar en Render o en `.env` y reiniciar. Rotar `JWT_SECRET` cierra todas las sesiones |
| Trimestral | Revisar las cuentas internas y desactivar las que no se usan | Jefatura | `/usuarios` |
| Semestral | Actualizar versiones mayores (Node LTS, React, Express, Vite) en una rama aparte | Equipo | Rama `actualizacion-*` con pruebas completas |
| Anual | Revisar la retención de datos: eliminar postulaciones y carpetas de procesos cerrados según la política | Jefatura + TI | Script SQL y Storage |

# 3. Parches de seguridad

* **Vulnerabilidad crítica o alta** (`npm audit`, avisos de GitHub Dependabot): parchar en menos de **72 horas**. Se crea la rama, se actualiza, se ejecutan las pruebas y se despliega.
* **Credencial expuesta:** revocarla de inmediato en el proveedor (Resend, Google, Supabase o Gemini), generar una nueva, actualizar el `.env` o Render y revisar el historial de Git. Si quedó en un commit, se considera comprometida aunque se haya borrado después.
* **Incidente con datos personales:** desactivar las cuentas afectadas, rotar `JWT_SECRET`, revisar la bitácora y el historial, e informar a Jefatura y al encargado de datos de AquaChile.

# 4. Buenas prácticas vigentes

* Las claves solo están en `.env` y en Render. `.env` está en `.gitignore` y el frontend no tiene claves.
* Contraseñas con bcrypt; JWT de 8 h en una cookie `httpOnly` y `SameSite=Strict`; límite de intentos de login y de postulaciones.
* Cabeceras `X-Content-Type-Options`, `X-Frame-Options` y `Referrer-Policy`; consultas SQL parametrizadas.
* Archivos validados por tipo, firma y tamaño; carpetas sin URL pública; descargas con `no-store`.
* Los correos no adjuntan documentos y, en modo prueba, se redirigen a la casilla autorizada.
* La IA recibe el texto anonimizado y su resultado siempre pasa por revisión humana.

# 5. Evolución para uso corporativo

1. **Acceso:** Microsoft Entra ID real (MSAL + PKCE), con roles desde grupos de Entra.
2. **Almacenamiento:** SharePoint o Azure Blob privado de AquaChile, con cifrado y políticas de retención.
3. **Correo:** dominio verificado (por ejemplo `notificaciones@aquachile.cl`) o Microsoft Graph.
4. **Agenda:** Google Workspace o Microsoft Teams y Outlook, según el estándar de la empresa.
5. **Infraestructura:** plan pagado sin suspensión, base gestionada con respaldos diarios, monitoreo y alertas.
6. **Cumplimiento:** política de privacidad y consentimiento según la Ley 19.628 y la Ley 21.719, registro de accesos a documentos y procedimiento de eliminación a pedido del titular.
