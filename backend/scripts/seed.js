// Carga los datos ficticios de demostración en la base configurada (local o Supabase).
// Uso: npm run seed   (requiere DEMO_PASSWORD en backend/.env)
import { cargarEntorno, crearConfig } from '../src/config.js'
import { crearDependencias } from '../src/dependencias.js'
import { sembrarDemo } from '../src/db/semilla.js'

cargarEntorno()
const config = crearConfig()
const { db, almacenamiento } = await crearDependencias(config)
try {
  await sembrarDemo(db, almacenamiento, { password: process.env.DEMO_PASSWORD })
  const { rows } = await db.query(`select
    (select count(*) from ofertas)::int as ofertas, (select count(*) from postulaciones)::int as postulaciones,
    (select count(*) from postulantes)::int as postulantes, (select count(*) from solicitudes)::int as solicitudes`)
  console.log('Datos de demo cargados:', rows[0])
} finally {
  await db.cerrar()
}
