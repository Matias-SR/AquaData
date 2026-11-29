import { cargarEntorno, crearConfig } from './config.js'
import { crearDependencias } from './dependencias.js'
import { crearApp } from './app.js'

async function iniciar() {
  cargarEntorno()
  const config = crearConfig()
  const dependencias = await crearDependencias(config)
  const app = crearApp({ ...dependencias, config })
  app.listen(config.puerto, () => {
    console.log(`AquaData API en http://localhost:${config.puerto}/api`)
    console.log(`Swagger en http://localhost:${config.puerto}/api/docs`)
    console.log(`Base de datos: ${dependencias.db.driver} · CV: ${dependencias.almacenamiento.tipo} · IA: ${dependencias.ia.configurado ? dependencias.ia.modelo : 'sin GEMINI_API_KEY'}`)
  })
}

iniciar().catch((error) => {
  console.error('No fue posible iniciar el backend:', error.message)
  process.exit(1)
})
