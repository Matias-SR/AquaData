import { createHash } from 'node:crypto'

// Genera un PDF de texto simple (una página) para los CV ficticios de la demostración y las pruebas.
const escapar = (texto) => String(texto).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')

export function crearPdfTexto(lineas) {
  const cuerpo = ['BT', '/F1 11 Tf', '56 780 Td']
  lineas.forEach((linea, i) => {
    if (i > 0) cuerpo.push('0 -16 Td')
    cuerpo.push(`(${escapar(linea)}) Tj`)
  })
  cuerpo.push('ET')
  const contenido = cuerpo.join('\n')

  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(contenido, 'latin1')} >>\nstream\n${contenido}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]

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
  const huella = createHash('md5').update(contenido).digest('hex')
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /ID [<${huella}> <${huella}>] >>\nstartxref\n${inicioXref}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}
