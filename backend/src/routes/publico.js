import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import multer from 'multer'
import { errores, exigirValido } from '../middlewares/errores.js'
import { limitarIntentos } from '../middlewares/limite.js'
import { CV_TAMANO_MAXIMO, validarArchivoCv } from '../services/almacenamiento.js'
import { MENSAJES } from '../services/correo.js'
import { mapOferta } from '../utils/mapeos.js'
import { FAMILIAS_CARGO, MODALIDADES, formatearRut, hoyChile, slugNombre, validarPostulante } from '../utils/validaciones.js'

// Una oferta está vigente si está publicada, no fue cerrada y su fecha de cierre no pasó.
const VIGENTE = 'publicada = true and cerrada = false and (fecha_cierre is null or fecha_cierre >= $1::date)'

// Portal público: cualquier persona ve las ofertas publicadas y postula sin iniciar sesión.
export function rutasPublicas({ db, almacenamiento, correo, config }) {
  const router = Router()
  const subida = multer({ storage: multer.memoryStorage(), limits: { fileSize: CV_TAMANO_MAXIMO, files: 1 } })

  router.get('/ofertas', async (req, res) => {
    const filtros = [VIGENTE]
    const valores = [hoyChile()]
    const q = String(req.query.q ?? '').trim()
    if (q) {
      valores.push(`%${q}%`)
      filtros.push(`(cargo ilike $${valores.length} or descripcion ilike $${valores.length} or ubicacion ilike $${valores.length})`)
    }
    if (req.query.familia) {
      if (!FAMILIAS_CARGO.includes(req.query.familia)) throw errores.validacion({ familia: 'Familia de cargo no válida.' })
      valores.push(req.query.familia)
      filtros.push(`familia_cargo = $${valores.length}`)
    }
    if (req.query.modalidad) {
      if (!MODALIDADES.includes(req.query.modalidad)) throw errores.validacion({ modalidad: 'Modalidad no válida.' })
      valores.push(req.query.modalidad)
      filtros.push(`modalidad = $${valores.length}`)
    }
    const { rows } = await db.query(
      `select * from ofertas where ${filtros.join(' and ')} order by fecha_publicacion desc nulls last, created_at desc`,
      valores,
    )
    res.json(rows.map((row) => mapOferta(row, { publica: true })))
  })

  router.get('/ofertas/:id', async (req, res) => {
    const { rows } = await db.query(`select * from ofertas where id = $2 and ${VIGENTE}`, [hoyChile(), req.params.id])
    if (!rows[0]) throw errores.noEncontrado('La oferta no existe, ya cerró o no está publicada.')
    res.json(mapOferta(rows[0], { publica: true }))
  })

  router.post(
    '/ofertas/:id/postulaciones',
    limitarIntentos({ maximo: config.maxPostulacionesPorHora, ventanaMs: 60 * 60 * 1000, mensaje: 'Demasiadas postulaciones desde esta conexión. Intenta más tarde.' }),
    subida.single('cv'),
    async (req, res) => {
      const { rows: ofertas } = await db.query(`select * from ofertas where id = $2 and ${VIGENTE}`, [hoyChile(), req.params.id])
      const oferta = ofertas[0]
      if (!oferta) throw errores.noEncontrado('La oferta no existe, ya cerró o no está publicada.')

      const datos = {
        nombre: String(req.body?.nombre ?? '').trim(),
        rut: String(req.body?.rut ?? '').trim(),
        correo: String(req.body?.correo ?? '').trim().toLowerCase(),
        telefono: String(req.body?.telefono ?? '').trim(),
        mensaje: String(req.body?.mensaje ?? '').trim().slice(0, 1000),
      }
      const detalles = validarPostulante(datos)
      if (req.body?.consentimiento !== 'true') detalles.consentimiento = 'Debes aceptar el uso de tus datos para este proceso de selección.'
      const errorCv = validarArchivoCv(req.file)
      if (errorCv) detalles.cv = errorCv
      if (detalles.cv && Object.keys(detalles).length === 1 && req.file) {
        throw errores.archivo(errorCv)
      }
      exigirValido(detalles)

      const rut = formatearRut(datos.rut)
      const postulacionId = randomUUID()
      const carpeta = `${slugNombre(datos.nombre)}_${postulacionId}`

      const resultado = await db.transaccion(async (tx) => {
        const { rows: existentes } = await tx.query(
          "select id from postulantes where regexp_replace(upper(rut), '[^0-9K]', '', 'g') = $1",
          [rut.replace(/[^0-9K]/g, '')],
        )
        let postulanteId = existentes[0]?.id
        if (postulanteId) {
          const { rows: repetidas } = await tx.query(
            'select 1 from postulaciones where oferta_id = $1 and postulante_id = $2', [oferta.id, postulanteId])
          if (repetidas.length) throw errores.conflicto('Ya existe una postulación con este RUT para esta oferta.')
        } else {
          const { rows } = await tx.query(
            `insert into postulantes (rut, nombre_completo, correo, telefono, cargo, familia_cargo, origen, ubicacion,
               referido, cv_nombre_archivo, fecha_postulacion)
             values ($1, $2, $3, $4, $5, $6, 'Externo', $7, false, $8, now()) returning id`,
            [rut, datos.nombre, datos.correo, datos.telefono, oferta.cargo, oferta.familia_cargo, oferta.ubicacion, req.file.originalname],
          )
          postulanteId = rows[0].id
        }

        // Primero se registra la postulación y luego se guarda el archivo: si el guardado falla,
        // la transacción se revierte y no queda una postulación sin CV.
        const nombreArchivo = `CV_${slugNombre(datos.nombre)}.pdf`
        await tx.query(
          `insert into postulaciones (id, oferta_id, postulante_id, mensaje, cv_carpeta, cv_ruta, cv_nombre_original, cv_tipo, cv_tamano)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [postulacionId, oferta.id, postulanteId, datos.mensaje || null, carpeta, `${carpeta}/${nombreArchivo}`,
            req.file.originalname, req.file.mimetype, req.file.size],
        )
        await tx.query(
          `insert into archivos (postulacion_id, tipo, carpeta, ruta, nombre, tipo_mime, tamano)
           values ($1, 'CV', $2, $3, $4, $5, $6)`,
          [postulacionId, carpeta, `${carpeta}/${nombreArchivo}`, req.file.originalname, req.file.mimetype, req.file.size],
        )
        await almacenamiento.guardar({ carpeta, nombreArchivo, contenido: req.file.buffer, tipoMime: req.file.mimetype })
        return { postulanteId }
      })

      // Avisos por correo: confirmación al postulante y alerta a los analistas (sin adjuntar el CV).
      await correo.enviar({
        evento: 'Confirmación de postulación', para: datos.correo, postulacionId,
        mensaje: MENSAJES.postulacionRecibida({ nombre: datos.nombre, cargo: oferta.cargo, folio: postulacionId.slice(0, 8).toUpperCase(), fechaCierre: oferta.fecha_cierre }),
      })
      const { rows: analistas } = await db.query("select correo from perfiles where rol = 'analista' and activo = true order by created_at")
      for (const analista of analistas) {
        await correo.enviar({
          evento: 'Nueva postulación', para: analista.correo, postulacionId,
          mensaje: MENSAJES.nuevaPostulacion({
            nombre: datos.nombre, cargo: oferta.cargo, folio: postulacionId.slice(0, 8).toUpperCase(), url: `${config.urlApp}/postulaciones/${postulacionId}`,
          }),
        })
      }

      res.status(201).json({
        folio: postulacionId,
        oferta: oferta.cargo,
        postulanteId: resultado.postulanteId,
        mensaje: 'Recibimos tu postulación. Te enviamos una confirmación por correo y el equipo de Reclutamiento de AquaChile revisará tus antecedentes.',
      })
    },
  )

  return router
}
