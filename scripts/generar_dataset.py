"""Genera el dataset SINTÉTICO de trámites de la Municipalidad Provincial de Yau.
Uso: python scripts/generar_dataset.py  ->  public/tramites_yau.csv
Sin datos personales (ids anónimos). Los plazos son referenciales (tipo TUPA); reemplazar
por los registros reales digitalizados cuando existan.
"""
import numpy as np, csv, datetime as dt, os

rng = np.random.default_rng(2026)

# nombre, área, plazo legal (días hábiles), días base, documentos requeridos, demanda relativa
TRAMITES = [
    ("Licencia de funcionamiento", "Desarrollo Económico", 10, 7.5, 7, 12),
    ("Permiso de comercio ambulatorio", "Desarrollo Económico", 15, 11, 6, 6),
    ("Licencia de edificación", "Obras Privadas", 30, 24, 11, 5),
    ("Certificado de numeración", "Obras Privadas", 8, 5.5, 5, 7),
    ("Certificado de zonificación y parámetros", "Obras Privadas", 10, 7.5, 6, 5),
    ("Constancia de posesión", "Catastro", 15, 12, 8, 6),
    ("Declaración jurada de predio (autovalúo)", "Rentas", 5, 3, 4, 14),
    ("Fraccionamiento de deudas tributarias", "Rentas", 5, 4, 5, 9),
    ("Constancia de no adeudo", "Rentas", 3, 1.8, 3, 16),
    ("Copia certificada de acta de nacimiento", "Registro Civil", 3, 1.6, 3, 18),
    ("Inspección técnica de seguridad (ITSE)", "Defensa Civil", 7, 6, 7, 5),
    ("Acceso a información pública", "Secretaría General", 10, 7, 3, 5),
    ("Reclamo por servicios municipales", "Atención al Ciudadano", 15, 10, 3, 7),
]
CARGA_BASE = {"Desarrollo Económico": 70, "Obras Privadas": 85, "Catastro": 60, "Rentas": 55,
              "Registro Civil": 30, "Defensa Civil": 45, "Secretaría General": 25, "Atención al Ciudadano": 40}
DISTRITOS = ["Yau Centro", "Santa Rosa", "La Esperanza", "San Antonio", "Villa Nueva", "El Progreso"]
P_DIST = [0.34, 0.18, 0.16, 0.12, 0.11, 0.09]
CORTES = [(2025, 3), (2025, 6), (2025, 9), (2025, 12), (2026, 3), (2026, 6), (2026, 9)]  # trimestres
N_POR_CORTE = [1050, 1100, 1150, 1180, 1250, 1220, 1280]
SIN_INFO = [0.075, 0.065, 0.055, 0.045, 0.04, 0.03, 0.025]  # el registro mejora con el tiempo

def dia_habil(anio, mes_fin):
    ini = dt.date(anio, mes_fin - 2, 1)
    while True:
        d = ini + dt.timedelta(days=int(rng.integers(0, 90)))
        if d.month in (mes_fin, mes_fin - 1, mes_fin - 2) and d.weekday() < 5:
            return d

pesos = np.array([t[5] for t in TRAMITES], float); pesos /= pesos.sum()
filas, n_id = [], 0
for ci, ((anio, mes), n) in enumerate(zip(CORTES, N_POR_CORTE)):
    p_virtual = 0.18 + 0.035 * ci
    for _ in range(n):
        n_id += 1
        nombre, area, plazo, base, ndoc, _ = TRAMITES[rng.choice(len(TRAMITES), p=pesos)]
        f = dia_habil(anio, mes)
        distrito = DISTRITOS[rng.choice(len(DISTRITOS), p=P_DIST)]
        virtual = rng.random() < p_virtual
        canal = "Virtual" if virtual else "Presencial"
        empresa = rng.random() < (0.55 if "Licencia" in nombre or "ITSE" in nombre else 0.06)
        solicitante = "Empresa" if empresa else "Persona natural"
        p_comp = 0.86 - 0.025 * ndoc + (0.05 if virtual else 0) + 0.01 * ci
        completos = rng.random() < p_comp
        carga = max(5, int(rng.normal(CARGA_BASE[area] * (1 + 0.12 * (f.month in (1, 2, 3))), 14)))
        dias = base * 0.62 * rng.lognormal(0, 0.33) * (1.0 + carga / 140) * (1.0 if completos else 1.45)
        dias *= 1.10 if not virtual else 0.95
        dias *= 1.12 if f.weekday() == 0 else 1.0
        dias *= 1.0 if solicitante == "Persona natural" else 1.08
        dias = max(1, int(round(dias)))
        obs = int(rng.poisson(0.12 if completos else 1.1))
        if dias > plazo: estado = "Con retraso"
        elif obs > 0: estado = "Observado"
        else: estado = "A tiempo"
        satisf = ""
        if rng.random() < 0.35:
            s = 4.4 - (1.6 if estado == "Con retraso" else 0.5 if estado == "Observado" else 0) + rng.normal(0, 0.8)
            satisf = int(min(5, max(1, round(s))))
        if rng.random() < SIN_INFO[ci]:
            estado, dias, obs, satisf = "Sin información", "", "", ""
        filas.append([f"TR-{anio}-{n_id:06d}", f.isoformat(), f"{anio}{mes:02d}{30 if mes in (6, 9) else 31}",
                      area, nombre, distrito, canal, solicitante, ndoc, "Sí" if completos else "No", carga,
                      f.strftime("%A"), plazo, dias, obs, estado, satisf])

cab = ["id_tramite", "fecha_ingreso", "fecha_corte", "area", "tramite", "distrito", "canal", "tipo_solicitante",
       "docs_requeridos", "docs_completos", "carga_area", "dia_semana", "plazo_legal_dias", "dias_atencion",
       "n_observaciones", "estado", "satisfaccion"]
dias_es = {"Monday": "lunes", "Tuesday": "martes", "Wednesday": "miércoles", "Thursday": "jueves", "Friday": "viernes"}
for r in filas: r[11] = dias_es[r[11]]
out = os.path.join(os.path.dirname(__file__), "..", "public", "tramites_yau.csv")
with open(out, "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh, delimiter=";"); w.writerow(cab); w.writerows(filas)
print(len(filas), "filas ->", os.path.abspath(out))
