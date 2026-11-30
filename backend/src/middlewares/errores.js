// Error con código HTTP. Todas las respuestas de error tienen la misma forma:
// { "codigo": "VALIDACION", "mensaje": "texto para el usuario", "detalles": { campo: "motivo" } }
export class ErrorApi extends Error {
  constructor(status, codigo, mensaje, detalles) {
    super(mensaje)
    this.status = status
    this.codigo = codigo
    this.detalles = detalles
  }
}

export const errores = {
  validacion: (detalles, mensaje = 'Revisa los datos ingresados.') => new ErrorApi(400, 'VALIDACION', mensaje, detalles),
  noAutenticado: (mensaje = 'Debes iniciar sesión.') => new ErrorApi(401, 'NO_AUTENTICADO', mensaje),
  prohibido: (mensaje = 'Tu rol no tiene permiso para esta acción.') => new ErrorApi(403, 'PROHIBIDO', mensaje),
  noEncontrado: (mensaje = 'No encontramos el recurso solicitado.') => new ErrorApi(404, 'NO_ENCONTRADO', mensaje),
  conflicto: (mensaje) => new ErrorApi(409, 'CONFLICTO', mensaje),
  archivo: (mensaje) => new ErrorApi(415, 'ARCHIVO_NO_VALIDO', mensaje),
  servicio: (mensaje) => new ErrorApi(503, 'SERVICIO_NO_DISPONIBLE', mensaje),
}

// Si hay errores de validación, corta la petición con 400.
export function exigirValido(detalles) {
  if (Object.keys(detalles).length) throw errores.validacion(detalles)
}

export function rutaNoEncontrada(req, _res, next) {
  next(new ErrorApi(404, 'RUTA_NO_ENCONTRADA', `No existe la ruta ${req.method} ${req.originalUrl}.`))
}

// Traduce también errores conocidos de PostgreSQL y de multer a respuestas claras.
export function manejadorErrores(err, _req, res, _next) {
  let error = err
  if (!(err instanceof ErrorApi)) {
    if (err?.code === '23505') error = errores.conflicto('Ya existe un registro con esos datos.')
    else if (err?.code === '23503') error = errores.conflicto('El registro está relacionado con otros datos y no se puede modificar así.')
    else if (err?.code === '22P02') error = errores.validacion({ id: 'El identificador no tiene un formato válido.' }, 'Identificador no válido.')
    else if (err?.code === 'LIMIT_FILE_SIZE') error = new ErrorApi(413, 'ARCHIVO_MUY_GRANDE', 'El CV supera el tamaño máximo de 5 MB.')
    else if (err?.type === 'entity.parse.failed') error = errores.validacion({}, 'El cuerpo de la petición no es un JSON válido.')
    else {
      console.error('Error no controlado:', err)
      error = new ErrorApi(500, 'ERROR_INTERNO', 'Ocurrió un error inesperado. Intenta nuevamente.')
    }
  }
  const cuerpo = { codigo: error.codigo, mensaje: error.message }
  if (error.detalles && Object.keys(error.detalles).length) cuerpo.detalles = error.detalles
  res.status(error.status).json(cuerpo)
}
