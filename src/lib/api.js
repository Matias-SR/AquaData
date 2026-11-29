// Cliente HTTP del backend de AquaData.
// La sesión viaja en una cookie httpOnly (credentials: 'include'): el JavaScript del navegador
// nunca ve el JWT, así un script inyectado no puede robarlo.

const BASE = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '')

export class ErrorApi extends Error {
  constructor(status, cuerpo) {
    super(cuerpo?.mensaje || `Error ${status} al comunicarse con el servidor.`)
    this.status = status
    this.codigo = cuerpo?.codigo
    this.detalles = cuerpo?.detalles ?? {}
  }
}

export async function solicitar(ruta, { metodo = 'GET', cuerpo, formulario } = {}) {
  const opciones = { method: metodo, credentials: 'include', headers: {} }
  if (formulario) {
    opciones.body = formulario
  } else if (cuerpo !== undefined) {
    opciones.headers['Content-Type'] = 'application/json'
    opciones.body = JSON.stringify(cuerpo)
  }

  let respuesta
  try {
    respuesta = await fetch(`${BASE}${ruta}`, opciones)
  } catch {
    throw new ErrorApi(0, { mensaje: 'No hay conexión con el servidor de AquaData. Revisa que el backend esté encendido.' })
  }
  if (respuesta.status === 204) return null
  const datos = await respuesta.json().catch(() => null)
  if (!respuesta.ok) throw new ErrorApi(respuesta.status, datos)
  return datos
}

export const api = {
  get: (ruta) => solicitar(ruta),
  post: (ruta, cuerpo) => solicitar(ruta, { metodo: 'POST', cuerpo }),
  put: (ruta, cuerpo) => solicitar(ruta, { metodo: 'PUT', cuerpo }),
  patch: (ruta, cuerpo) => solicitar(ruta, { metodo: 'PATCH', cuerpo }),
  delete: (ruta) => solicitar(ruta, { metodo: 'DELETE' }),
  enviarFormulario: (ruta, formulario) => solicitar(ruta, { metodo: 'POST', formulario }),
}

// URL para abrir un archivo protegido (el CV) en otra pestaña: la cookie de sesión viaja sola.
export const urlArchivo = (ruta) => `${BASE}${ruta}`
