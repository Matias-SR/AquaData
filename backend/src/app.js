import { existsSync } from 'node:fs'
import path from 'node:path'
import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import swaggerUi from 'swagger-ui-express'
import { autenticar } from './middlewares/auth.js'
import { manejadorErrores, rutaNoEncontrada } from './middlewares/errores.js'
import { especificacionOpenApi } from './docs/openapi.js'
import { rutasAuth } from './routes/auth.js'
import { rutasPublicas } from './routes/publico.js'
import { rutasOfertas } from './routes/ofertas.js'
import { rutasPostulantes } from './routes/postulantes.js'
import { rutasPostulaciones, rutasAnalisisIa } from './routes/postulaciones.js'
import { rutasSolicitudes } from './routes/solicitudes.js'
import { rutasUsuarios } from './routes/usuarios.js'
import { rutasDashboard } from './routes/dashboard.js'
import { rutasIntegraciones } from './routes/integraciones.js'

// Monolito: toda la lógica de negocio vive en esta aplicación Express. En producción también
// entrega el frontend React compilado (carpeta dist), así frontend y API comparten dominio.
export function crearApp({ db, almacenamiento, ia, config, fetchImpl }) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)

  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('X-Frame-Options', 'DENY')
    res.set('Referrer-Policy', 'same-origin')
    next()
  })
  app.use(cors({ origin: config.origenesCors, credentials: true }))
  app.use(express.json({ limit: '6mb' }))
  app.use(cookieParser())

  const verificarSesion = autenticar({ db, secreto: config.jwtSecreto })
  const api = express.Router()

  api.get('/salud', async (_req, res) => {
    await db.query('select 1')
    res.json({ estado: 'ok', baseDeDatos: db.driver, almacenamiento: almacenamiento.tipo, ia: ia.configurado ? ia.modelo : 'sin configurar' })
  })
  api.get('/openapi.json', (_req, res) => res.json(especificacionOpenApi))
  api.use('/docs', swaggerUi.serve, swaggerUi.setup(especificacionOpenApi, {
    customSiteTitle: 'AquaData API · Swagger',
    swaggerOptions: { persistAuthorization: true },
  }))

  // Rutas públicas (sin login).
  api.use('/auth', rutasAuth({ db, config, autenticar: verificarSesion }))
  api.use('/public', rutasPublicas({ db, almacenamiento, config }))

  // Desde aquí todo exige un JWT válido.
  api.use(verificarSesion)
  api.use('/ofertas', rutasOfertas({ db }))
  api.use('/postulantes', rutasPostulantes({ db }))
  api.use('/postulaciones', rutasPostulaciones({ db, almacenamiento, ia }))
  api.use('/analisis-ia', rutasAnalisisIa({ db }))
  api.use('/solicitudes', rutasSolicitudes({ db, almacenamiento }))
  api.use('/usuarios', rutasUsuarios({ db }))
  api.use('/dashboard', rutasDashboard({ db }))
  api.use(rutasIntegraciones({ config, fetchImpl }))
  api.use(rutaNoEncontrada)

  app.use('/api', api)

  if (config.carpetaFrontend && existsSync(path.join(config.carpetaFrontend, 'index.html'))) {
    app.use(express.static(config.carpetaFrontend, { index: false, maxAge: '1h' }))
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(config.carpetaFrontend, 'index.html')))
  }

  app.use(manejadorErrores)
  return app
}
