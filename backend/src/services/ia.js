import { extractText, getDocumentProxy } from 'unpdf'
import { errores } from '../middlewares/errores.js'

// Apoyo de IA para el analista con Google Gemini.
// - La IA NO decide: entrega un resumen, preguntas sugeridas y un puntaje orientativo.
// - Los criterios y sus pesos son fijos y se muestran en pantalla, para que el resultado sea explicable.
// - Antes de enviar el CV se quitan RUT, correos y teléfonos (minimización de datos).

export const CRITERIOS = [
  { nombre: 'Experiencia relacionada con el cargo', peso: 40 },
  { nombre: 'Requisitos técnicos y formación', peso: 35 },
  { nombre: 'Competencias transversales para la familia de cargo', peso: 25 },
]

export const ADVERTENCIA_BASE =
  'Resultado orientativo generado por IA. Puede omitir información o equivocarse; no reemplaza la evaluación ' +
  'psicolaboral ni decide la contratación o el descarte. Requiere revisión humana del analista.'

const MAX_CARACTERES_CV = 12000

export function anonimizar(texto) {
  return String(texto ?? '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)*\.[A-Za-z]{2,}/g, '[correo]')
    .replace(/\b\d{1,2}\.?\d{3}\.?\d{3}-?[\dkK]\b/g, '[rut]')
    .replace(/(\+?56\s?)?9\s?\d{4}\s?\d{4}/g, '[telefono]')
}

export async function extraerTextoPdf(buffer) {
  const pdf = await getDocumentProxy(new Uint8Array(buffer))
  const { text } = await extractText(pdf, { mergePages: true })
  return text.replace(/[ \t]+\n/g, '\n').trim()
}

export function construirPrompt({ oferta, textoCv }) {
  const criterios = CRITERIOS.map((c) => `- ${c.nombre} (peso ${c.peso}%)`).join('\n')
  return [
    'Eres un asistente de reclutamiento de AquaChile. Analiza el CV frente a la oferta y responde en español.',
    'Reglas: no recomiendes contratar ni descartar; no infieras edad, género, salud, origen u otros datos sensibles;',
    'basa cada afirmación en el texto del CV y, si falta información, dilo explícitamente.',
    '',
    `OFERTA: ${oferta.cargo} · Familia ${oferta.familia_cargo} · ${oferta.modalidad} · ${oferta.ubicacion}`,
    `Funciones: ${oferta.funciones}`,
    `Requisitos: ${oferta.requisitos}`,
    '',
    'Evalúa cada criterio con un cumplimiento de 0 a 100 y la evidencia encontrada en el CV:',
    criterios,
    '',
    'CV (datos de contacto anonimizados):',
    anonimizar(textoCv).slice(0, MAX_CARACTERES_CV),
  ].join('\n')
}

const ESQUEMA_RESPUESTA = {
  type: 'OBJECT',
  properties: {
    resumen: { type: 'STRING', description: 'Resumen de antecedentes en 3 a 5 frases.' },
    fortalezas: { type: 'ARRAY', items: { type: 'STRING' } },
    brechas: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Requisitos sin evidencia en el CV.' },
    preguntas: { type: 'ARRAY', items: { type: 'STRING' }, description: '5 preguntas sugeridas para la entrevista.' },
    criterios: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          nombre: { type: 'STRING' },
          cumplimiento: { type: 'INTEGER' },
          evidencia: { type: 'STRING' },
        },
        required: ['nombre', 'cumplimiento', 'evidencia'],
      },
    },
    limitaciones: { type: 'STRING', description: 'Qué no se pudo evaluar con el CV.' },
  },
  required: ['resumen', 'fortalezas', 'brechas', 'preguntas', 'criterios', 'limitaciones'],
}

// El puntaje lo calcula el backend con los pesos fijos: así se puede explicar de dónde sale.
export function calcularPuntaje(criteriosIa) {
  const detalle = CRITERIOS.map((criterio) => {
    const encontrado = (criteriosIa ?? []).find((c) => c.nombre?.toLowerCase() === criterio.nombre.toLowerCase())
    const cumplimiento = Math.max(0, Math.min(100, Math.round(Number(encontrado?.cumplimiento) || 0)))
    return { ...criterio, cumplimiento, evidencia: encontrado?.evidencia || 'Sin evidencia en el CV.' }
  })
  const puntaje = Math.round(detalle.reduce((suma, c) => suma + (c.peso * c.cumplimiento) / 100, 0))
  return { puntaje, criterios: detalle }
}

export function crearServicioIa({ apiKey, modelo = 'gemini-2.5-flash', fetchImpl = fetch, tiempoMaximoMs = 60000 } = {}) {
  return {
    modelo,
    configurado: !!apiKey,
    async analizar({ oferta, textoCv }) {
      if (!apiKey) throw errores.servicio('La IA no está configurada: falta GEMINI_API_KEY en el servidor.')
      if (!textoCv || textoCv.length < 30) {
        throw errores.validacion({ cv: 'No se pudo leer texto del CV (puede ser una imagen escaneada).' }, 'El CV no tiene texto legible.')
      }
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`
      let respuesta
      try {
        respuesta = await fetchImpl(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          // Si Gemini no responde en 60 s se corta la espera y la pantalla muestra un mensaje claro.
          signal: AbortSignal.timeout(tiempoMaximoMs),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: construirPrompt({ oferta, textoCv }) }] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: ESQUEMA_RESPUESTA },
          }),
        })
      } catch (error) {
        if (error?.name === 'TimeoutError') {
          throw errores.servicio('La IA tardó demasiado en responder. Intenta nuevamente en unos segundos.')
        }
        throw errores.servicio('No fue posible conectar con el servicio de IA. Intenta en unos minutos.')
      }
      const cuerpo = await respuesta.json().catch(() => ({}))
      if (!respuesta.ok) {
        throw errores.servicio(`El servicio de IA respondió con error ${respuesta.status}: ${cuerpo?.error?.message ?? 'sin detalle'}.`)
      }
      const texto = cuerpo?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
      let datos
      try {
        datos = JSON.parse(texto)
      } catch {
        throw errores.servicio('La IA devolvió una respuesta con formato inesperado. Intenta nuevamente.')
      }
      const { puntaje, criterios } = calcularPuntaje(datos.criterios)
      const lista = (valor) => (Array.isArray(valor) ? valor.map(String).filter(Boolean).slice(0, 8) : [])
      return {
        modelo,
        resumen: String(datos.resumen ?? '').trim() || 'Sin resumen.',
        fortalezas: lista(datos.fortalezas),
        brechas: lista(datos.brechas),
        preguntas: lista(datos.preguntas),
        criterios,
        puntaje,
        advertencias: [ADVERTENCIA_BASE, datos.limitaciones].filter(Boolean).join(' '),
      }
    },
  }
}
