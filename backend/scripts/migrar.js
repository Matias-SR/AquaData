// Ejecuta db/migracion_ea3.sql y db/migracion_eft.sql en la base configurada (DATABASE_URL de Supabase).
// Alternativa: copiar el archivo en Supabase → SQL Editor y presionar Run.
import { cargarEntorno, crearConfig } from '../src/config.js'
import { crearDb, leerSql } from '../src/db/index.js'

cargarEntorno()
const config = crearConfig()
const db = await crearDb(config.db)
try {
  await db.exec(await leerSql('migracion_ea3.sql'))
  await db.exec(await leerSql('migracion_eft.sql'))
  console.log(`Migraciones EA3 y EFT aplicadas en ${db.driver}.`)
} finally {
  await db.cerrar()
}
