// Carga y normalización del dataset sintético "Trámites Municipalidad Provincial de Yau 2025-2026"
// CSV: separador ";" y codificación UTF-8. Sin datos personales (ids anónimos).

export const ESTADOS = ['A tiempo', 'Observado', 'Con retraso', 'Sin información']
export const NIVELES_CARGA = ['Baja', 'Media', 'Alta']

export function etiquetaCorte(corte) {
  const s = String(corte)
  const trimestre = Math.ceil(Number(s.slice(4, 6)) / 3)
  return `T${trimestre} ${s.slice(0, 4)}`
}

const nivelCarga = (c) => (c < 40 ? 'Baja' : c <= 80 ? 'Media' : 'Alta')

export function parseCSV(texto) {
  const lineas = texto.split(/\r?\n/)
  const cab = lineas[0].replace(/^\ufeff/, '').split(';')
  const ix = {}
  cab.forEach((c, i) => (ix[c.trim()] = i))
  const filas = []
  for (let i = 1; i < lineas.length; i++) {
    const l = lineas[i]
    if (!l) continue
    const c = l.split(';')
    if (c.length < cab.length) continue
    const carga = Number(c[ix.carga_area])
    const estado = c[ix.estado].trim()
    filas.push({
      id: c[ix.id_tramite],
      fecha: c[ix.fecha_ingreso],
      corte: Number(c[ix.fecha_corte]),
      area: c[ix.area].trim(),
      tramite: c[ix.tramite].trim(),
      distrito: c[ix.distrito].trim(),
      canal: c[ix.canal].trim(),
      solicitante: c[ix.tipo_solicitante].trim(),
      docsReq: Number(c[ix.docs_requeridos]),
      docs: c[ix.docs_completos].trim() === 'Sí' ? 'Completos' : 'Incompletos',
      carga,
      cargaNivel: nivelCarga(carga),
      diaSemana: c[ix.dia_semana].trim(),
      plazo: Number(c[ix.plazo_legal_dias]),
      dias: c[ix.dias_atencion] === '' ? null : Number(c[ix.dias_atencion]),
      obs: c[ix.n_observaciones] === '' ? null : Number(c[ix.n_observaciones]),
      estado: ESTADOS.includes(estado) ? estado : 'Sin información',
      satisfaccion: c[ix.satisfaccion] === '' ? null : Number(c[ix.satisfaccion]),
    })
  }
  return filas
}

export async function cargarDataset(url) {
  const resp = await fetch(url)
  if (!resp.ok) throw new Error(`No se pudo leer el CSV (${resp.status})`)
  return parseCSV(await resp.text())
}
