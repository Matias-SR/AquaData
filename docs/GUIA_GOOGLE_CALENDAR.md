---
title: "Guía · Credenciales de Google Calendar y Meet"
lang: es
---

# Credenciales de Google Calendar y Meet

AquaData crea las entrevistas en el calendario de la cuenta de demostración **aquadata26@gmail.com** usando OAuth 2.0 con un *refresh token*. Ese token no vence cada hora: el backend lo usa para pedir un acceso nuevo cada vez que lo necesita.

## Pasos (una sola vez)

1. Entra a <https://console.cloud.google.com> con aquadata26@gmail.com y elige o crea el proyecto **AquaData**.
2. **Habilita la API:** busca *Google Calendar API* y presiona **Habilitar**.
3. **Configura la pantalla de consentimiento** (*Google Auth Platform*):
   1. Tipo **Externo**, nombre **AquaData** y correo de contacto aquadata26@gmail.com.
   2. En **Público**, presiona **Publicar app**. Si queda en modo "Prueba", el refresh token vence a los 7 días.
4. **Crea el cliente:** ve a **Clientes → Crear cliente → Aplicación web** y agrega como URI de redireccionamiento `https://developers.google.com/oauthplayground`. Guarda el **ID** y el **Secreto**.
5. **Obtén el refresh token:**
   1. Abre <https://developers.google.com/oauthplayground>.
   2. En ⚙️ marca **Use your own OAuth credentials** y pega el ID y el Secreto.
   3. Escribe el alcance `https://www.googleapis.com/auth/calendar.events` y presiona **Authorize APIs**.
   4. Entra con aquadata26@gmail.com. Si Google advierte que la app no está verificada, elige **Configuración avanzada → Ir a AquaData** y luego **Permitir**.
   5. Presiona **Exchange authorization code for tokens** y copia el **Refresh token** (empieza con `1//`).
6. **Agrega a `backend/.env`:**

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REFRESH_TOKEN=1//...
GOOGLE_CALENDAR_ID=primary
CORREO_PRUEBA=aquadata26@gmail.com
```

7. **Reinicia el backend.** En `http://localhost:3000/api/salud` debe aparecer `"calendario": "Google Calendar + Meet"`.

## Cómo se verifica

* Al agendar desde una solicitud aparecen los botones **Unirse a Google Meet** y **Ver en Google Calendar**.
* En el calendario de aquadata26@gmail.com aparece el evento con su enlace de Meet y dos invitados: `aquadata26+candidato@gmail.com` y `aquadata26+evaluador@gmail.com`. Ambos alias llegan a la misma casilla.
* **Verificar con Google** compara la reserva guardada con el evento real.

## Seguridad

* Las credenciales viven solo en `backend/.env`, que no se sube al repositorio. Nunca deben pegarse en el chat, en capturas ni en el frontend.
* Para revocar el acceso: <https://myaccount.google.com/permissions> → AquaData → Quitar acceso.
