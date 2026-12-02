# Gestión de trámites con Machine Learning – Municipalidad Provincial de Yau

Trabajo final SENATI (Taller de Desarrollo de Aplicaciones con Machine Learning).

- `public/tramites_yau.csv`: dataset sintético (8 230 trámites, 7 trimestres 2025-2026, sin datos personales).
- `scripts/generar_dataset.py`: genera el dataset (`python scripts/generar_dataset.py`). Los plazos son referenciales; reemplazar por datos reales del TUPA y del registro municipal cuando existan.
- `src/ml.js`: regresión logística que predice el riesgo de retraso (validación temporal: se prueba con el último trimestre).
- `src/App.jsx`: datos y gráficos, modelo ML, alertas al ciudadano (simuladas) y preguntas guía con esquema.

```
npm install
npm run dev
```
