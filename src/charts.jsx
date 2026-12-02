import { ESTADOS } from './data.js'

export const COLOR_ESTADO = {
  'A tiempo': 'var(--bueno)',
  Observado: 'var(--regular)',
  'Con retraso': 'var(--malo)',
  'Sin información': 'var(--sinfo)',
}

const recortar = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t)

export function BarrasH({ datos, formato, vacio = 'Sin datos para los filtros elegidos.' }) {
  if (!datos.length) return <p className="vacio">{vacio}</p>
  const filaH = 28
  const margenIzq = 190
  const anchoBarra = 330
  const alto = datos.length * filaH + 8
  const max = Math.max(...datos.map((d) => d.valor), 1e-9)
  return (
    <svg viewBox={`0 0 680 ${alto}`} className="svg-grafico" role="img" aria-label="Gráfico de barras horizontales">
      {datos.map((d, i) => {
        const w = Math.max((d.valor / max) * anchoBarra, 1)
        const y = i * filaH + 4
        return (
          <g key={d.etiqueta}>
            <title>{`${d.etiqueta}: ${formato(d.valor)}`}</title>
            <text x={margenIzq - 8} y={y + 16} textAnchor="end" className="txt-eje">
              {recortar(d.etiqueta, 30)}
            </text>
            <rect x={margenIzq} y={y + 3} width={w} height={filaH - 10} rx="3" fill="var(--acento)" />
            <text x={margenIzq + w + 6} y={y + 16} className="txt-valor">
              {formato(d.valor)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function ApiladasPorCorte({ cortes }) {
  if (!cortes.length) return <p className="vacio">Sin datos para los filtros elegidos.</p>
  const ancho = 680
  const alto = 280
  const m = { izq: 40, der: 10, sup: 26, inf: 34 }
  const areaW = ancho - m.izq - m.der
  const areaH = alto - m.sup - m.inf
  const paso = areaW / cortes.length
  const bw = Math.min(paso * 0.62, 70)
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className="svg-grafico" role="img" aria-label="Evolución del estado de los trámites por trimestre">
      {[0, 25, 50, 75, 100].map((t) => {
        const y = m.sup + areaH - (t / 100) * areaH
        return (
          <g key={t}>
            <line x1={m.izq} x2={ancho - m.der} y1={y} y2={y} className="linea-guia" />
            <text x={m.izq - 6} y={y + 4} textAnchor="end" className="txt-eje">{t}%</text>
          </g>
        )
      })}
      {cortes.map((c, i) => {
        const x = m.izq + i * paso + (paso - bw) / 2
        let acumulado = 0
        const total = ESTADOS.reduce((a, e) => a + (c.km[e] || 0), 0) || 1
        return (
          <g key={c.etiqueta}>
            {ESTADOS.map((e) => {
              const frac = (c.km[e] || 0) / total
              const h = frac * areaH
              const y = m.sup + areaH - acumulado - h
              acumulado += h
              return (
                <rect key={e} x={x} y={y} width={bw} height={Math.max(h, 0)} fill={COLOR_ESTADO[e]}>
                  <title>{`${c.etiqueta} · ${e}: ${(frac * 100).toFixed(1)}% (${Math.round(c.km[e] || 0).toLocaleString('es-PE')})`}</title>
                </rect>
              )
            })}
            <text x={x + bw / 2} y={m.sup - 8} textAnchor="middle" className="txt-malo">
              {(((c.km['Con retraso'] || 0) / total) * 100).toFixed(1)}%
            </text>
            <text x={x + bw / 2} y={alto - 12} textAnchor="middle" className="txt-eje">{c.etiqueta}</text>
          </g>
        )
      })}
    </svg>
  )
}

export function Dona({ datos }) {
  const total = datos.reduce((a, d) => a + d.valor, 0)
  if (!total) return <p className="vacio">Sin datos para los filtros elegidos.</p>
  const r = 62
  const circ = 2 * Math.PI * r
  let acum = 0
  return (
    <div className="dona-wrap">
      <svg viewBox="0 0 180 180" className="svg-dona" role="img" aria-label="Distribución del estado por kilómetros">
        <g transform="rotate(-90 90 90)">
          {datos.map((d) => {
            const largo = (d.valor / total) * circ
            const el = (
              <circle
                key={d.etiqueta}
                cx="90"
                cy="90"
                r={r}
                fill="none"
                stroke={COLOR_ESTADO[d.etiqueta]}
                strokeWidth="26"
                strokeDasharray={`${largo} ${circ - largo}`}
                strokeDashoffset={-acum}
              >
                <title>{`${d.etiqueta}: ${((d.valor / total) * 100).toFixed(1)}%`}</title>
              </circle>
            )
            acum += largo
            return el
          })}
        </g>
        <text x="90" y="86" textAnchor="middle" className="dona-num">{Math.round(total).toLocaleString('es-PE')}</text>
        <text x="90" y="104" textAnchor="middle" className="txt-eje">trámites</text>
      </svg>
      <ul className="leyenda">
        {datos.map((d) => (
          <li key={d.etiqueta}>
            <span className="punto" style={{ background: COLOR_ESTADO[d.etiqueta] }} />
            {d.etiqueta}
            <b>{((d.valor / total) * 100).toFixed(1)}%</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BarrasPesos({ datos }) {
  if (!datos.length) return null
  const filaH = 26
  const centro = 440
  const escala = 110
  const max = Math.max(...datos.map((d) => Math.abs(d.peso)), 1e-9)
  const alto = datos.length * filaH + 24
  return (
    <svg viewBox={`0 0 680 ${alto}`} className="svg-grafico" role="img" aria-label="Factores que más influyen en el riesgo">
      <line x1={centro} x2={centro} y1="4" y2={alto - 18} className="linea-guia" />
      {datos.map((d, i) => {
        const y = i * filaH + 6
        const w = (Math.abs(d.peso) / max) * escala
        const positivo = d.peso >= 0
        return (
          <g key={d.nombre}>
            <title>{`${d.nombre}: ${d.peso.toFixed(2)}`}</title>
            <text x="8" y={y + 15} className="txt-eje">{recortar(d.nombre, 40)}</text>
            <rect
              x={positivo ? centro : centro - w}
              y={y + 3}
              width={w}
              height={filaH - 10}
              rx="3"
              fill={positivo ? 'var(--malo)' : 'var(--bueno)'}
            />
          </g>
        )
      })}
      <text x={centro - 6} y={alto - 4} textAnchor="end" className="txt-eje">← reduce el riesgo</text>
      <text x={centro + 6} y={alto - 4} className="txt-eje">aumenta el riesgo →</text>
    </svg>
  )
}

export function DiagramaFlujo() {
  const pasos = [
    ['1. Fuentes', 'Registro de trámites', '7 trimestres 2025-2026'],
    ['2. Limpieza', 'Valida estado, plazos', 'y documentos'],
    ['3. Modelo ML', 'Regresión logística', 'riesgo de retraso'],
    ['4. Priorización', 'Alta / Media / Baja', 'según riesgo'],
    ['5. Alertas', 'SMS, correo o portal', 'a ciudadanos y personal'],
  ]
  const w = 150
  const gap = 28
  const x0 = 10
  return (
    <svg viewBox="0 0 880 250" className="svg-grafico diagrama" role="img" aria-label="Esquema de la solución">
      <defs>
        <marker id="flecha" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="var(--texto-suave)" />
        </marker>
      </defs>
      {pasos.map((p, i) => {
        const x = x0 + i * (w + gap)
        return (
          <g key={p[0]}>
            <rect x={x} y="40" width={w} height="86" rx="10" className="caja-diagrama" />
            <text x={x + w / 2} y="68" textAnchor="middle" className="caja-titulo">{p[0]}</text>
            <text x={x + w / 2} y="92" textAnchor="middle" className="txt-eje">{p[1]}</text>
            <text x={x + w / 2} y="108" textAnchor="middle" className="txt-eje">{p[2]}</text>
            {i < pasos.length - 1 && (
              <line x1={x + w + 3} x2={x + w + gap - 3} y1="83" y2="83" stroke="var(--texto-suave)" strokeWidth="1.6" markerEnd="url(#flecha)" />
            )}
          </g>
        )
      })}
      <rect x="590" y="160" width="280" height="60" rx="10" className="caja-diagrama" />
      <text x="730" y="186" textAnchor="middle" className="caja-titulo">6. Feedback</text>
      <text x="730" y="206" textAnchor="middle" className="txt-eje">Útil / no útil y reentrenamiento</text>
      <path d="M 745 128 L 745 160" stroke="var(--texto-suave)" strokeWidth="1.6" fill="none" markerEnd="url(#flecha)" />
      <path d="M 590 190 L 250 190 L 250 130" stroke="var(--texto-suave)" strokeWidth="1.6" fill="none" strokeDasharray="5 4" markerEnd="url(#flecha)" />
      <text x="420" y="182" textAnchor="middle" className="txt-eje">nuevo trimestre → reentrenar</text>
    </svg>
  )
}

const SERIES = ['#4f8cf0', '#e8833a', '#34b27b', '#a066d9', '#d8509b', '#8e98a6']
export const colorSerie = (i) => SERIES[i % SERIES.length]

export function LineasMulti({ etiquetas, series, formato }) {
  const valores = series.flatMap((s) => s.valores).filter((v) => v != null && !Number.isNaN(v))
  if (!valores.length) return <p className="vacio">Sin datos para los filtros elegidos.</p>
  const ancho = 680
  const alto = 280
  const m = { izq: 46, der: 14, sup: 14, inf: 34 }
  const areaW = ancho - m.izq - m.der
  const areaH = alto - m.sup - m.inf
  const max = Math.max(...valores) * 1.15 || 1
  const x = (i) => m.izq + (etiquetas.length === 1 ? areaW / 2 : (i / (etiquetas.length - 1)) * areaW)
  const y = (v) => m.sup + areaH - (v / max) * areaH
  return (
    <>
      <svg viewBox={`0 0 ${ancho} ${alto}`} className="svg-grafico" role="img" aria-label="Gráfico de líneas por corte">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={m.izq} x2={ancho - m.der} y1={y(max * t)} y2={y(max * t)} className="linea-guia" />
            <text x={m.izq - 6} y={y(max * t) + 4} textAnchor="end" className="txt-eje">{formato(max * t)}</text>
          </g>
        ))}
        {etiquetas.map((e, i) => (
          <text key={e} x={x(i)} y={alto - 12} textAnchor="middle" className="txt-eje">{e}</text>
        ))}
        {series.map((s, si) => {
          const pts = s.valores.map((v, i) => (v == null ? null : [x(i), y(v), v]))
          const trazo = pts.filter(Boolean).map((p) => p.slice(0, 2).join(',')).join(' ')
          return (
            <g key={s.nombre}>
              <polyline points={trazo} fill="none" stroke={colorSerie(si)} strokeWidth="2" />
              {pts.filter(Boolean).map((p, i) => (
                <circle key={i} cx={p[0]} cy={p[1]} r="3.5" fill={colorSerie(si)}>
                  <title>{`${s.nombre}: ${formato(p[2])}`}</title>
                </circle>
              ))}
            </g>
          )
        })}
      </svg>
      <ul className="leyenda en-linea">
        {series.map((s, i) => (
          <li key={s.nombre}><span className="punto" style={{ background: colorSerie(i) }} />{s.nombre}</li>
        ))}
      </ul>
    </>
  )
}

export function ApiladasH({ filas, claves, colores, claveEtiqueta }) {
  if (!filas.length) return <p className="vacio">Sin datos para los filtros elegidos.</p>
  const filaH = 28
  const margenIzq = 190
  const anchoBarra = 380
  const alto = filas.length * filaH + 8
  return (
    <>
      <svg viewBox={`0 0 680 ${alto}`} className="svg-grafico" role="img" aria-label="Barras apiladas al 100%">
        {filas.map((f, i) => {
          const total = claves.reduce((a, k) => a + (f.partes[k] || 0), 0) || 1
          let acum = 0
          const yy = i * filaH + 4
          return (
            <g key={f.etiqueta}>
              <text x={margenIzq - 8} y={yy + 16} textAnchor="end" className="txt-eje">{recortar(f.etiqueta, 30)}</text>
              {claves.map((k) => {
                const frac = (f.partes[k] || 0) / total
                const w = frac * anchoBarra
                const xx = margenIzq + acum
                acum += w
                return (
                  <rect key={k} x={xx} y={yy + 3} width={Math.max(w, 0)} height={filaH - 10} fill={colores[k]}>
                    <title>{`${f.etiqueta} · ${k}: ${(frac * 100).toFixed(1)}%`}</title>
                  </rect>
                )
              })}
              <text x={margenIzq + anchoBarra + 8} y={yy + 16} className="txt-valor">
                {(((f.partes[claveEtiqueta] || 0) / total) * 100).toFixed(1)}% {claveEtiqueta.toLowerCase()}
              </text>
            </g>
          )
        })}
      </svg>
      <ul className="leyenda en-linea">
        {claves.map((k) => (
          <li key={k}><span className="punto" style={{ background: colores[k] }} />{k}</li>
        ))}
      </ul>
    </>
  )
}

export function Histograma({ bins }) {
  const total = bins.reduce((a, b) => a + b.n, 0)
  if (!total) return <p className="vacio">Sin datos para los filtros elegidos.</p>
  const ancho = 680
  const alto = 250
  const m = { izq: 10, der: 10, sup: 22, inf: 34 }
  const areaW = ancho - m.izq - m.der
  const areaH = alto - m.sup - m.inf
  const max = Math.max(...bins.map((b) => b.n), 1)
  const paso = areaW / bins.length
  const color = { Baja: 'var(--bueno)', Media: 'var(--regular)', Alta: 'var(--malo)' }
  return (
    <>
      <svg viewBox={`0 0 ${ancho} ${alto}`} className="svg-grafico" role="img" aria-label="Distribución del riesgo estimado">
        {bins.map((b, i) => {
          const h = (b.n / max) * areaH
          const xx = m.izq + i * paso + 4
          return (
            <g key={b.etiqueta}>
              <rect x={xx} y={m.sup + areaH - h} width={paso - 8} height={h} rx="3" fill={color[b.nivel]}>
                <title>{`Riesgo ${b.etiqueta}: ${b.n.toLocaleString('es-PE')} trámites`}</title>
              </rect>
              <text x={xx + (paso - 8) / 2} y={m.sup + areaH - h - 5} textAnchor="middle" className="txt-valor">
                {b.n.toLocaleString('es-PE')}
              </text>
              <text x={xx + (paso - 8) / 2} y={alto - 12} textAnchor="middle" className="txt-eje">{b.etiqueta}</text>
            </g>
          )
        })}
      </svg>
      <ul className="leyenda en-linea">
        {['Baja', 'Media', 'Alta'].map((n) => (
          <li key={n}><span className="punto" style={{ background: color[n] }} />Prioridad {n.toLowerCase()}</li>
        ))}
      </ul>
    </>
  )
}

export function BarrasV({ datos, formato, color = 'var(--acento)' }) {
  if (!datos.length) return <p className="vacio">Sin datos para los filtros elegidos.</p>
  const ancho = 680
  const alto = 250
  const m = { izq: 46, der: 10, sup: 22, inf: 34 }
  const areaW = ancho - m.izq - m.der
  const areaH = alto - m.sup - m.inf
  const max = Math.max(...datos.map((d) => d.valor), 1e-9) * 1.1
  const paso = areaW / datos.length
  const bw = Math.min(paso * 0.6, 70)
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className="svg-grafico" role="img" aria-label="Gráfico de barras verticales">
      {[0, 0.5, 1].map((t) => {
        const yy = m.sup + areaH - t * areaH
        return (
          <g key={t}>
            <line x1={m.izq} x2={ancho - m.der} y1={yy} y2={yy} className="linea-guia" />
            <text x={m.izq - 6} y={yy + 4} textAnchor="end" className="txt-eje">{formato(max * t)}</text>
          </g>
        )
      })}
      {datos.map((d, i) => {
        const h = (d.valor / max) * areaH
        const xx = m.izq + i * paso + (paso - bw) / 2
        return (
          <g key={d.etiqueta}>
            <rect x={xx} y={m.sup + areaH - h} width={bw} height={h} rx="3" fill={color}>
              <title>{`${d.etiqueta}: ${formato(d.valor)}`}</title>
            </rect>
            <text x={xx + bw / 2} y={m.sup + areaH - h - 5} textAnchor="middle" className="txt-valor">{formato(d.valor)}</text>
            <text x={xx + bw / 2} y={alto - 12} textAnchor="middle" className="txt-eje">{d.etiqueta}</text>
          </g>
        )
      })}
    </svg>
  )
}

export function CurvaROC({ puntos, auc }) {
  const ancho = 420
  const alto = 340
  const m = { izq: 48, der: 14, sup: 12, inf: 44 }
  const aw = ancho - m.izq - m.der
  const ah = alto - m.sup - m.inf
  const x = (v) => m.izq + v * aw
  const y = (v) => m.sup + ah - v * ah
  const linea = puntos.map((p) => `${x(p.fpr)},${y(p.tpr)}`).join(' ')
  const area = `${x(0)},${y(0)} ${linea} ${x(1)},${y(0)}`
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className="svg-grafico svg-roc" role="img" aria-label="Curva ROC del modelo">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={x(0)} x2={x(1)} y1={y(t)} y2={y(t)} className="linea-guia" />
          <line x1={x(t)} x2={x(t)} y1={y(0)} y2={y(1)} className="linea-guia" />
          <text x={x(0) - 6} y={y(t) + 4} textAnchor="end" className="txt-eje">{t}</text>
          <text x={x(t)} y={y(0) + 16} textAnchor="middle" className="txt-eje">{t}</text>
        </g>
      ))}
      <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="var(--texto-suave)" strokeDasharray="5 4" />
      <polygon points={area} fill="var(--acento)" opacity="0.14" />
      <polyline points={linea} fill="none" stroke="var(--acento)" strokeWidth="2.4" />
      <text x={x(0.98)} y={y(0.1)} textAnchor="end" className="txt-valor">AUC = {auc.toFixed(3)}</text>
      <text x={x(0.5)} y={alto - 6} textAnchor="middle" className="txt-eje">Tasa de falsos positivos</text>
      <text x="12" y={y(0.5)} textAnchor="middle" className="txt-eje" transform={`rotate(-90 12 ${y(0.5)})`}>Recall</text>
    </svg>
  )
}
