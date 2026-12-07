import { createHash } from 'node:crypto'

// Genera PDFs de texto (sin dependencias) para los CV ficticios, el informe psicolaboral y las notas
// de entrevista que se guardan en la carpeta privada. Ajusta las líneas largas y agrega páginas.
// Una línea que empieza con "# " se escribe en negrita (títulos).

const escapar = (texto) => String(texto)
  .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...')
  .replace(/[^\x20-\xFF]/g, '?')
  .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')

const LINEAS_POR_PAGINA = 46
const ANCHO_LINEA = 92

function ajustar(linea, ancho) {
  const texto = String(linea ?? '')
  if (texto.length <= ancho) return [texto]
  const partes = []
  let actual = ''
  for (const palabra of texto.split(/\s+/)) {
    if ((actual + ' ' + palabra).trim().length > ancho) {
      if (actual) partes.push(actual)
      actual = palabra
      while (actual.length > ancho) { partes.push(actual.slice(0, ancho)); actual = actual.slice(ancho) }
    } else {
      actual = (actual ? `${actual} ` : '') + palabra
    }
  }
  if (actual) partes.push(actual)
  return partes
}

export function crearPdfTexto(lineas) {
  const ajustadas = lineas.flatMap((linea) => {
    const titulo = String(linea ?? '').startsWith('# ')
    return ajustar(titulo ? String(linea).slice(2) : linea, ANCHO_LINEA).map((t) => ({ texto: t, titulo }))
  })
  const paginas = []
  for (let i = 0; i < Math.max(ajustadas.length, 1); i += LINEAS_POR_PAGINA) paginas.push(ajustadas.slice(i, i + LINEAS_POR_PAGINA))

  const contenidos = paginas.map((pagina) => {
    const cuerpo = ['BT', '56 780 Td']
    pagina.forEach((linea, i) => {
      if (i > 0) cuerpo.push('0 -16 Td')
      cuerpo.push(linea.titulo ? '/F2 12 Tf' : '/F1 11 Tf')
      cuerpo.push(`(${escapar(linea.texto)}) Tj`)
    })
    cuerpo.push('ET')
    return cuerpo.join('\n')
  })

  // Objetos: 1 catálogo, 2 páginas, 3 fuente normal, 4 fuente negrita, luego (página, contenido) por cada hoja.
  const idsPaginas = paginas.map((_, i) => 5 + i * 2)
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${idsPaginas.map((n) => `${n} 0 R`).join(' ')}] /Count ${paginas.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ]
  contenidos.forEach((contenido, i) => {
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${idsPaginas[i] + 1} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`)
    objetos.push(`<< /Length ${Buffer.byteLength(contenido, 'latin1')} >>\nstream\n${contenido}\nendstream`)
  })

  let pdf = '%PDF-1.4\n'
  const posiciones = []
  objetos.forEach((objeto, i) => {
    posiciones.push(Buffer.byteLength(pdf, 'latin1'))
    pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`
  })
  const inicioXref = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`
  posiciones.forEach((pos) => { pdf += `${String(pos).padStart(10, '0')} 00000 n \n` })
  // El /ID distinto por documento evita que el lector confunda PDFs parecidos (usa el ID como huella).
  const huella = createHash('md5').update(contenidos.join('')).digest('hex')
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /ID [<${huella}> <${huella}>] >>\nstartxref\n${inicioXref}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}
