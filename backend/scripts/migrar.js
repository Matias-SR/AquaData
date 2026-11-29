// Ejecuta db/migracion_ea3.sql en la base configurada (DATABASE_URL de Supabase).
// Alternativa: copiar el archivo en Supabase → SQL Editor y presionar Run.
import { cargarEntorno, crearConfig } from '../src/config.js'
import { crearDb, leerSql } from '../src/db/index.js'

cargarEntorno()
const config = crearConfig()
const db = await crearDb(config.db)
try {
  await db.exec(await leerSql('migracion_ea3.sql'))
  console.log(`Migración EA3 aplicada en ${db.driver}.`)
} finally {
  await db.cerrar()
}
