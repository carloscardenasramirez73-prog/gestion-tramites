// Modelo de priorización: regresión logística entrenada en el navegador.
// Objetivo: estimar la probabilidad de que un trámite termine "Con retraso" (crítico)
// usando solo datos conocidos al ingresar el trámite (no usa días de atención, observaciones ni estado: evita fuga de datos).
// Validación temporal: se entrena con los trimestres anteriores y se prueba con el último.

const sigmoide = (z) => 1 / (1 + Math.exp(-z))

function construirCodificador(filas) {
  const cat = (campo) => [...new Set(filas.map((f) => f[campo]))].sort()
  const cats = {
    tramite: cat('tramite'),
    area: cat('area'),
    canal: cat('canal'),
    distrito: cat('distrito'),
    solicitante: cat('solicitante'),
    docs: cat('docs'),
    diaSemana: cat('diaSemana'),
  }
  const nombres = []
  Object.entries(cats).forEach(([campo, vals]) => vals.forEach((v) => nombres.push(`${campo}: ${v}`)))
  nombres.push('carga del área', 'documentos requeridos', 'plazo legal (log)')

  const estandar = (vals) => {
    const m = vals.reduce((a, b) => a + b, 0) / vals.length
    const d = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / vals.length) || 1
    return (v) => (v - m) / d
  }
  const zCarga = estandar(filas.map((f) => f.carga))
  const zDocs = estandar(filas.map((f) => f.docsReq))
  const zPlazo = estandar(filas.map((f) => Math.log(f.plazo)))

  const dim = nombres.length
  const codificar = (f) => {
    const x = new Float64Array(dim)
    let k = 0
    for (const campo of Object.keys(cats)) {
      const idx = cats[campo].indexOf(f[campo])
      if (idx >= 0) x[k + idx] = 1
      k += cats[campo].length
    }
    x[k++] = zCarga(f.carga)
    x[k++] = zDocs(f.docsReq)
    x[k++] = zPlazo(Math.log(f.plazo))
    return x
  }
  return { nombres, dim, codificar }
}

function auc(probs, y) {
  const idx = probs.map((_, i) => i).sort((a, b) => probs[a] - probs[b])
  let rangoPos = 0
  let nPos = 0
  idx.forEach((i, r) => {
    if (y[i] === 1) {
      rangoPos += r + 1
      nPos++
    }
  })
  const nNeg = y.length - nPos
  if (!nPos || !nNeg) return NaN
  return (rangoPos - (nPos * (nPos + 1)) / 2) / (nPos * nNeg)
}

function curvaROC(probs, y, maxPuntos = 80) {
  const idx = probs.map((_, i) => i).sort((a, b) => probs[b] - probs[a])
  const nPos = y.reduce((a, b) => a + b, 0)
  const nNeg = y.length - nPos
  const puntos = [{ fpr: 0, tpr: 0 }]
  let tp = 0
  let fp = 0
  const paso = Math.max(1, Math.floor(idx.length / maxPuntos))
  idx.forEach((i, k) => {
    if (y[i] === 1) tp++
    else fp++
    if ((k + 1) % paso === 0) puntos.push({ fpr: fp / (nNeg || 1), tpr: tp / (nPos || 1) })
  })
  puntos.push({ fpr: 1, tpr: 1 })
  return puntos
}

function metricas(probs, y, umbral = 0.5) {
  let tp = 0, fp = 0, tn = 0, fn = 0
  probs.forEach((p, i) => {
    const pred = p >= umbral ? 1 : 0
    if (pred === 1 && y[i] === 1) tp++
    else if (pred === 1 && y[i] === 0) fp++
    else if (pred === 0 && y[i] === 0) tn++
    else fn++
  })
  const precision = tp / (tp + fp || 1)
  const recall = tp / (tp + fn || 1)
  const f1 = (2 * precision * recall) / (precision + recall || 1)
  const exactitud = (tp + tn) / (tp + tn + fp + fn)
  return { tp, fp, tn, fn, precision, recall, f1, exactitud, auc: auc(probs, y) }
}

export function entrenarModelo(filas, corteTest, { iteraciones = 300, lr = 0.05, l2 = 1e-3 } = {}) {
  // Solo se usan filas con estado conocido (se excluye "Sin información")
  const conocidas = filas.filter((f) => f.estado !== 'Sin información')
  const train = conocidas.filter((f) => f.corte < corteTest)
  const test = conocidas.filter((f) => f.corte === corteTest)

  const enc = construirCodificador(train)
  const Xtr = train.map(enc.codificar)
  const ytr = train.map((f) => (f.estado === 'Con retraso' ? 1 : 0))
  const Xte = test.map(enc.codificar)
  const yte = test.map((f) => (f.estado === 'Con retraso' ? 1 : 0))

  const n = Xtr.length
  const nPos = ytr.reduce((a, b) => a + b, 0)
  const wPos = n / (2 * nPos)
  const wNeg = n / (2 * (n - nPos))

  const d = enc.dim
  const w = new Float64Array(d)
  let b = 0
  // Adam
  const mW = new Float64Array(d), vW = new Float64Array(d)
  let mB = 0, vB = 0
  const b1 = 0.9, b2 = 0.999, eps = 1e-8

  for (let t = 1; t <= iteraciones; t++) {
    const gW = new Float64Array(d)
    let gB = 0
    for (let i = 0; i < n; i++) {
      const x = Xtr[i]
      let z = b
      for (let j = 0; j < d; j++) z += w[j] * x[j]
      const p = sigmoide(z)
      const peso = ytr[i] === 1 ? wPos : wNeg
      const err = (p - ytr[i]) * peso
      for (let j = 0; j < d; j++) gW[j] += err * x[j]
      gB += err
    }
    for (let j = 0; j < d; j++) {
      const g = gW[j] / n + l2 * w[j]
      mW[j] = b1 * mW[j] + (1 - b1) * g
      vW[j] = b2 * vW[j] + (1 - b2) * g * g
      w[j] -= (lr * (mW[j] / (1 - b1 ** t))) / (Math.sqrt(vW[j] / (1 - b2 ** t)) + eps)
    }
    const g = gB / n
    mB = b1 * mB + (1 - b1) * g
    vB = b2 * vB + (1 - b2) * g * g
    b -= (lr * (mB / (1 - b1 ** t))) / (Math.sqrt(vB / (1 - b2 ** t)) + eps)
  }

  const predecirX = (x) => {
    let z = b
    for (let j = 0; j < d; j++) z += w[j] * x[j]
    return sigmoide(z)
  }

  const pTr = Xtr.map(predecirX)
  const pTe = Xte.map(predecirX)

  const importancia = enc.nombres
    .map((nombre, j) => ({ nombre, peso: w[j] }))
    .sort((a, c) => Math.abs(c.peso) - Math.abs(a.peso))

  return {
    predecir: (fila) => predecirX(enc.codificar(fila)),
    metricasTest: metricas(pTe, yte),
    metricasTrain: metricas(pTr, ytr),
    roc: curvaROC(pTe, yte),
    nTrain: n,
    nTest: Xte.length,
    prevalenciaTrain: nPos / n,
    prevalenciaTest: yte.reduce((a, c) => a + c, 0) / yte.length,
    importancia,
  }
}

export function nivelPrioridad(p) {
  if (p >= 0.6) return 'Alta'
  if (p >= 0.3) return 'Media'
  return 'Baja'
}
