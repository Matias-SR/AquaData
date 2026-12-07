const COLORES = ['var(--salmon)', 'var(--mar)', 'var(--kelp)']

// Barras horizontales apiladas (ej. pendientes / en proceso / finalizadas por evaluador).
// filas: [{ etiqueta, partes: [n1, n2, n3] }], leyenda: ['Pendientes', 'En proceso', 'Finalizadas']
export default function BarrasApiladas({ filas, leyenda, vacio = 'Aún no hay datos.' }) {
  if (filas.length === 0) return <p className="text-secondary mb-0">{vacio}</p>
  const maximo = Math.max(1, ...filas.map((f) => f.partes.reduce((a, b) => a + b, 0)))
  return (
    <div>
      <div className="d-flex flex-wrap gap-3 small mb-2" aria-hidden="true">
        {leyenda.map((l, i) => <span key={l}><span className="leyenda-color" style={{ background: COLORES[i] }} /> {l}</span>)}
      </div>
      {filas.map((f) => {
        const total = f.partes.reduce((a, b) => a + b, 0)
        return (
          <div key={f.etiqueta} className="barra-fila" role="img" aria-label={`${f.etiqueta}: ${f.partes.map((p, i) => `${p} ${leyenda[i].toLowerCase()}`).join(', ')}`}>
            <span className="barra-etiqueta">{f.etiqueta}</span>
            <div className="barra-pista d-flex">
              {f.partes.map((p, i) => p > 0 && <div key={leyenda[i]} style={{ width: `${(p / maximo) * 100}%`, background: COLORES[i] }} />)}
            </div>
            <span className="barra-valor">{total}</span>
          </div>
        )
      })}
    </div>
  )
}
