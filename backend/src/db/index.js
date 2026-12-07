import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import pg from 'pg'

const CARPETA_SQL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../db')

// Las fechas (DATE) llegan como texto "AAAA-MM-DD": así no se corren por la zona horaria.
const TIPO_DATE = 1082
pg.types.setTypeParser(TIPO_DATE, (valor) => valor)

// Envuelve un cliente con la misma interfaz para PostgreSQL (Supabase) y PGlite (local/pruebas).
function envolver({ consultar, ejecutar, transaccion, cerrar, driver }) {
  return {
    driver,
    query: consultar,
    // Ejecuta un script con varias sentencias (sin parámetros).
    exec: ejecutar,
    // Ejecuta varias consultas como una sola unidad. `usuarioId` queda disponible para el
    // trigger del historial de etapas mediante set_config('app.usuario_id').
    async transaccion(fn, { usuarioId } = {}) {
      return transaccion(async (tx) => {
        if (usuarioId) await tx.query("select set_config('app.usuario_id', $1, true)", [String(usuarioId)])
        return fn(tx)
      })
    },
    cerrar,
  }
}

async function crearPostgres(url) {
  const ssl = /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false }
  const pool = new pg.Pool({ connectionString: url, ssl, max: 5 })
  return envolver({
    driver: 'postgres',
    consultar: (texto, params) => pool.query(texto, params),
    ejecutar: (sql) => pool.query(sql),
    transaccion: async (fn) => {
      const cliente = await pool.connect()
      try {
        await cliente.query('begin')
        const resultado = await fn({ query: (t, p) => cliente.query(t, p) })
        await cliente.query('commit')
        return resultado
      } catch (error) {
        await cliente.query('rollback')
        throw error
      } finally {
        cliente.release()
      }
    },
    cerrar: () => pool.end(),
  })
}

async function crearPglite(carpetaDatos) {
  const { PGlite } = await import('@electric-sql/pglite')
  if (carpetaDatos) await mkdir(path.dirname(carpetaDatos), { recursive: true })
  const db = new PGlite(carpetaDatos || undefined, { parsers: { [TIPO_DATE]: (valor) => valor } })
  await db.waitReady
  return envolver({
    driver: 'pglite',
    consultar: (texto, params) => db.query(texto, params),
    ejecutar: (sql) => db.exec(sql),
    transaccion: (fn) => db.transaction((tx) => fn({ query: (t, p) => tx.query(t, p) })),
    cerrar: () => db.close(),
  })
}

// DB_DRIVER=postgres usa DATABASE_URL (Supabase). DB_DRIVER=pglite usa una base PostgreSQL embebida
// guardada en disco (PGLITE_DIR) o en memoria si no se indica carpeta (pruebas).
export async function crearDb({ driver = 'postgres', url, carpetaDatos } = {}) {
  if (driver === 'pglite') return crearPglite(carpetaDatos)
  if (!url) throw new Error('Falta DATABASE_URL para conectar con PostgreSQL.')
  return crearPostgres(url)
}

export async function leerSql(nombre) {
  return readFile(path.join(CARPETA_SQL, nombre), 'utf8')
}

// Prepara una base PGlite vacía con el esquema base y las migraciones de la EA3 y la EFT.
export async function prepararEsquemaLocal(db) {
  if (db.driver !== 'pglite') throw new Error('El esquema base solo se crea en la base local.')
  await ejecutarScript(db, await leerSql('esquema_base.sql'))
  await ejecutarScript(db, await leerSql('migracion_ea3.sql'))
  await ejecutarScript(db, await leerSql('migracion_eft.sql'))
}

export async function ejecutarScript(db, sql) {
  return db.exec(sql)
}
