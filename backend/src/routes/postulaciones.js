import { Router } from 'express'
import { requierePermiso } from '../middlewares/auth.js'
import { errores } from '../middlewares/errores.js'
import { MENSAJES } from '../services/correo.js'
import { extraerTextoPdf } from '../services/ia.js'
import { mapAnalisis, mapArchivo, mapPostulacion } from '../utils/mapeos.js'
import { ESTADOS_POSTULACION } from '../utils/validaciones.js'

const SELECT_POSTULACION = `
  select pa.*, o.cargo as oferta_cargo, o.familia_cargo as oferta_familia, o.ubicacion as oferta_ubicacion,
         p.nombre_completo as postulante_nombre, p.rut as postulante_rut, p.correo as postulante_correo,
         p.telefono as postulante_telefono, p.origen as postulante_origen,
         (select s.id from solicitudes s where s.postulacion_id = pa.id order by s.created_at desc limit 1) as solicitud_id,
         exists (select 1 from analisis_ia a where a.postulacion_id = pa.id) as tiene_analisis
  from postulaciones pa
  join ofertas o on o.id = pa.oferta_id
  join postulantes p on p.id = pa.postulante_id`

const SELECT_ANALISIS = `
  select a.*, r.nombre as revisado_por_nombre from analisis_ia a left join perfiles r on r.id = a.revisado_por`

// Postulaciones recibidas desde el portal público, CV privado y apoyo de IA (solo Analista).
export function rutasPostulaciones({ db, almacenamiento, ia, correo }) {
  const router = Router()
  router.use(requierePermiso('postulaciones:ver'))

  const buscar = async (id) => {
    const { rows } = await db.query(`${SELECT_POSTULACION} where pa.id = $1`, [id])
    if (!rows[0]) throw errores.noEncontrado('No encontramos la postulación.')
    return rows[0]
  }

  router.get('/', async (req, res) => {
    const filtros = []
    const valores = []
    if (req.query.ofertaId) {
      valores.push(req.query.ofertaId)
      filtros.push(`pa.oferta_id = $${valores.length}`)
    }
    if (req.query.estado) {
      if (!ESTADOS_POSTULACION.includes(req.query.estado)) throw errores.validacion({ estado: 'Estado de postulación no válido.' })
      valores.push(req.query.estado)
      filtros.push(`pa.estado = $${valores.length}`)
    }
    const where = filtros.length ? `where ${filtros.join(' and ')}` : ''
    const { rows } = await db.query(`${SELECT_POSTULACION} ${where} order by pa.created_at desc`, valores)
    res.json(rows.map(mapPostulacion))
  })

  router.get('/:id', async (req, res) => {
    const postulacion = mapPostulacion(await buscar(req.params.id))
    const { rows } = await db.query(`${SELECT_ANALISIS} where a.postulacion_id = $1 order by a.created_at desc`, [req.params.id])
    const { rows: archivos } = await db.query(
      `select a.*, u.nombre as subido_por_nombre from archivos a left join perfiles u on u.id = a.subido_por
       where a.postulacion_id = $1 order by a.created_at`, [req.params.id])
    res.json({ ...postulacion, analisisIa: rows.map(mapAnalisis), archivos: archivos.map(mapArchivo) })
  })

  router.patch('/:id/estado', requierePermiso('postulaciones:gestionar'), async (req, res) => {
    const estado = req.body?.estado
    if (!ESTADOS_POSTULACION.includes(estado)) {
      throw errores.validacion({ estado: `Usa uno de: ${ESTADOS_POSTULACION.join(', ')}.` })
    }
    const actual = await buscar(req.params.id)
    if (actual.estado === 'Derivada a evaluación' && estado !== 'Derivada a evaluación') {
      throw errores.conflicto('La postulación ya tiene una solicitud de evaluación: gestiona el cierre desde la solicitud.')
    }
    await db.query('update postulaciones set estado = $1 where id = $2', [estado, req.params.id])
    // Aviso respetuoso al postulante cuando su postulación no continúa (solo al cambiar a ese estado).
    if (estado === 'No continúa' && actual.estado !== 'No continúa') {
      await correo.enviar({
        evento: 'Postulación no continúa', para: actual.postulante_correo, postulacionId: actual.id,
        mensaje: MENSAJES.postulacionNoContinua({ nombre: actual.postulante_nombre, cargo: actual.oferta_cargo }),
      })
    }
    res.json(mapPostulacion(await buscar(req.params.id)))
  })

  router.get('/:id/cv', requierePermiso('cv:descargar'), async (req, res) => {
    const fila = await buscar(req.params.id)
    const contenido = await almacenamiento.leer(fila.cv_ruta)
    res.set('Content-Type', fila.cv_tipo)
    res.set('Content-Disposition', `inline; filename="${encodeURIComponent(fila.cv_nombre_original)}"`)
    res.set('Cache-Control', 'private, no-store')
    res.send(contenido)
  })

  // Genera un análisis orientativo con IA. Queda guardado como "no revisado" hasta que el analista lo revise.
  router.post('/:id/analisis-ia', requierePermiso('ia:usar'), async (req, res) => {
    const fila = await buscar(req.params.id)
    const { rows: ofertas } = await db.query('select * from ofertas where id = $1', [fila.oferta_id])
    const contenido = await almacenamiento.leer(fila.cv_ruta)
    let textoCv = ''
    try {
      textoCv = await extraerTextoPdf(contenido)
    } catch {
      throw errores.validacion({ cv: 'No se pudo leer el PDF del CV.' }, 'El CV no tiene texto legible.')
    }
    const resultado = await ia.analizar({ oferta: ofertas[0], textoCv })
    const { rows } = await db.query(
      `insert into analisis_ia (postulacion_id, modelo, resumen, fortalezas, brechas, preguntas, criterios, puntaje, advertencias, solicitado_por)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
      [req.params.id, resultado.modelo, resultado.resumen, JSON.stringify(resultado.fortalezas), JSON.stringify(resultado.brechas),
        JSON.stringify(resultado.preguntas), JSON.stringify(resultado.criterios), resultado.puntaje, resultado.advertencias, req.usuario.id],
    )
    if (fila.estado === 'Recibida') await db.query("update postulaciones set estado = 'En revisión' where id = $1", [req.params.id])
    const { rows: guardado } = await db.query(`${SELECT_ANALISIS} where a.id = $1`, [rows[0].id])
    res.status(201).json(mapAnalisis(guardado[0]))
  })

  return router
}

// Revisión humana obligatoria del análisis de IA.
export function rutasAnalisisIa({ db }) {
  const router = Router()
  router.use(requierePermiso('ia:usar'))

  router.patch('/:id/revision', async (req, res) => {
    const comentario = String(req.body?.comentario ?? '').trim()
    if (comentario.length < 10) {
      throw errores.validacion({ comentario: 'Escribe tu revisión del análisis (mínimo 10 caracteres).' })
    }
    const { rows } = await db.query(
      `update analisis_ia set revisado = true, revisado_por = $1, revisado_at = now(), comentario_revision = $2
       where id = $3 returning id`,
      [req.usuario.id, comentario, req.params.id],
    )
    if (!rows[0]) throw errores.noEncontrado('No encontramos el análisis.')
    const { rows: guardado } = await db.query(`${SELECT_ANALISIS} where a.id = $1`, [req.params.id])
    res.json(mapAnalisis(guardado[0]))
  })

  return router
}
