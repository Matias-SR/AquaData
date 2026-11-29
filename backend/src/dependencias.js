import { crearDb, prepararEsquemaLocal } from './db/index.js'
import { crearAlmacenamientoLocal, crearAlmacenamientoSupabase } from './services/almacenamiento.js'
import { crearServicioIa } from './services/ia.js'

export async function crearDependencias(config) {
  const db = await crearDb(config.db)
  // La base local se crea sola. En Supabase la migración se ejecuta una vez (npm run migrar o SQL Editor).
  if (db.driver === 'pglite') await prepararEsquemaLocal(db)
  const almacenamiento = config.almacenamiento.driver === 'supabase'
    ? crearAlmacenamientoSupabase({
      url: config.almacenamiento.supabaseUrl,
      claveServicio: config.almacenamiento.claveServicio,
      bucket: config.almacenamiento.bucket,
    })
    : crearAlmacenamientoLocal(config.almacenamiento.carpeta)
  const ia = crearServicioIa(config.ia)
  return { db, almacenamiento, ia }
}
