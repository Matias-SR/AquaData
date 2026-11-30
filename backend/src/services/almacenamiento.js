import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

// Almacenamiento privado de CV. Cada postulación tiene su propia carpeta
// "<Nombre_Apellido>_<uuid>" y nunca se entrega una URL pública: el archivo solo
// se descarga a través del backend, después de revisar el JWT y el rol.

export function crearAlmacenamientoLocal(carpetaBase) {
  const base = path.resolve(carpetaBase)
  const rutaSegura = (ruta) => {
    const completa = path.resolve(base, ruta)
    if (!completa.startsWith(base + path.sep)) throw new Error('Ruta de archivo no permitida.')
    return completa
  }
  return {
    tipo: 'local',
    async guardar({ carpeta, nombreArchivo, contenido }) {
      const ruta = `${carpeta}/${nombreArchivo}`
      const destino = rutaSegura(ruta)
      await mkdir(path.dirname(destino), { recursive: true })
      await writeFile(destino, contenido)
      return ruta
    },
    async leer(ruta) {
      return readFile(rutaSegura(ruta))
    },
  }
}

export function crearAlmacenamientoSupabase({ url, claveServicio, bucket = 'cvs' }) {
  if (!url || !claveServicio) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY para guardar los CV.')
  const cliente = createClient(url, claveServicio, { auth: { persistSession: false, autoRefreshToken: false } })
  return {
    tipo: 'supabase',
    async guardar({ carpeta, nombreArchivo, contenido, tipoMime }) {
      const ruta = `${carpeta}/${nombreArchivo}`
      const { error } = await cliente.storage.from(bucket).upload(ruta, contenido, { contentType: tipoMime, upsert: false })
      if (error) throw new Error(`No fue posible guardar el CV: ${error.message}`)
      return ruta
    },
    async leer(ruta) {
      const { data, error } = await cliente.storage.from(bucket).download(ruta)
      if (error) throw new Error(`No fue posible leer el CV: ${error.message}`)
      return Buffer.from(await data.arrayBuffer())
    },
  }
}

// Para pruebas: guarda en memoria.
export function crearAlmacenamientoMemoria() {
  const archivos = new Map()
  return {
    tipo: 'memoria',
    archivos,
    async guardar({ carpeta, nombreArchivo, contenido }) {
      const ruta = `${carpeta}/${nombreArchivo}`
      archivos.set(ruta, Buffer.from(contenido))
      return ruta
    },
    async leer(ruta) {
      if (!archivos.has(ruta)) throw new Error('Archivo no encontrado.')
      return archivos.get(ruta)
    },
  }
}

// Solo se aceptan PDF reales: se revisa la extensión, el tipo declarado y la firma "%PDF-" del contenido.
export const CV_TAMANO_MAXIMO = 5 * 1024 * 1024

export function validarArchivoCv(archivo) {
  if (!archivo) return 'Adjunta tu CV en formato PDF.'
  const extensionValida = /\.pdf$/i.test(archivo.originalname ?? '')
  const tipoValido = archivo.mimetype === 'application/pdf'
  const firmaValida = archivo.buffer?.subarray(0, 5).toString('latin1') === '%PDF-'
  if (!extensionValida || !tipoValido || !firmaValida) return 'El CV debe ser un archivo PDF válido.'
  if (archivo.size > CV_TAMANO_MAXIMO) return 'El CV supera el tamaño máximo de 5 MB.'
  return null
}
