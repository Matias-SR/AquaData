import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
import { crearPdfTexto } from '../utils/pdfSimple.js'
import { slugNombre } from '../utils/validaciones.js'

// Datos 100 % ficticios para la demostración. Solo toca:
//   - las cuentas internas de prueba (@aquachile.cl, dominio corporativo simulado), a las que asigna DEMO_PASSWORD;
//   - los postulantes con correo @ejemplo.cl (y sus solicitudes/postulaciones);
//   - las ofertas de demo (ids fijos que empiezan con 0000…).

const SEED_SQL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../supabase/seed_demo.sql')

export const USUARIOS_DEMO = [
  { nombre: 'Carolina Muñoz Paredes', correo: 'analista@aquachile.cl', rol: 'analista' },
  { nombre: 'Patricio Soto Venegas', correo: 'evaluador@aquachile.cl', rol: 'evaluador' },
  { nombre: 'Daniela Ruiz Ortega', correo: 'evaluador2@aquachile.cl', rol: 'evaluador' },
  { nombre: 'Andrés Vidal Rojas', correo: 'jefatura@aquachile.cl', rol: 'jefatura' },
]

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

export const OFERTAS_DEMO = [
  {
    id: id(1), cargo: 'Analista de Calidad', familia: 'Profesional B C', ubicacion: 'Planta Calbuco', modalidad: 'Presencial',
    dias: 6, cierre: 24, cupos: 2, sueldo: [1100000, 1400000], publicada: true,
    descripcion: 'Buscamos profesional para asegurar la calidad e inocuidad del salmón en la línea de proceso primario de Planta Calbuco.',
    funciones: 'Muestreo de producto en línea; control de puntos críticos (HACCP); registro y análisis de no conformidades; apoyo en auditorías de clientes.',
    requisitos: 'Título de Ingeniería en Alimentos, Acuicultura o afín. Al menos 2 años de experiencia en control de calidad en planta de alimentos. Manejo de Excel intermedio.',
    beneficios: 'Bus de acercamiento, casino, seguro complementario de salud y bono de producción.',
  },
  {
    id: id(2), cargo: 'Operario/a de Planta', familia: 'Operario Calificado', ubicacion: 'Planta Magallanes', modalidad: 'Presencial',
    dias: 4, cierre: 10, cupos: 15, sueldo: [620000, 720000], publicada: true,
    descripcion: 'Temporada alta: se requieren operarios y operarias para las líneas de faenado y fileteo de Planta Magallanes.',
    funciones: 'Operar las líneas de faenado y fileteo; cumplir procedimientos de higiene; registrar producción del turno.',
    requisitos: 'Enseñanza media completa. Disponibilidad para turnos rotativos. Deseable experiencia en planta de proceso.',
    beneficios: 'Alojamiento para trabajadores de otras regiones, casino y bono de asistencia.',
  },
  {
    id: id(3), cargo: 'Técnico/a en Mantención Eléctrica', familia: 'Técnico A', ubicacion: 'Planta Pargua', modalidad: 'Presencial',
    dias: 10, cierre: 20, cupos: 1, sueldo: [950000, 1150000], publicada: true,
    descripcion: 'Técnico eléctrico para mantención preventiva y correctiva de equipos de frío y líneas automatizadas.',
    funciones: 'Plan de mantención preventiva; diagnóstico de fallas eléctricas; registro en sistema de mantención; turnos de emergencia.',
    requisitos: 'Título técnico en Electricidad o Electromecánica. Licencia SEC clase D o superior. 3 años de experiencia industrial.',
    beneficios: 'Bono de turno, capacitación certificada y seguro complementario.',
  },
  {
    id: id(4), cargo: 'Supervisor/a de Turno', familia: 'Supervisor B', ubicacion: 'Piscicultura Sur', modalidad: 'Presencial',
    dias: 2, cierre: 28, cupos: 1, sueldo: [1300000, 1600000], publicada: true,
    descripcion: 'Liderar un equipo de 12 personas en la operación de la piscicultura, asegurando bienestar animal y seguridad.',
    funciones: 'Coordinar al equipo del turno; controlar parámetros de agua; reportar indicadores; promover conductas seguras.',
    requisitos: 'Técnico o profesional en Acuicultura. Experiencia de 2 años liderando equipos en centros de cultivo.',
    beneficios: 'Bono por cumplimiento, vehículo de acercamiento y seguro complementario.',
  },
  {
    id: id(5), cargo: 'Analista de Datos de Producción', familia: 'Profesional A', ubicacion: 'Oficina Central', modalidad: 'Híbrida',
    dias: 8, cierre: 22, cupos: 1, sueldo: [1600000, 2000000], publicada: true,
    descripcion: 'Profesional para construir reportes y modelos de la operación productiva, trabajando 3 días en oficina y 2 remoto.',
    funciones: 'Construir tableros de producción; automatizar reportes; apoyar proyectos de mejora continua con datos.',
    requisitos: 'Ingeniería Civil Industrial, Informática o afín. Dominio de SQL y Power BI. Deseable Python.',
    beneficios: 'Modalidad híbrida, bono anual y seguro complementario.',
  },
  {
    id: id(6), cargo: 'Ejecutivo/a de Atención a Clientes', familia: 'Profesional B C', ubicacion: 'Oficina Central', modalidad: 'Remota',
    dias: 0, cierre: null, cupos: 1, sueldo: [900000, 1100000], publicada: false,
    descripcion: 'Oferta en preparación para atender a clientes internacionales de Norteamérica y Asia en forma remota.',
    funciones: 'Gestionar pedidos y reclamos de clientes; coordinar con logística; mantener actualizado el CRM.',
    requisitos: 'Profesional del área comercial. Inglés avanzado. 2 años de experiencia en servicio al cliente.',
    beneficios: 'Trabajo remoto, horario flexible y bono por desempeño.',
  },
  {
    id: id(7), cargo: 'Asistente de Bodega y Despacho', familia: 'Operario Calificado', ubicacion: 'Planta Calbuco', modalidad: 'Presencial',
    dias: 25, cierre: null, cupos: 2, sueldo: [650000, 750000], publicada: false, cerrada: 'Vacantes cubiertas',
    descripcion: 'Apoyo en la recepción de insumos, almacenamiento en frío y despacho de producto terminado de Planta Calbuco.',
    funciones: 'Recepción y registro de insumos; control de inventario en cámaras de frío; preparación de despachos.',
    requisitos: 'Enseñanza media completa. Deseable licencia de grúa horquilla y experiencia en bodega.',
    beneficios: 'Bus de acercamiento, casino y bono de producción.',
  },
]

const CV_DEMO = [
  {
    oferta: id(1), nombre: 'Francisca Lagos Bustamante', rut: '15.678.901-1', correo: 'francisca.lagos@ejemplo.cl', telefono: '+56 9 5432 1098',
    lineas: [
      'CURRÍCULUM VITAE (FICTICIO)', 'Francisca Lagos Bustamante', 'francisca.lagos@ejemplo.cl · +56 9 5432 1098', '',
      'Formación: Ingeniería en Alimentos, Universidad Austral (2019).',
      'Experiencia: Analista de calidad en planta de proceso de salmón (3 años).',
      '- Muestreo en línea y control de puntos críticos HACCP.', '- Elaboración de informes de no conformidad.',
      '- Apoyo en auditorías BRC de clientes internacionales.', 'Herramientas: Excel intermedio, SAP básico.',
      'Competencias: trabajo en equipo, orientación al detalle, comunicación.',
    ],
  },
  {
    oferta: id(1), nombre: 'Rodrigo Saavedra Ulloa', rut: '16.543.210-K', correo: 'rodrigo.saavedra@ejemplo.cl', telefono: '+56 9 7654 3210',
    lineas: [
      'CURRÍCULUM VITAE (FICTICIO)', 'Rodrigo Saavedra Ulloa', '', 'Formación: Técnico en Acuicultura (2021).',
      'Experiencia: Asistente de centro de cultivo (1 año).', '- Registro de parámetros de agua.', '- Alimentación y monitoreo de peces.',
      'Herramientas: Excel básico.', 'Disponibilidad para trabajar en turnos.',
    ],
  },
  {
    oferta: id(2), nombre: 'Daniela Paredes Oyarzún', rut: '19.876.543-0', correo: 'daniela.paredes@ejemplo.cl', telefono: '+56 9 6543 2109',
    lineas: [
      'CURRÍCULUM VITAE (FICTICIO)', 'Daniela Paredes Oyarzún', '', 'Educación: Enseñanza media completa (2018).',
      'Experiencia: Operaria de línea en planta de mitílidos (2 temporadas).', '- Fileteo y envasado.', '- Cumplimiento de normas de higiene.',
      'Disponibilidad inmediata para turnos rotativos.',
    ],
  },
]

export async function sembrarUsuarios(db, password) {
  if (!password || password.length < 8) throw new Error('Define DEMO_PASSWORD (mínimo 8 caracteres) para las cuentas de demo.')
  const hash = await bcrypt.hash(password, 10)
  for (const u of USUARIOS_DEMO) {
    // Si la cuenta ya existe (por ejemplo en Supabase) se actualizan su nombre, rol y contraseña de demo.
    const { rows } = await db.query(
      'update perfiles set password_hash = $1, activo = true, nombre = $3, rol = $4 where lower(correo) = $2 returning id',
      [hash, u.correo, u.nombre, u.rol])
    if (!rows.length) {
      await db.query(
        'insert into perfiles (nombre, correo, rol, activo, password_hash) values ($1, $2, $3, true, $4)',
        [u.nombre, u.correo, u.rol, hash],
      )
    }
  }
}

export async function sembrarDemo(db, almacenamiento, { password }) {
  await sembrarUsuarios(db, password)
  // Postulantes, solicitudes e informes de demo (mismo script que se usa en Supabase).
  await db.exec(await readFile(SEED_SQL, 'utf8'))

  const { rows: analistas } = await db.query("select id from perfiles where correo = 'analista@aquachile.cl'")
  const analistaId = analistas[0].id
  await db.query('delete from postulaciones where oferta_id = any($1)', [OFERTAS_DEMO.map((o) => o.id)])
  for (const o of OFERTAS_DEMO) {
    await db.query(
      `insert into ofertas (id, cargo, familia_cargo, ubicacion, modalidad, fecha_publicacion, cupos, descripcion, funciones,
         requisitos, beneficios, sueldo_min, sueldo_max, publicada, creada_por, fecha_cierre, cerrada, motivo_cierre, cerrada_en)
       values ($1, $2, $3, $4, $5, case when $14 or $17::text is not null then current_date - $6::int end, $7, $8, $9, $10, $11, $12, $13, $14, $15,
         case when $17::text is not null then current_date - 3 when $16::int is not null then current_date + $16::int end,
         $17::text is not null, $17, case when $17::text is not null then now() - interval '3 days' end)
       on conflict (id) do update set cargo = excluded.cargo, familia_cargo = excluded.familia_cargo, ubicacion = excluded.ubicacion,
         modalidad = excluded.modalidad, fecha_publicacion = excluded.fecha_publicacion, cupos = excluded.cupos,
         descripcion = excluded.descripcion, funciones = excluded.funciones, requisitos = excluded.requisitos,
         beneficios = excluded.beneficios, sueldo_min = excluded.sueldo_min, sueldo_max = excluded.sueldo_max,
         publicada = excluded.publicada, fecha_cierre = excluded.fecha_cierre, cerrada = excluded.cerrada,
         motivo_cierre = excluded.motivo_cierre, cerrada_en = excluded.cerrada_en, updated_at = now()`,
      [o.id, o.cargo, o.familia, o.ubicacion, o.modalidad, o.dias, o.cupos, o.descripcion, o.funciones, o.requisitos,
        o.beneficios, o.sueldo[0], o.sueldo[1], o.publicada, analistaId, o.cierre ?? null, o.cerrada ?? null],
    )
  }

  // Postulaciones de ejemplo con CV ficticio guardado en su carpeta privada.
  for (const [i, cv] of CV_DEMO.entries()) {
    const oferta = OFERTAS_DEMO.find((o) => o.id === cv.oferta)
    const { rows } = await db.query(
      `insert into postulantes (rut, nombre_completo, correo, telefono, cargo, familia_cargo, origen, ubicacion, referido,
         cv_nombre_archivo, fecha_postulacion)
       values ($1, $2, $3, $4, $5, $6, 'Externo', $7, false, $8, now() - ($9::int || ' hours')::interval) returning id`,
      [cv.rut, cv.nombre, cv.correo, cv.telefono, oferta.cargo, oferta.familia, oferta.ubicacion, `CV_${slugNombre(cv.nombre)}.pdf`, 30 - i * 8],
    )
    const postulacionId = id(100 + i)
    const carpeta = `${slugNombre(cv.nombre)}_${postulacionId}`
    const nombreArchivo = `CV_${slugNombre(cv.nombre)}.pdf`
    const contenido = crearPdfTexto(cv.lineas)
    await almacenamiento.guardar({ carpeta, nombreArchivo, contenido, tipoMime: 'application/pdf' })
    await db.query(
      `insert into postulaciones (id, oferta_id, postulante_id, cv_carpeta, cv_ruta, cv_nombre_original, cv_tipo, cv_tamano, created_at)
       values ($1, $2, $3, $4, $5, $6, 'application/pdf', $7, now() - ($8::int || ' hours')::interval)`,
      [postulacionId, cv.oferta, rows[0].id, carpeta, `${carpeta}/${nombreArchivo}`, nombreArchivo, contenido.length, 30 - i * 8],
    )
    await db.query(
      `insert into archivos (postulacion_id, tipo, carpeta, ruta, nombre, tipo_mime, tamano, created_at)
       values ($1, 'CV', $2, $3, $4, 'application/pdf', $5, now() - ($6::int || ' hours')::interval)
       on conflict (ruta) do nothing`,
      [postulacionId, carpeta, `${carpeta}/${nombreArchivo}`, nombreArchivo, contenido.length, 30 - i * 8],
    )
  }
}
