// Documentación OpenAPI 3.0 de la API de AquaData. Se ve en /api/docs (Swagger UI).

const ref = (nombre) => ({ $ref: `#/components/schemas/${nombre}` })
const json = (schema, example) => ({ 'application/json': { schema, ...(example ? { example } : {}) } })
const error = (descripcion, ejemplo) => ({ description: descripcion, content: json(ref('Error'), ejemplo) })
const id = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }
const seguro = [{ bearerAuth: [] }, { cookieAuth: [] }]

const E = {
  400: error('Datos inválidos', { codigo: 'VALIDACION', mensaje: 'Revisa los datos ingresados.', detalles: { rut: 'Ingresa un RUT válido, por ejemplo 12.345.678-9.' } }),
  401: error('Sin sesión o token inválido/expirado', { codigo: 'NO_AUTENTICADO', mensaje: 'Debes iniciar sesión.' }),
  403: error('El rol no tiene permiso', { codigo: 'PROHIBIDO', mensaje: 'Tu rol no tiene permiso para esta acción.' }),
  404: error('No existe', { codigo: 'NO_ENCONTRADO', mensaje: 'No encontramos el recurso solicitado.' }),
  409: error('Conflicto con el estado actual', { codigo: 'CONFLICTO', mensaje: 'Ya existe una postulación con este RUT para esta oferta.' }),
}

const ofertaEjemplo = {
  cargo: 'Analista de Calidad', familiaCargo: 'Profesional B C', ubicacion: 'Planta Calbuco', modalidad: 'Presencial',
  fechaPublicacion: '2026-11-25', cupos: 2,
  descripcion: 'Buscamos profesional para asegurar la calidad del producto en la línea de proceso primario.',
  funciones: 'Muestreo de producto, control de puntos críticos, registros HACCP.',
  requisitos: 'Título en Ingeniería en Alimentos o afín, 2 años de experiencia en planta.',
  beneficios: 'Bus de acercamiento, casino, seguro complementario.',
  sueldoMin: 1100000, sueldoMax: 1400000,
}

export const especificacionOpenApi = {
  openapi: '3.0.3',
  info: {
    title: 'AquaData API',
    version: '3.0.0',
    description:
      'Backend monolítico (Node.js + Express + PostgreSQL) del MVP de reclutamiento y evaluación psicolaboral de AquaChile.\n\n' +
      '**Cómo probar:** ejecuta `POST /auth/login`, copia el `token` de la respuesta y pégalo en **Authorize** (bearerAuth). ' +
      'El navegador usa la misma sesión mediante una cookie httpOnly.\n\n' +
      'Todos los errores responden `{ codigo, mensaje, detalles? }`.',
  },
  servers: [{ url: '/api' }],
  tags: [
    { name: 'Sistema' }, { name: 'Autenticación' }, { name: 'Portal público', description: 'Sin login' },
    { name: 'Ofertas', description: 'Analista y Jefatura' }, { name: 'Postulaciones', description: 'Analista' },
    { name: 'IA', description: 'Apoyo orientativo con revisión humana' }, { name: 'Postulantes' },
    { name: 'Solicitudes', description: 'Flujo de evaluación psicolaboral' }, { name: 'Usuarios', description: 'Jefatura' },
    { name: 'Dashboard' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'aquadata_sesion' },
    },
    schemas: {
      Error: {
        type: 'object', required: ['codigo', 'mensaje'],
        properties: { codigo: { type: 'string' }, mensaje: { type: 'string' }, detalles: { type: 'object', additionalProperties: { type: 'string' } } },
      },
      Usuario: {
        type: 'object',
        properties: { id: { type: 'string', format: 'uuid' }, nombre: { type: 'string' }, correo: { type: 'string' }, rol: { type: 'string', enum: ['analista', 'evaluador', 'jefatura'] }, activo: { type: 'boolean' } },
      },
      OfertaEntrada: {
        type: 'object',
        required: ['cargo', 'familiaCargo', 'ubicacion', 'modalidad', 'cupos', 'descripcion', 'funciones', 'requisitos', 'beneficios', 'sueldoMin', 'sueldoMax'],
        properties: {
          cargo: { type: 'string', minLength: 3 },
          familiaCargo: { type: 'string', enum: ['Operario Calificado', 'Técnico A', 'Técnico B C', 'Supervisor B', 'Jefatura', 'Profesional A', 'Profesional B C'] },
          ubicacion: { type: 'string', enum: ['Oficina Central', 'Planta Magallanes', 'Planta Calbuco', 'Planta Pargua', 'Planta Puerto Natales', 'Piscicultura Sur'] },
          modalidad: { type: 'string', enum: ['Presencial', 'Híbrida', 'Remota'] },
          fechaPublicacion: { type: 'string', format: 'date', nullable: true },
          cupos: { type: 'integer', minimum: 1 },
          descripcion: { type: 'string' }, funciones: { type: 'string' }, requisitos: { type: 'string' }, beneficios: { type: 'string' },
          sueldoMin: { type: 'integer' }, sueldoMax: { type: 'integer' },
          publicada: { type: 'boolean', description: 'Solo al crear: true la publica de inmediato.' },
        },
        example: ofertaEjemplo,
      },
      Oferta: {
        allOf: [ref('OfertaEntrada'), {
          type: 'object',
          properties: { id: { type: 'string', format: 'uuid' }, publicada: { type: 'boolean' }, totalPostulaciones: { type: 'integer' }, creadaEn: { type: 'string', format: 'date-time' } },
        }],
      },
      Postulacion: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          estado: { type: 'string', enum: ['Recibida', 'En revisión', 'Derivada a evaluación', 'No continúa'] },
          fecha: { type: 'string', format: 'date-time' },
          oferta: { type: 'object', properties: { id: { type: 'string' }, cargo: { type: 'string' } } },
          postulante: { type: 'object', properties: { id: { type: 'string' }, nombre: { type: 'string' }, rut: { type: 'string' }, correo: { type: 'string' } } },
          cv: { type: 'object', properties: { carpeta: { type: 'string', example: 'Catalina_Fuentes_Demo_3f2c…' }, nombreOriginal: { type: 'string' }, tamano: { type: 'integer' } } },
          solicitudId: { type: 'string', nullable: true },
        },
      },
      AnalisisIa: {
        type: 'object',
        properties: {
          id: { type: 'string' }, modelo: { type: 'string', example: 'gemini-2.5-flash' }, resumen: { type: 'string' },
          fortalezas: { type: 'array', items: { type: 'string' } }, brechas: { type: 'array', items: { type: 'string' } },
          preguntas: { type: 'array', items: { type: 'string' } },
          criterios: { type: 'array', items: { type: 'object', properties: { nombre: { type: 'string' }, peso: { type: 'integer' }, cumplimiento: { type: 'integer' }, evidencia: { type: 'string' } } } },
          puntaje: { type: 'integer', minimum: 0, maximum: 100, description: 'Suma ponderada de los criterios. Orientativo.' },
          advertencias: { type: 'string' }, revisado: { type: 'boolean' }, comentarioRevision: { type: 'string' },
        },
      },
      Postulante: {
        type: 'object',
        properties: {
          id: { type: 'string' }, rut: { type: 'string', example: '17.234.567-0' }, nombre: { type: 'string' }, correo: { type: 'string' },
          telefono: { type: 'string' }, cargo: { type: 'string' }, familiaCargo: { type: 'string' },
          origen: { type: 'string', enum: ['Interno', 'Externo'] }, ubicacion: { type: 'string' }, referido: { type: 'boolean' },
        },
      },
      Solicitud: {
        type: 'object',
        properties: {
          id: { type: 'string' }, postulanteId: { type: 'string' }, postulacionId: { type: 'string', nullable: true },
          candidato: { type: 'object', properties: { nombre: { type: 'string' } } },
          cargo: { type: 'string' }, familiaCargo: { type: 'string' }, evaluadorId: { type: 'string' }, evaluador: { type: 'string' },
          etapa: { type: 'string', enum: ['Evaluación recibida', 'Entrevista agendada', 'Entrevista realizada', 'Informe enviado'] },
          estadoGeneral: { type: 'string', enum: ['Pendiente', 'En proceso', 'Finalizada'] },
          entrevista: { type: 'object', nullable: true, properties: { fecha: { type: 'string', format: 'date' }, hora: { type: 'string', example: '10:30' } } },
          informe: { type: 'object', nullable: true }, informeRecibido: { type: 'boolean' },
        },
      },
    },
  },
  paths: {
    '/salud': { get: { tags: ['Sistema'], summary: 'Estado del servicio y de la base de datos', responses: { 200: { description: 'OK' } } } },
    '/auth/login': {
      post: {
        tags: ['Autenticación'], summary: 'Inicia sesión y entrega un JWT (8 h)',
        requestBody: { required: true, content: json({ type: 'object', required: ['correo', 'password'], properties: { correo: { type: 'string' }, password: { type: 'string' } } }, { correo: 'analista@aquadata.cl', password: 'Contraseña de demo' }) },
        responses: {
          200: { description: 'Sesión iniciada. También deja la cookie httpOnly aquadata_sesion.', content: json({ type: 'object', properties: { usuario: ref('Usuario'), token: { type: 'string' }, expiraEn: { type: 'string' } } }) },
          400: E[400], 401: error('Credenciales incorrectas', { codigo: 'NO_AUTENTICADO', mensaje: 'Correo o contraseña incorrectos.' }),
          429: error('Demasiados intentos', { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Demasiados intentos de inicio de sesión. Espera 15 minutos.' }),
        },
      },
    },
    '/auth/logout': { post: { tags: ['Autenticación'], summary: 'Cierra la sesión (borra la cookie)', responses: { 204: { description: 'Sesión cerrada' } } } },
    '/auth/me': { get: { tags: ['Autenticación'], summary: 'Usuario de la sesión actual', security: seguro, responses: { 200: { description: 'OK', content: json({ type: 'object', properties: { usuario: ref('Usuario') } }) }, 401: E[401] } } },

    '/public/ofertas': {
      get: {
        tags: ['Portal público'], summary: 'Ofertas publicadas (búsqueda y filtros)',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Texto en cargo, descripción o ubicación' },
          { name: 'familia', in: 'query', schema: { type: 'string' } },
          { name: 'modalidad', in: 'query', schema: { type: 'string', enum: ['Presencial', 'Híbrida', 'Remota'] } },
        ],
        responses: { 200: { description: 'Listado', content: json({ type: 'array', items: ref('OfertaEntrada') }) }, 400: E[400] },
      },
    },
    '/public/ofertas/{id}': { get: { tags: ['Portal público'], summary: 'Detalle de una oferta publicada', parameters: [id], responses: { 200: { description: 'OK', content: json(ref('OfertaEntrada')) }, 404: E[404] } } },
    '/public/ofertas/{id}/postulaciones': {
      post: {
        tags: ['Portal público'], summary: 'Postular con CV (PDF, máx. 5 MB)',
        description: 'Crea (o reutiliza por RUT) el postulante, registra la postulación y guarda el CV en una carpeta privada "<Nombre>_<uuid>".',
        parameters: [id],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object', required: ['nombre', 'rut', 'correo', 'telefono', 'consentimiento', 'cv'],
                properties: {
                  nombre: { type: 'string', example: 'Catalina Fuentes Demo' }, rut: { type: 'string', example: '17.234.567-0' },
                  correo: { type: 'string', example: 'catalina.demo@ejemplo.cl' }, telefono: { type: 'string', example: '+56 9 8765 4321' },
                  mensaje: { type: 'string' }, consentimiento: { type: 'string', enum: ['true'] }, cv: { type: 'string', format: 'binary' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Postulación registrada', content: json({ type: 'object', properties: { folio: { type: 'string' }, oferta: { type: 'string' }, mensaje: { type: 'string' } } }) },
          400: E[400], 404: E[404], 409: E[409],
          413: error('Archivo muy grande', { codigo: 'ARCHIVO_MUY_GRANDE', mensaje: 'El CV supera el tamaño máximo de 5 MB.' }),
          415: error('Tipo de archivo no permitido', { codigo: 'ARCHIVO_NO_VALIDO', mensaje: 'El CV debe ser un archivo PDF válido.' }),
        },
      },
    },

    '/ofertas': {
      get: { tags: ['Ofertas'], summary: 'Todas las ofertas (publicadas y borradores)', security: seguro, parameters: [{ name: 'publicada', in: 'query', schema: { type: 'boolean' } }], responses: { 200: { description: 'OK', content: json({ type: 'array', items: ref('Oferta') }) }, 401: E[401], 403: E[403] } },
      post: { tags: ['Ofertas'], summary: 'Crear oferta', security: seguro, requestBody: { required: true, content: json(ref('OfertaEntrada')) }, responses: { 201: { description: 'Creada', content: json(ref('Oferta')) }, 400: E[400], 401: E[401], 403: E[403] } },
    },
    '/ofertas/{id}': {
      get: { tags: ['Ofertas'], summary: 'Detalle', security: seguro, parameters: [id], responses: { 200: { description: 'OK', content: json(ref('Oferta')) }, 404: E[404] } },
      put: { tags: ['Ofertas'], summary: 'Editar oferta', security: seguro, parameters: [id], requestBody: { required: true, content: json(ref('OfertaEntrada')) }, responses: { 200: { description: 'Actualizada', content: json(ref('Oferta')) }, 400: E[400], 404: E[404] } },
      delete: { tags: ['Ofertas'], summary: 'Eliminar (solo sin postulaciones)', security: seguro, parameters: [id], responses: { 204: { description: 'Eliminada' }, 404: E[404], 409: E[409] } },
    },
    '/ofertas/{id}/publicacion': {
      patch: { tags: ['Ofertas'], summary: 'Publicar o despublicar', security: seguro, parameters: [id], requestBody: { required: true, content: json({ type: 'object', properties: { publicada: { type: 'boolean' } } }, { publicada: true }) }, responses: { 200: { description: 'OK', content: json(ref('Oferta')) }, 400: E[400], 404: E[404] } },
    },

    '/postulaciones': { get: { tags: ['Postulaciones'], summary: 'Postulaciones recibidas', security: seguro, parameters: [{ name: 'ofertaId', in: 'query', schema: { type: 'string' } }, { name: 'estado', in: 'query', schema: { type: 'string' } }], responses: { 200: { description: 'OK', content: json({ type: 'array', items: ref('Postulacion') }) }, 401: E[401], 403: E[403] } } },
    '/postulaciones/{id}': { get: { tags: ['Postulaciones'], summary: 'Detalle con análisis de IA', security: seguro, parameters: [id], responses: { 200: { description: 'OK', content: json(ref('Postulacion')) }, 404: E[404] } } },
    '/postulaciones/{id}/estado': { patch: { tags: ['Postulaciones'], summary: 'Cambiar estado de la postulación', security: seguro, parameters: [id], requestBody: { required: true, content: json({ type: 'object', properties: { estado: { type: 'string' } } }, { estado: 'En revisión' }) }, responses: { 200: { description: 'OK' }, 400: E[400], 404: E[404] } } },
    '/postulaciones/{id}/cv': { get: { tags: ['Postulaciones'], summary: 'Descargar el CV (privado)', security: seguro, parameters: [id], responses: { 200: { description: 'PDF', content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } } }, 403: E[403], 404: E[404] } } },
    '/postulaciones/{id}/analisis-ia': {
      post: { tags: ['IA'], summary: 'Generar análisis orientativo del CV con Gemini', security: seguro, parameters: [id], responses: { 201: { description: 'Análisis guardado como no revisado', content: json(ref('AnalisisIa')) }, 400: E[400], 403: E[403], 404: E[404], 503: error('IA no disponible', { codigo: 'SERVICIO_NO_DISPONIBLE', mensaje: 'La IA no está configurada: falta GEMINI_API_KEY en el servidor.' }) } },
    },
    '/analisis-ia/{id}/revision': { patch: { tags: ['IA'], summary: 'Registrar la revisión humana del análisis', security: seguro, parameters: [id], requestBody: { required: true, content: json({ type: 'object', properties: { comentario: { type: 'string' } } }, { comentario: 'Coincido con las brechas; se profundizará en la entrevista.' }) }, responses: { 200: { description: 'OK', content: json(ref('AnalisisIa')) }, 400: E[400], 404: E[404] } } },

    '/postulantes': {
      get: { tags: ['Postulantes'], summary: 'Listado (Analista: todos; Evaluador: los asignados)', security: seguro, responses: { 200: { description: 'OK', content: json({ type: 'array', items: ref('Postulante') }) }, 403: E[403] } },
      post: { tags: ['Postulantes'], summary: 'Registrar postulante (interno o externo)', security: seguro, requestBody: { required: true, content: json(ref('Postulante')) }, responses: { 201: { description: 'Creado' }, 400: E[400], 409: E[409] } },
    },
    '/postulantes/{id}': {
      get: { tags: ['Postulantes'], summary: 'Detalle', security: seguro, parameters: [id], responses: { 200: { description: 'OK', content: json(ref('Postulante')) }, 403: E[403], 404: E[404] } },
      put: { tags: ['Postulantes'], summary: 'Editar', security: seguro, parameters: [id], requestBody: { required: true, content: json(ref('Postulante')) }, responses: { 200: { description: 'OK' }, 400: E[400], 404: E[404] } },
    },

    '/solicitudes': {
      get: {
        tags: ['Solicitudes'], summary: 'Listado con filtros (el Evaluador solo ve las suyas)', security: seguro,
        parameters: [
          { name: 'estadoGeneral', in: 'query', schema: { type: 'string', enum: ['Pendiente', 'En proceso', 'Finalizada'] } },
          { name: 'etapa', in: 'query', schema: { type: 'string' } }, { name: 'evaluadorId', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'OK', content: json({ type: 'array', items: ref('Solicitud') }) }, 400: E[400], 401: E[401] },
      },
      post: { tags: ['Solicitudes'], summary: 'Crear solicitud de evaluación (Analista)', security: seguro, requestBody: { required: true, content: json({ type: 'object', required: ['postulanteId', 'cargo', 'familiaCargo', 'evaluadorId'], properties: { postulanteId: { type: 'string' }, postulacionId: { type: 'string' }, cargo: { type: 'string' }, familiaCargo: { type: 'string' }, evaluadorId: { type: 'string' }, observaciones: { type: 'string' } } }) }, responses: { 201: { description: 'Creada en etapa Evaluación recibida (Pendiente)', content: json(ref('Solicitud')) }, 400: E[400], 403: E[403] } },
    },
    '/solicitudes/{id}': {
      get: { tags: ['Solicitudes'], summary: 'Detalle', security: seguro, parameters: [id], responses: { 200: { description: 'OK', content: json(ref('Solicitud')) }, 403: E[403], 404: E[404] } },
      put: { tags: ['Solicitudes'], summary: 'Editar cargo, evaluador u observaciones (Analista)', security: seguro, parameters: [id], responses: { 200: { description: 'OK' }, 400: E[400], 409: E[409] } },
    },
    '/solicitudes/{id}/entrevista': { patch: { tags: ['Solicitudes'], summary: 'Agendar entrevista (Evaluador asignado)', security: seguro, parameters: [id], requestBody: { required: true, content: json({ type: 'object', properties: { fecha: { type: 'string', format: 'date' }, hora: { type: 'string' } } }, { fecha: '2026-12-02', hora: '10:30' }) }, responses: { 200: { description: 'Etapa Entrevista agendada (En proceso)' }, 400: E[400], 403: E[403], 409: E[409] } } },
    '/solicitudes/{id}/etapa': { patch: { tags: ['Solicitudes'], summary: 'Marcar entrevista realizada o reabrir informe', security: seguro, parameters: [id], requestBody: { required: true, content: json({ type: 'object', properties: { etapa: { type: 'string' } } }, { etapa: 'Entrevista realizada' }) }, responses: { 200: { description: 'OK' }, 403: E[403], 409: E[409] } } },
    '/solicitudes/{id}/informe': { put: { tags: ['Solicitudes'], summary: 'Guardar borrador o enviar informe (enviar=true)', security: seguro, parameters: [id], responses: { 200: { description: 'Con enviar=true pasa a Informe enviado (Finalizada)' }, 400: E[400], 403: E[403], 409: E[409] } } },
    '/solicitudes/{id}/recibido': { patch: { tags: ['Solicitudes'], summary: 'Confirmar recepción del informe (Analista)', security: seguro, parameters: [id], responses: { 200: { description: 'OK' }, 409: E[409] } } },
    '/solicitudes/{id}/historial': { get: { tags: ['Solicitudes'], summary: 'Historial de cambios de etapa', security: seguro, parameters: [id], responses: { 200: { description: 'OK' } } } },
    '/solicitudes/{id}/cv': { get: { tags: ['Solicitudes'], summary: 'CV del candidato (Analista o Evaluador asignado)', security: seguro, parameters: [id], responses: { 200: { description: 'PDF' }, 403: E[403], 404: E[404] } } },

    '/usuarios/directorio': { get: { tags: ['Usuarios'], summary: 'Usuarios activos (nombre y rol)', security: seguro, responses: { 200: { description: 'OK' } } } },
    '/usuarios': {
      get: { tags: ['Usuarios'], summary: 'Listado (Jefatura)', security: seguro, responses: { 200: { description: 'OK', content: json({ type: 'array', items: ref('Usuario') }) }, 403: E[403] } },
      post: { tags: ['Usuarios'], summary: 'Crear usuario interno (clave con bcrypt)', security: seguro, requestBody: { required: true, content: json({ type: 'object', properties: { nombre: { type: 'string' }, correo: { type: 'string' }, rol: { type: 'string' }, password: { type: 'string', minLength: 8 } } }) }, responses: { 201: { description: 'Creado' }, 400: E[400], 409: E[409] } },
    },
    '/usuarios/{id}': { put: { tags: ['Usuarios'], summary: 'Editar usuario (password opcional)', security: seguro, parameters: [id], responses: { 200: { description: 'OK' }, 400: E[400], 404: E[404], 409: E[409] } } },
    '/usuarios/{id}/activo': { patch: { tags: ['Usuarios'], summary: 'Activar o desactivar', security: seguro, parameters: [id], requestBody: { required: true, content: json({ type: 'object', properties: { activo: { type: 'boolean' } } }, { activo: false }) }, responses: { 200: { description: 'OK' }, 409: E[409] } } },

    '/dashboard': { get: { tags: ['Dashboard'], summary: 'Indicadores: Pendiente / En proceso / Finalizada, carga, resultados, ofertas', security: seguro, responses: { 200: { description: 'OK' }, 403: E[403] } } },
  },
}
