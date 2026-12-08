// Obtiene el refresh token de Google Calendar y lo guarda solo en backend/.env.
// Uso: npm run google:autorizar  (requiere GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en backend/.env
// y la URI http://localhost:3005/oauth2callback autorizada en el cliente de Google Cloud).
// Las claves nunca se muestran en pantalla.
import http from 'node:http'
import { exec } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PUERTO = 3005
const REDIRECCION = `http://localhost:${PUERTO}/oauth2callback`
const ALCANCE = 'https://www.googleapis.com/auth/calendar.events'
const archivoEnv = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env')

const leerEnv = () => readFileSync(archivoEnv, 'utf8')
const valor = (texto, clave) => texto.match(new RegExp(`^${clave}=(.*)$`, 'm'))?.[1]?.trim()

function guardar(clave, nuevo) {
  let texto = leerEnv()
  const linea = `${clave}=${nuevo}`
  texto = new RegExp(`^${clave}=.*$`, 'm').test(texto)
    ? texto.replace(new RegExp(`^${clave}=.*$`, 'm'), linea)
    : `${texto.replace(/\s*$/, '')}\n${linea}\n`
  writeFileSync(archivoEnv, texto)
}

const env = leerEnv()
const clienteId = valor(env, 'GOOGLE_CLIENT_ID')
const secreto = valor(env, 'GOOGLE_CLIENT_SECRET')
if (!clienteId || !secreto) {
  console.error('Falta GOOGLE_CLIENT_ID o GOOGLE_CLIENT_SECRET en backend/.env. Agrégalos y vuelve a ejecutar.')
  process.exit(1)
}

const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
  client_id: clienteId, redirect_uri: REDIRECCION, response_type: 'code', scope: ALCANCE,
  access_type: 'offline', prompt: 'consent', login_hint: 'aquadata26@gmail.com',
})}`

const servidor = http.createServer(async (req, res) => {
  const recibido = new URL(req.url, REDIRECCION)
  if (recibido.pathname !== '/oauth2callback') { res.writeHead(404).end(); return }
  const codigo = recibido.searchParams.get('code')
  const responder = (titulo, texto) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(`<html><body style="font-family:Arial;padding:40px"><h2>${titulo}</h2><p>${texto}</p></body></html>`)
  }
  if (!codigo) {
    responder('No se autorizó', `Google respondió: ${recibido.searchParams.get('error') ?? 'sin código'}. Cierra esta pestaña y vuelve a intentar.`)
    servidor.close(); process.exitCode = 1; return
  }
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code: codigo, client_id: clienteId, client_secret: secreto, redirect_uri: REDIRECCION, grant_type: 'authorization_code' }),
    })
    const datos = await r.json()
    if (!datos.refresh_token) throw new Error(datos.error_description || datos.error || 'Google no entregó refresh token.')
    guardar('GOOGLE_REFRESH_TOKEN', datos.refresh_token)
    if (!valor(leerEnv(), 'GOOGLE_CALENDAR_ID')) guardar('GOOGLE_CALENDAR_ID', 'primary')
    responder('¡Listo! ✅', 'AquaData quedó autorizado para crear eventos con Google Meet. Ya puedes cerrar esta pestaña.')
    console.log('\nListo: GOOGLE_REFRESH_TOKEN guardado en backend/.env. Reinicia el backend (Ctrl+C y npm run dev).')
  } catch (error) {
    responder('Hubo un problema', error.message)
    console.error(`No se pudo obtener el token: ${error.message}`)
    process.exitCode = 1
  }
  servidor.close()
})

servidor.listen(PUERTO, () => {
  console.log('Se abrirá el navegador. Entra con aquadata26@gmail.com y presiona Permitir.')
  console.log('Si no se abre solo, copia esta dirección en el navegador:\n')
  console.log(url)
  const abrir = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`
  exec(abrir)
})
