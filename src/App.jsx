import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { cargarDataset, etiquetaCorte, ESTADOS, NIVELES_CARGA } from './data.js'
import { entrenarModelo, nivelPrioridad } from './ml.js'
import { ApiladasH, ApiladasPorCorte, BarrasH, BarrasPesos, BarrasV, CurvaROC, DiagramaFlujo, Dona, Histograma, LineasMulti, COLOR_ESTADO } from './charts.jsx'

const TODOS = 'Todos'
const POR_PAGINA = 15
const CRITICO = 'Con retraso'

const DIMENSIONES = [
  { clave: 'tramite', nombre: 'Tipo de trámite' },
  { clave: 'area', nombre: 'Área responsable' },
  { clave: 'canal', nombre: 'Canal de ingreso' },
  { clave: 'distrito', nombre: 'Distrito' },
  { clave: 'docs', nombre: 'Documentos presentados' },
  { clave: 'cargaNivel', nombre: 'Carga del área' },
  { clave: 'solicitante', nombre: 'Tipo de solicitante' },
]

const METRICAS = [
  { clave: 'n', nombre: 'Número de trámites', formato: (v) => Math.round(v).toLocaleString('es-PE') },
  { clave: 'dias', nombre: 'Tiempo promedio de atención', formato: (v) => `${v.toFixed(1)} días` },
  { clave: 'pctRetraso', nombre: '% con retraso', formato: (v) => `${v.toFixed(1)}%` },
  { clave: 'riesgo', nombre: 'Riesgo ML promedio', formato: (v) => `${(v * 100).toFixed(0)}%` },
]

const COLUMNAS = [
  { k: 'id', t: 'Código' },
  { k: 'fecha', t: 'Ingreso' },
  { k: 'tramite', t: 'Trámite' },
  { k: 'area', t: 'Área' },
  { k: 'canal', t: 'Canal' },
  { k: 'docs', t: 'Documentos' },
  { k: 'carga', t: 'Carga área' },
  { k: 'plazo', t: 'Plazo (d)' },
  { k: 'dias', t: 'Atención (d)' },
  { k: 'estado', t: 'Estado' },
  { k: 'prob', t: 'Riesgo ML' },
  { k: 'prioridad', t: 'Prioridad' },
]

const pct = (x) => `${(x * 100).toFixed(1)}%`
const num = (x) => Math.round(x).toLocaleString('es-PE')
const clsEstado = (e) => (e === 'A tiempo' ? 'bueno' : e === 'Observado' ? 'regular' : e === CRITICO ? 'malo' : 'sinfo')
const csvEscapar = (v) => {
  const s = String(v ?? '')
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function resumir(lista, probs) {
  const r = { n: lista.length, conocidos: 0, retraso: 0, obs: 0, sumDias: 0, nDias: 0, sumRiesgo: 0 }
  lista.forEach((f) => {
    if (f.estado !== 'Sin información') r.conocidos++
    if (f.estado === CRITICO) r.retraso++
    if (f.estado === 'Observado') r.obs++
    if (f.dias != null) { r.sumDias += f.dias; r.nDias++ }
    if (probs) r.sumRiesgo += probs[f.idx]
  })
  return {
    ...r,
    dias: r.nDias ? r.sumDias / r.nDias : 0,
    pctRetraso: r.conocidos ? (r.retraso / r.conocidos) * 100 : 0,
    riesgo: r.n ? r.sumRiesgo / r.n : 0,
  }
}

function App() {
  const [filas, setFilas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [modelo, setModelo] = useState(null)

  const [pestana, setPestana] = useState('datos')
  const [vista, setVista] = useState('ambos')
  const [filtros, setFiltros] = useState({ corte: null, area: TODOS, tramite: TODOS, estado: TODOS, busqueda: '' })
  const [dimension, setDimension] = useState('tramite')
  const [metrica, setMetrica] = useState('pctRetraso')
  const [orden, setOrden] = useState({ k: 'prob', asc: false })
  const [pagina, setPagina] = useState(0)

  const [soloPreventivo, setSoloPreventivo] = useState(true)
  const [canal, setCanal] = useState('SMS')
  const [alertaSel, setAlertaSel] = useState(null)
  const [enviados, setEnviados] = useState([])
  const [feedback, setFeedback] = useState({})

  // 1) Carga del dataset
  useEffect(() => {
    let activo = true
    cargarDataset(`${import.meta.env.BASE_URL}tramites_yau.csv`)
      .then((datos) => {
        if (!activo) return
        datos.forEach((f, i) => (f.idx = i))
        setFilas(datos)
        setCargando(false)
      })
      .catch((e) => {
        if (!activo) return
        setError(e.message)
        setCargando(false)
      })
    return () => { activo = false }
  }, [])

  const cortes = useMemo(() => [...new Set(filas.map((f) => f.corte))].sort((a, b) => a - b), [filas])
  const ultimoCorte = cortes[cortes.length - 1]
  const corteActual = filtros.corte ?? ultimoCorte

  // 2) Entrenamiento (validación temporal: prueba = último trimestre)
  useEffect(() => {
    if (!filas.length) return
    const id = setTimeout(() => {
      const m = entrenarModelo(filas, ultimoCorte)
      const probs = new Float32Array(filas.length)
      filas.forEach((f) => (probs[f.idx] = m.predecir(f)))
      setModelo({ ...m, probs })
    }, 60)
    return () => clearTimeout(id)
  }, [filas, ultimoCorte])

  const opciones = useMemo(() => {
    const uniq = (c) => [...new Set(filas.map((f) => f[c]))].sort((a, b) => a.localeCompare(b, 'es'))
    return { area: uniq('area'), tramite: uniq('tramite') }
  }, [filas])

  const setFiltro = (campo, valor) => {
    setFiltros((f) => ({ ...f, [campo]: valor }))
    setPagina(0)
  }
  const probs = modelo?.probs
  const prob = (f) => (modelo ? modelo.probs[f.idx] : null)

  const baseAreaTr = useMemo(
    () => filas.filter((f) => (filtros.area === TODOS || f.area === filtros.area) && (filtros.tramite === TODOS || f.tramite === filtros.tramite)),
    [filas, filtros.area, filtros.tramite],
  )
  const baseCorte = useMemo(() => baseAreaTr.filter((f) => f.corte === corteActual), [baseAreaTr, corteActual])
  const filtradas = useMemo(() => {
    const q = filtros.busqueda.trim().toLowerCase()
    return baseCorte.filter(
      (f) =>
        (filtros.estado === TODOS || f.estado === filtros.estado) &&
        (!q || f.id.toLowerCase().includes(q) || f.tramite.toLowerCase().includes(q) || f.area.toLowerCase().includes(q)),
    )
  }, [baseCorte, filtros.estado, filtros.busqueda])

  // KPIs
  const kpis = useMemo(() => {
    const r = resumir(filtradas, probs)
    const sat = filtradas.filter((f) => f.satisfaccion != null)
    const altas = modelo ? filtradas.filter((f) => nivelPrioridad(modelo.probs[f.idx]) === 'Alta').length : null
    return { ...r, altas, satisfaccion: sat.length ? sat.reduce((a, f) => a + f.satisfaccion, 0) / sat.length : null }
  }, [filtradas, modelo, probs])

  // Gráfico agrupado
  const datosGrafico = useMemo(() => {
    const grupos = new Map()
    filtradas.forEach((f) => grupos.set(f[dimension], [...(grupos.get(f[dimension]) || []), f]))
    let lista = [...grupos.entries()].map(([etiqueta, l]) => ({ etiqueta, n: l.length, valor: resumir(l, probs)[metrica] }))
    if (metrica === 'pctRetraso') lista = lista.filter((d) => d.n >= 30)
    if (metrica === 'riesgo' && !modelo) lista = []
    return lista.sort((a, b) => b.valor - a.valor).slice(0, 12)
  }, [filtradas, dimension, metrica, modelo, probs])

  const datosDona = useMemo(
    () => ESTADOS.map((e) => ({ etiqueta: e, valor: filtradas.filter((f) => f.estado === e).length })).filter((d) => d.valor > 0),
    [filtradas],
  )

  const evolucion = useMemo(
    () => cortes.map((c) => {
      const km = {}
      baseAreaTr.forEach((f) => { if (f.corte === c) km[f.estado] = (km[f.estado] || 0) + 1 })
      return { etiqueta: etiquetaCorte(c), km }
    }),
    [cortes, baseAreaTr],
  )

  const lineasArea = useMemo(() => {
    const areas = [...new Set(baseAreaTr.map((f) => f.area))].sort()
    return {
      etiquetas: cortes.map(etiquetaCorte),
      series: areas.map((a) => ({
        nombre: a,
        valores: cortes.map((c) => {
          const r = resumir(baseAreaTr.filter((f) => f.corte === c && f.area === a))
          return r.conocidos >= 30 ? r.pctRetraso : null
        }),
      })),
    }
  }, [baseAreaTr, cortes])

  const estadoPorDim = useMemo(() => {
    const g = new Map()
    baseCorte.forEach((f) => g.set(f[dimension], [...(g.get(f[dimension]) || []), f]))
    return [...g.entries()]
      .filter(([, l]) => l.length >= 30)
      .map(([etiqueta, l]) => {
        const partes = {}
        l.forEach((f) => (partes[f.estado] = (partes[f.estado] || 0) + 1))
        return { etiqueta, partes, n: l.length }
      })
      .sort((a, b) => (b.partes[CRITICO] || 0) / b.n - (a.partes[CRITICO] || 0) / a.n)
      .slice(0, 12)
  }, [baseCorte, dimension])

  const heat = useMemo(() => {
    const trs = [...new Set(baseCorte.map((f) => f.tramite))].sort((a, b) => a.localeCompare(b, 'es'))
    const celdas = new Map()
    baseCorte.forEach((f) => {
      const k = `${f.tramite}|${f.cargaNivel}`
      celdas.set(k, [...(celdas.get(k) || []), f])
    })
    return { trs, celdas }
  }, [baseCorte])

  const histograma = useMemo(() => {
    if (!modelo) return []
    const bins = Array.from({ length: 10 }, (_, i) => ({ etiqueta: `${i * 10}–${(i + 1) * 10}%`, n: 0, nivel: nivelPrioridad(i / 10 + 0.05) }))
    filtradas.forEach((f) => { bins[Math.min(Math.floor(modelo.probs[f.idx] * 10), 9)].n++ })
    return bins
  }, [filtradas, modelo])

  const calidad = useMemo(
    () => cortes.map((c) => {
      const d = baseAreaTr.filter((f) => f.corte === c)
      const sin = d.filter((f) => f.estado === 'Sin información').length
      return { etiqueta: etiquetaCorte(c), valor: d.length ? (sin / d.length) * 100 : 0 }
    }),
    [baseAreaTr, cortes],
  )

  const porCanal = useMemo(() => {
    const g = new Map()
    baseCorte.forEach((f) => g.set(f.canal, [...(g.get(f.canal) || []), f]))
    return [...g.entries()].map(([etiqueta, l]) => ({ etiqueta, valor: resumir(l).pctRetraso }))
  }, [baseCorte])

  const prioArea = useMemo(() => {
    if (!modelo) return []
    const g = new Map()
    filas.forEach((f) => {
      if (f.corte !== ultimoCorte) return
      const r = g.get(f.area) || { Alta: 0, Media: 0, Baja: 0 }
      r[nivelPrioridad(modelo.probs[f.idx])]++
      g.set(f.area, r)
    })
    return [...g.entries()]
      .map(([etiqueta, partes]) => ({ etiqueta, partes, total: partes.Alta + partes.Media + partes.Baja }))
      .sort((a, b) => b.partes.Alta / b.total - a.partes.Alta / a.total)
  }, [filas, modelo, ultimoCorte])

  // Tabla
  const ordenadas = useMemo(() => {
    const valor = (f) => (orden.k === 'prob' || orden.k === 'prioridad' ? (modelo ? modelo.probs[f.idx] : 0) : f[orden.k] ?? -1)
    const copia = [...filtradas]
    copia.sort((a, b) => {
      const va = valor(a), vb = valor(b)
      const r = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es')
      return orden.asc ? r : -r
    })
    return copia
  }, [filtradas, orden, modelo])
  const totalPaginas = Math.max(1, Math.ceil(ordenadas.length / POR_PAGINA))
  const paginaSegura = Math.min(pagina, totalPaginas - 1)
  const visibles = ordenadas.slice(paginaSegura * POR_PAGINA, (paginaSegura + 1) * POR_PAGINA)
  const cambiarOrden = (k) => {
    setOrden((o) => (o.k === k ? { k, asc: !o.asc } : { k, asc: k !== 'prob' && k !== 'prioridad' }))
    setPagina(0)
  }

  const descargarCSV = () => {
    const cab = ['codigo', 'fecha_ingreso', 'tramite', 'area', 'canal', 'documentos', 'carga_area', 'plazo_dias', 'dias_atencion', 'estado', 'riesgo_ml', 'prioridad']
    const lineas = ordenadas.map((f) => {
      const p = prob(f)
      return [f.id, f.fecha, f.tramite, f.area, f.canal, f.docs, f.carga, f.plazo, f.dias ?? '', f.estado, p == null ? '' : p.toFixed(3), p == null ? '' : nivelPrioridad(p)].map(csvEscapar).join(';')
    })
    const blob = new Blob(['\ufeff' + [cab.join(';'), ...lineas].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'tramites_filtrados.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  // Alertas: trámites del último trimestre con más riesgo (preventivo = aún no retrasados)
  const alertas = useMemo(() => {
    if (!modelo) return []
    return filas
      .filter((f) => f.corte === ultimoCorte && f.estado !== 'Sin información' && (!soloPreventivo || f.estado !== CRITICO))
      .map((f) => ({ f, p: modelo.probs[f.idx] }))
      .sort((a, b) => b.p - a.p)
      .slice(0, 10)
  }, [filas, modelo, ultimoCorte, soloPreventivo])

  const tramitesEmpeoran = useMemo(() => {
    if (cortes.length < 2) return []
    const previo = cortes[cortes.length - 2]
    const g = new Map()
    filas.forEach((f) => {
      if (f.corte !== previo && f.corte !== ultimoCorte) return
      const r = g.get(f.tramite) || { tramite: f.tramite, a: [], b: [] }
      ;(f.corte === previo ? r.a : r.b).push(f)
      g.set(f.tramite, r)
    })
    return [...g.values()]
      .map((r) => ({ tramite: r.tramite, antes: resumir(r.a).pctRetraso, ahora: resumir(r.b).pctRetraso }))
      .map((r) => ({ ...r, delta: r.ahora - r.antes }))
      .filter((r) => r.delta > 2)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 8)
  }, [filas, cortes, ultimoCorte])

  const mensajeAlerta = (a) =>
    `Aviso: su trámite ${a.f.id} (${a.f.tramite}) está en revisión con prioridad ${nivelPrioridad(a.p).toUpperCase()} (riesgo de retraso ${(a.p * 100).toFixed(0)}%).${a.f.docs === 'Incompletos' ? ' Faltan documentos: complételos para evitar demoras.' : ''} Plazo legal: ${a.f.plazo} días hábiles. Puede seguir el avance en el portal municipal.`

  const seleccionada = alertaSel != null ? alertas.find((a) => a.f.id === alertaSel) : null
  const enviarSimulado = () => {
    if (!seleccionada) return
    setEnviados((e) => [{ hora: new Date().toLocaleTimeString('es-PE'), canal, texto: mensajeAlerta(seleccionada) }, ...e].slice(0, 6))
  }
  const votos = Object.values(feedback)
  const utiles = votos.filter((v) => v === 'util').length

  // Respuestas guía con datos del último trimestre
  const guia = useMemo(() => {
    if (!filas.length) return null
    const ult = filas.filter((f) => f.corte === ultimoCorte)
    const agrupar = (campo) => {
      const g = new Map()
      ult.forEach((f) => g.set(f[campo], [...(g.get(f[campo]) || []), f]))
      return [...g.entries()].map(([n, l]) => ({ n, ...resumir(l) })).filter((x) => x.n >= 30 && x.conocidos >= 30)
    }
    const tr = agrupar('tramite').sort((a, b) => b.pctRetraso - a.pctRetraso).slice(0, 3)
    const docs = agrupar('docs')
    const inc = docs.find((d) => d.n === 'Incompletos')
    const com = docs.find((d) => d.n === 'Completos')
    return { tr, inc, com }
  }, [filas, ultimoCorte])

  const mt = modelo?.metricasTest
  const dimNombre = DIMENSIONES.find((d) => d.clave === dimension).nombre

  return (
    <div className="app">
      <header className="cabecera">
        <div>
          <p className="sobretitulo">SENATI · Taller de Desarrollo de Aplicaciones con Machine Learning</p>
          <h1>Gestión de trámites con Machine Learning</h1>
          <p className="subtitulo">
            Caso Municipalidad Provincial de Yau: dataset sintético de trámites 2025-2026 (sin datos personales) para priorizar los trámites con riesgo de retraso, alertar al ciudadano y mejorar con feedback.
          </p>
        </div>
      </header>

      {cargando && <p className="aviso">Cargando dataset…</p>}
      {error && <p className="aviso error">{error}</p>}

      {!cargando && !error && (
        <>
          <nav className="pestanas" role="tablist">
            {[['datos', 'Datos y gráficos'], ['modelo', 'Modelo ML'], ['alertas', 'Alertas'], ['guia', 'Preguntas guía y esquema']].map(([id, nombre]) => (
              <button key={id} role="tab" aria-selected={pestana === id} className={pestana === id ? 'activa' : ''} onClick={() => setPestana(id)}>{nombre}</button>
            ))}
          </nav>

          {pestana === 'datos' && (
            <section>
              <div className="filtros">
                <label>
                  Trimestre
                  <select value={corteActual} onChange={(e) => setFiltro('corte', Number(e.target.value))}>
                    {cortes.map((c) => <option key={c} value={c}>{etiquetaCorte(c)}</option>)}
                  </select>
                </label>
                <label>
                  Área
                  <select value={filtros.area} onChange={(e) => setFiltro('area', e.target.value)}>
                    <option>{TODOS}</option>
                    {opciones.area.map((d) => <option key={d}>{d}</option>)}
                  </select>
                </label>
                <label>
                  Trámite
                  <select value={filtros.tramite} onChange={(e) => setFiltro('tramite', e.target.value)}>
                    <option>{TODOS}</option>
                    {opciones.tramite.map((d) => <option key={d}>{d}</option>)}
                  </select>
                </label>
                <label>
                  Estado
                  <select value={filtros.estado} onChange={(e) => setFiltro('estado', e.target.value)}>
                    <option>{TODOS}</option>
                    {ESTADOS.map((d) => <option key={d}>{d}</option>)}
                  </select>
                </label>
                <label className="busqueda">
                  Buscar código, trámite o área
                  <input type="search" value={filtros.busqueda} placeholder="Ej. TR-2026, licencia…" onChange={(e) => setFiltro('busqueda', e.target.value)} />
                </label>
                <div className="selector-vista" role="group" aria-label="Vista">
                  {[['graficos', 'Gráficos'], ['tabla', 'Tabla'], ['ambos', 'Ambos']].map(([id, nombre]) => (
                    <button key={id} className={vista === id ? 'activa' : ''} onClick={() => setVista(id)}>{nombre}</button>
                  ))}
                </div>
              </div>

              <div className="kpis">
                <div className="kpi"><span>Trámites</span><b>{num(kpis.n)}</b></div>
                <div className="kpi"><span>Atención promedio</span><b>{kpis.dias.toFixed(1)} d</b></div>
                <div className="kpi"><span>Con retraso</span><b className="malo">{kpis.pctRetraso.toFixed(1)}%</b></div>
                <div className="kpi"><span>Satisfacción (1-5)</span><b>{kpis.satisfaccion == null ? '–' : kpis.satisfaccion.toFixed(1)}</b></div>
                <div className="kpi"><span>Prioridad alta (ML)</span><b>{kpis.altas == null ? '…' : num(kpis.altas)}</b></div>
              </div>

              {(vista === 'graficos' || vista === 'ambos') && (
                <div className="rejilla">
                  <div className="tarjeta ancha">
                    <div className="tarjeta-cab">
                      <h2>Comparación por grupo</h2>
                      <div className="controles">
                        <select aria-label="Agrupar por" value={dimension} onChange={(e) => setDimension(e.target.value)}>
                          {DIMENSIONES.map((d) => <option key={d.clave} value={d.clave}>{d.nombre}</option>)}
                        </select>
                        <select aria-label="Medida" value={metrica} onChange={(e) => setMetrica(e.target.value)}>
                          {METRICAS.map((m) => <option key={m.clave} value={m.clave}>{m.nombre}</option>)}
                        </select>
                      </div>
                    </div>
                    <BarrasH datos={datosGrafico} formato={METRICAS.find((m) => m.clave === metrica).formato} />
                    <p className="nota">Se muestran los 12 grupos con mayor valor.{metrica === 'pctRetraso' ? ' Solo grupos con al menos 30 trámites, para evitar porcentajes poco representativos.' : ''}</p>
                  </div>
                  <div className="tarjeta">
                    <h2>Estado de los trámites ({etiquetaCorte(corteActual)})</h2>
                    <Dona datos={datosDona} />
                  </div>
                  <div className="tarjeta">
                    <h2>Evolución por trimestre (% de trámites)</h2>
                    <ApiladasPorCorte cortes={evolucion} />
                    <p className="nota">El porcentaje rojo es la proporción de trámites con retraso. Respeta los filtros de área y trámite.</p>
                  </div>
                  <div className="tarjeta">
                    <h2>% con retraso por área</h2>
                    <LineasMulti etiquetas={lineasArea.etiquetas} series={lineasArea.series} formato={(v) => `${v.toFixed(1)}%`} />
                    <p className="nota">Solo áreas con al menos 30 trámites con estado conocido en el trimestre.</p>
                  </div>
                  <div className="tarjeta">
                    <h2>Distribución del riesgo estimado por el modelo</h2>
                    {modelo ? <Histograma bins={histograma} /> : <p className="vacio">Entrenando modelo…</p>}
                    <p className="nota">Cantidad de trámites por rango de riesgo, con los filtros actuales. Los colores indican el nivel de prioridad.</p>
                  </div>
                  <div className="tarjeta ancha">
                    <h2>Composición del estado por {dimNombre.toLowerCase()} ({etiquetaCorte(corteActual)})</h2>
                    <ApiladasH filas={estadoPorDim} claves={ESTADOS} colores={COLOR_ESTADO} claveEtiqueta={CRITICO} />
                    <p className="nota">Sigue la agrupación elegida arriba. Ordenado por proporción de retrasos; grupos con al menos 30 trámites.</p>
                  </div>
                  <div className="tarjeta ancha">
                    <h2>Mapa de calor: % con retraso, trámite × carga del área</h2>
                    <div className="tabla-scroll">
                      <table className="heatmap">
                        <thead>
                          <tr><th></th>{NIVELES_CARGA.map((n) => <th key={n}>Carga {n.toLowerCase()}</th>)}</tr>
                        </thead>
                        <tbody>
                          {heat.trs.map((t) => (
                            <tr key={t}>
                              <th>{t}</th>
                              {NIVELES_CARGA.map((n) => {
                                const r = resumir(heat.celdas.get(`${t}|${n}`) || [])
                                if (r.conocidos < 15) return <td key={n} className="sin-dato">–</td>
                                const fuerza = Math.min(r.pctRetraso / 60, 1) * 100
                                return (
                                  <td key={n} style={{ background: `color-mix(in srgb, var(--malo) ${fuerza}%, var(--tarjeta))` }} title={`${r.conocidos} trámites`}>
                                    {r.pctRetraso.toFixed(0)}%
                                  </td>
                                )
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="nota">Carga del área al ingreso: baja (menos de 40 pendientes), media (40 a 80) y alta (más de 80). Celdas con menos de 15 trámites se muestran con un guion.</p>
                  </div>
                  <div className="tarjeta">
                    <h2>Calidad de datos: trámites sin información de estado</h2>
                    <BarrasV datos={calidad} formato={(v) => `${v.toFixed(1)}%`} color="var(--sinfo)" />
                    <p className="nota">Registros incompletos que el sistema detecta antes de entrenar; el control de errores busca reducir esta proporción en cada trimestre.</p>
                  </div>
                  <div className="tarjeta">
                    <h2>% con retraso: presencial vs. virtual</h2>
                    <BarrasH datos={porCanal} formato={(v) => `${v.toFixed(1)}%`} />
                    <p className="nota">Trimestre {etiquetaCorte(corteActual)}, con los filtros de área y trámite.</p>
                  </div>
                </div>
              )}

              {(vista === 'tabla' || vista === 'ambos') && (
                <div className="tarjeta tabla-tarjeta">
                  <div className="tarjeta-cab">
                    <h2>Trámites ({num(ordenadas.length)})</h2>
                    <button className="secundario" onClick={descargarCSV}>Descargar CSV filtrado</button>
                  </div>
                  <div className="tabla-scroll">
                    <table>
                      <thead>
                        <tr>
                          {COLUMNAS.map((c) => (
                            <th key={c.k} onClick={() => cambiarOrden(c.k)} aria-sort={orden.k === c.k ? (orden.asc ? 'ascending' : 'descending') : 'none'}>
                              {c.t}{orden.k === c.k ? (orden.asc ? ' ▲' : ' ▼') : ''}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {visibles.map((f) => {
                          const p = prob(f)
                          const nivel = p == null ? null : nivelPrioridad(p)
                          return (
                            <tr key={f.id}>
                              <td>{f.id}</td>
                              <td>{f.fecha}</td>
                              <td className="celda-larga" title={f.tramite}>{f.tramite}</td>
                              <td>{f.area}</td>
                              <td>{f.canal}</td>
                              <td>{f.docs}</td>
                              <td className="der">{f.carga}</td>
                              <td className="der">{f.plazo}</td>
                              <td className="der">{f.dias ?? '–'}</td>
                              <td><span className={`insignia estado-${clsEstado(f.estado)}`}>{f.estado}</span></td>
                              <td className="der">{p == null ? '…' : pct(p)}</td>
                              <td>{nivel ? <span className={`insignia prio-${nivel.toLowerCase()}`}>{nivel}</span> : '…'}</td>
                            </tr>
                          )
                        })}
                        {!visibles.length && <tr><td colSpan={COLUMNAS.length} className="vacio">No hay trámites con esos filtros.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  <div className="paginacion">
                    <button className="secundario" disabled={paginaSegura === 0} onClick={() => setPagina(paginaSegura - 1)}>Anterior</button>
                    <span>Página {paginaSegura + 1} de {num(totalPaginas)}</span>
                    <button className="secundario" disabled={paginaSegura >= totalPaginas - 1} onClick={() => setPagina(paginaSegura + 1)}>Siguiente</button>
                  </div>
                </div>
              )}
            </section>
          )}

          {pestana === 'modelo' && (
            <section>
              {!modelo ? (
                <p className="aviso">Entrenando el modelo en tu navegador…</p>
              ) : (
                <>
                  <div className="tarjeta">
                    <h2>Qué hace el modelo</h2>
                    <p>
                      Regresión logística que estima la probabilidad de que un trámite termine <b>Con retraso</b> (supere su plazo legal), usando solo datos conocidos al ingresar: tipo de trámite, área, canal, distrito, tipo de solicitante, documentos completos o no, día de la semana, carga del área, documentos requeridos y plazo legal. No usa los días de atención, las observaciones ni el estado, para evitar fuga de datos.
                    </p>
                    <p>
                      Validación temporal: se entrena con los trimestres anteriores ({num(modelo.nTrain)} trámites) y se prueba con el último, {etiquetaCorte(ultimoCorte)} ({num(modelo.nTest)} trámites). Se excluyen los trámites sin información de estado. Los trámites con retraso son {pct(modelo.prevalenciaTest)} del trimestre de prueba, por eso se usan pesos de clase balanceados.
                    </p>
                  </div>
                  <div className="kpis">
                    <div className="kpi"><span>AUC</span><b>{mt.auc.toFixed(3)}</b></div>
                    <div className="kpi"><span>Recall (retrasos detectados)</span><b>{pct(mt.recall)}</b></div>
                    <div className="kpi"><span>Precisión</span><b>{pct(mt.precision)}</b></div>
                    <div className="kpi"><span>F1</span><b>{mt.f1.toFixed(3)}</b></div>
                    <div className="kpi"><span>Exactitud</span><b>{pct(mt.exactitud)}</b></div>
                  </div>
                  <div className="rejilla">
                    <div className="tarjeta">
                      <h2>Matriz de confusión (prueba)</h2>
                      <table className="matriz">
                        <thead><tr><th></th><th>Predice a tiempo</th><th>Predice retraso</th></tr></thead>
                        <tbody>
                          <tr><th>Real a tiempo / observado</th><td>{num(mt.tn)}</td><td className="mal">{num(mt.fp)}</td></tr>
                          <tr><th>Real con retraso</th><td className="mal">{num(mt.fn)}</td><td>{num(mt.tp)}</td></tr>
                        </tbody>
                      </table>
                      <p className="nota">Umbral de clasificación: 50%. El modelo sirve para ordenar y priorizar la atención, no para decidir sin revisión del personal. Los datos son sintéticos: las métricas muestran el funcionamiento del sistema, no el desempeño real en Yau.</p>
                    </div>
                    <div className="tarjeta">
                      <h2>Factores con más peso</h2>
                      <BarrasPesos datos={modelo.importancia.slice(0, 10)} />
                    </div>
                  </div>
                  <div className="rejilla">
                    <div className="tarjeta">
                      <h2>Curva ROC (prueba)</h2>
                      <CurvaROC puntos={modelo.roc} auc={mt.auc} />
                      <p className="nota">Cuanto más se aleja la curva de la diagonal, mejor ordena el modelo los trámites con retraso por encima de los demás.</p>
                    </div>
                    <div className="tarjeta">
                      <h2>Prioridad asignada por área ({etiquetaCorte(ultimoCorte)})</h2>
                      <ApiladasH filas={prioArea} claves={['Alta', 'Media', 'Baja']} colores={{ Alta: 'var(--malo)', Media: 'var(--regular)', Baja: 'var(--bueno)' }} claveEtiqueta="Alta" />
                      <p className="nota">Ordenado por proporción de trámites con prioridad alta.</p>
                    </div>
                  </div>
                  <div className="tarjeta">
                    <h2>Niveles de prioridad</h2>
                    <p>Alta: riesgo desde 60%. Media: entre 30% y 60%. Baja: menos de 30%. Estos umbrales se pueden ajustar según la capacidad de atención disponible.</p>
                  </div>
                </>
              )}
            </section>
          )}

          {pestana === 'alertas' && (
            <section>
              {!modelo ? (
                <p className="aviso">Entrenando el modelo en tu navegador…</p>
              ) : (
                <div className="rejilla">
                  <div className="tarjeta ancha">
                    <div className="tarjeta-cab">
                      <h2>Trámites con mayor riesgo de retraso ({etiquetaCorte(ultimoCorte)})</h2>
                      <label className="check">
                        <input type="checkbox" checked={soloPreventivo} onChange={(e) => setSoloPreventivo(e.target.checked)} />
                        Solo trámites que aún no se retrasaron (preventivo)
                      </label>
                    </div>
                    <ul className="lista-alertas">
                      {alertas.map((a) => (
                        <li key={a.f.id} className={alertaSel === a.f.id ? 'sel' : ''}>
                          <button className="alerta-cuerpo" onClick={() => setAlertaSel(a.f.id)}>
                            <span><b>{a.f.id}</b> · {a.f.tramite} · {a.f.area}</span>
                            <span className="meta">{a.f.canal} · docs {a.f.docs.toLowerCase()} · carga {a.f.carga} · {a.f.estado} · riesgo {pct(a.p)}</span>
                          </button>
                          <span className={`insignia prio-${nivelPrioridad(a.p).toLowerCase()}`}>{nivelPrioridad(a.p)}</span>
                          <span className="votos">
                            <button className={feedback[a.f.id] === 'util' ? 'voto activo' : 'voto'} onClick={() => setFeedback((v) => ({ ...v, [a.f.id]: 'util' }))}>Útil</button>
                            <button className={feedback[a.f.id] === 'no' ? 'voto activo' : 'voto'} onClick={() => setFeedback((v) => ({ ...v, [a.f.id]: 'no' }))}>No útil</button>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="nota">Feedback registrado en esta sesión: {votos.length} voto(s), {utiles} útil(es). En producción estos votos se guardarían para reentrenar y ajustar los umbrales.</p>
                  </div>

                  <div className="tarjeta">
                    <h2>Notificación al ciudadano (simulada)</h2>
                    {seleccionada ? (
                      <>
                        <p className="mensaje">{mensajeAlerta(seleccionada)}</p>
                        <div className="controles">
                          <select aria-label="Canal" value={canal} onChange={(e) => setCanal(e.target.value)}>
                            <option>SMS</option>
                            <option>Correo</option>
                            <option>App / portal web</option>
                          </select>
                          <button onClick={enviarSimulado}>Enviar (simulado)</button>
                        </div>
                      </>
                    ) : (
                      <p className="vacio">Elige un trámite de la lista para ver el mensaje.</p>
                    )}
                    {enviados.length > 0 && (
                      <ul className="bitacora">
                        {enviados.map((e, i) => <li key={i}><b>{e.hora}</b> · {e.canal}<br />{e.texto}</li>)}
                      </ul>
                    )}
                  </div>

                  <div className="tarjeta">
                    <h2>Trámites que empeoraron</h2>
                    <p className="nota">% con retraso entre {etiquetaCorte(cortes[cortes.length - 2])} y {etiquetaCorte(ultimoCorte)}.</p>
                    {tramitesEmpeoran.length ? (
                      <ul className="lista-simple">
                        {tramitesEmpeoran.map((r) => (
                          <li key={r.tramite}>
                            <span><b>{r.tramite}</b> · {r.antes.toFixed(0)}% → {r.ahora.toFixed(0)}%</span>
                            <span className="malo">+{r.delta.toFixed(1)} pp</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="vacio">Ningún trámite aumentó más de 2 puntos porcentuales sus retrasos.</p>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {pestana === 'guia' && (
            <section>
              <div className="tarjeta">
                <h2>Esquema de la solución</h2>
                <DiagramaFlujo />
                <p className="nota">Flujo: registro de trámites → limpieza y validación → modelo que predice el riesgo de retraso → prioridad Alta / Media / Baja → alerta al ciudadano y al personal → feedback y reentrenamiento por trimestre. El dataset es sintético y no contiene datos personales; con datos reales se debe cumplir la Ley N.° 29733 (protección de datos personales) y la Ley N.° 27806 (transparencia y acceso a la información pública).</p>
              </div>
              <div className="tarjeta">
                <h2>Condiciones del caso</h2>
                <ul className="guia-lista">
                  <li><b>Escalable, con la infraestructura existente:</b> el modelo es liviano (regresión logística) y corre en un servidor o PC municipal sin hardware especial. El CSV pasaría a una base de datos y el reentrenamiento se haría por lotes cada trimestre.</li>
                  <li><b>Adaptada a los flujos de trabajo:</b> la tabla con filtros y búsqueda replica el seguimiento actual; el sistema ordena la prioridad, pero el personal decide y registra la atención.</li>
                  <li><b>Protección de datos y transparencia:</b> el registro usa códigos anónimos, sin nombres ni DNI. En producción se aplicarían la Ley N.° 29733 (consentimiento, finalidad, seguridad, acceso por roles) y la Ley N.° 27806 (publicar estados y tiempos de atención).</li>
                  <li><b>Reducir errores:</b> la validación previa al entrenamiento detecta registros sin estado (gráfico de calidad de datos) y la alerta avisa al ciudadano cuando faltan documentos, que es la principal causa de observaciones y retrasos.</li>
                </ul>
              </div>
              <div className="tarjeta">
                <h2>Preguntas guía</h2>
                <ol className="guia">
                  <li>
                    <b>¿Qué trámites generan más retrasos y frustración?</b>
                    {guia && (
                      <> En {etiquetaCorte(ultimoCorte)}, los de mayor proporción de retrasos son {guia.tr.map((d) => `${d.n} (${d.pctRetraso.toFixed(0)}%)`).join(', ')}.{guia.inc && guia.com ? ` Cuando los documentos están incompletos, el retraso llega a ${guia.inc.pctRetraso.toFixed(0)}%, frente a ${guia.com.pctRetraso.toFixed(0)}% con documentos completos.` : ''}</>
                    )}
                  </li>
                  <li>
                    <b>¿Qué datos históricos se necesitan y cómo se recolectan?</b> Se usan {num(filas.length)} registros de {cortes.length} trimestres ({cortes.length ? `${etiquetaCorte(cortes[0])} a ${etiquetaCorte(ultimoCorte)}` : ''}): tipo de trámite, área, canal, distrito, documentos presentados, carga del área, plazo legal, días de atención, observaciones, estado y satisfacción. En Yau se obtendrían digitalizando el libro de mesa de partes y los cargos de atención, con un registro único por trámite y código anónimo. Mientras tanto, este dataset sintético (script scripts/generar_dataset.py) permite probar el sistema.
                  </li>
                  <li>
                    <b>¿Qué métricas evalúan el sistema?</b> Del modelo: AUC {mt ? mt.auc.toFixed(2) : '…'}, recall {mt ? pct(mt.recall) : '…'}, precisión {mt ? pct(mt.precision) : '…'} y F1 {mt ? mt.f1.toFixed(2) : '…'} (pestaña Modelo ML). Del servicio: tiempo promedio de atención, porcentaje de trámites con retraso y con observaciones, alertas leídas y satisfacción ciudadana.
                  </li>
                  <li>
                    <b>¿Cómo se asegura la aceptación del personal?</b> Piloto en un área, capacitación corta, una interfaz que respete los flujos actuales (tabla con filtros y búsqueda) y la decisión final siempre en manos del personal; el modelo solo ordena la prioridad.
                  </li>
                  <li>
                    <b>¿Qué feedback ajusta el sistema?</b> Los botones Útil / No útil de la pestaña Alertas, la encuesta de satisfacción de 1 a 5 que ya incluye el registro, y el reentrenamiento cada trimestre para revisar umbrales y variables.
                  </li>
                </ol>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}

export default App
