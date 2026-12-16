"""Constantes del tablero de Facilidad y Satisfacción (SAT).

Para sumar un indicador nuevo basta con que el Excel traiga sus hojas «<Nombre> UMM» y «<Nombre> UMC» con la misma forma
que las de Facilidad: el ETL las descubre solo (DESCUBRIR). Agregarlo aquí solo sirve para darle nombre, sigla y rótulo.
"""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
INPUTS = RAIZ / "Inputs"
SALIDA_JS = RAIZ / "tablero" / "datos.js"
REACT_PLANTILLA = RAIZ / "tablero_react" / "compilado" / "tablero.html"
SALIDA_HTML = RAIZ / "tablero" / "Facilidad_Satisfaccion.html"
SALIDA_CSV = RAIZ / "Outputs" / "consolidado_indicadores.csv"
ESTRUCTURA = RAIZ / "data" / "ultima_estructura.json"   # fuera de git: lo que había en la corrida anterior

# Segmentos en el orden del tablero. Compañía no es una hoja: es la suma de estos dos.
SEGMENTOS = {"UMM": "Masivo", "UMC": "Corporativo"}

# Indicadores conocidos. Los nombres de hoja se comparan sin tildes, mayúsculas ni espacios de más.
# «compania» solo se usa para conciliar: el tablero calcula Compañía = UMM + UMC (decisión del 2026-12-15).
INDICADORES = [
    {"id": "facilidad", "nombre": "Facilidad", "sigla": "", "positivo": "Fácil y muy fácil", "corto": "fácil",
     "definicion": "Encuestas con respuesta «Fácil» o «Muy fácil» ÷ total de respuestas válidas.",
     "hojas": {"UMM": "Facilidad Journeys UMM", "UMC": "Facilidad Journeys UMC"}, "compania": "Facilidad Compañia"},
    {"id": "satisfaccion", "nombre": "Satisfacción", "sigla": "SAT", "positivo": "Satisfecho y muy satisfecho", "corto": "satisfecho",
     "definicion": "Encuestas con respuesta «Satisfecho» o «Muy satisfecho» ÷ total de respuestas válidas.",
     "hojas": {"UMM": "Satisfacción UMM", "UMC": "Satisfacción UMC"}, "compania": "Satisfacción Compañia"},
]
DESCUBRIR = True                                   # pares de hojas visibles «<X> UMM» / «<X> UMC» entran como indicador nuevo
PALABRAS_SOBRANTES = {"journeys", "journey", "criticos", "critico", "detalle"}   # se quitan del nombre al descubrir

# Umbrales (el tablero los recibe en datos.js: una sola fuente)
N_MIN = 30              # menos encuestas que esto = base baja (no entra en alertas, punto hueco)
UMBRAL_PP = 1.0         # |Δ| menor que esto = estable
SALTO_VOLUMEN = 0.6     # un estudio que cambia más de 60 % de encuestas frente al mes anterior = aviso de carga
ALERTAS = {"critica": 3.0, "alta": 1.5, "mejora": 1.5, "seguimiento": 3.0, "z": 1.96, "volumen": 0.5}

# Tildes que se ponen al mostrar nombres de categoría (el Excel escribe «Atencion Asistida»)
TILDES = {"atencion": "atención", "migracion": "migración", "movil": "móvil", "facil": "fácil", "satisfaccion": "satisfacción",
          "fidelizacion": "fidelización", "evolucion": "evolución", "compania": "compañía", "tecnica": "técnica",
          "tecnicas": "técnicas", "instalacion": "instalación", "cancelacion": "cancelación", "retencion": "retención",
          "informacion": "información", "gestion": "gestión", "facturacion": "facturación"}

# Cifras de regresión: totales por segmento y mes tal como quedan con la regla de fórmulas (pytest las exige).
# Facilidad UMC nov-26 corrige la referencia a UMM en Migración (Excel: 18.720 / 13.906).
OFICIAL = {
    ("facilidad", "UMM", "202611"): (375800, 279351),
    ("facilidad", "UMC", "202611"): (17799, 13196),
    ("satisfaccion", "UMM", "202611"): (473722, 412503),
    ("satisfaccion", "UMC", "202611"): (23355, 20607),
    ("facilidad", "Compañía", "202601"): (499270, 359218),
    ("satisfaccion", "Compañía", "202601"): (619426, 540403),
}
