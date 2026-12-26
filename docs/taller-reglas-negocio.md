# Taller de Reglas de Negocio — Counter → Encargado de Agencia

> **DOCUMENTO HISTÓRICO / SUPERSEDIDO (no usar como fuente de configuración vigente).**
> Este taller fue redactado antes de cargar `Evaluaciones.xlsx` y de construir el motor Nine Box v2 (`src/lib/nine-box/engine.ts`). La propuesta metodológica actual en `borrador` vive en `propuesta_competencias_y_config_da.md` (y en `supabase/migrations/nine_box_seed_borrador_da.sql`, versión `v2` de `COUNTER_A_ENCARGADO`, aún **no** `validado`).
>
> **3 diferencias abiertas a resolver por D&A antes de validar `v2`:**
> 1. **Rol de `EVA-001` (Potencial):** este taller sugería `Jefe Zonal / Evaluador D&A`; el banco real y la app vigente asignan `EVA-001` como autoevaluación del `postulante` (y `EVA-004` / `EVA-007` como entrevistas de D&A).
> 2. **Formato y candado de `EVA-005` (Conocimientos operativos):** este taller lo describía como prueba objetiva con nota mínima `70%` / `75%` en `Ready Now`; el banco real tiene 5 ítems en escala de dominio (`1–3`) aplicados por `evaluador`, sin clave única correcta ni dimensión cargada en el Excel origen.
> 3. **Cortes Nine Box y `Ready Now`:** este taller proponía cortes `60% / 80%` y `Ready Now` `80 / 80 / 75`; el borrador calibrado `v2` propone cortes `49% / 74%` (`bajo_max = 49`, `medio_max = 74`) y `Ready Now` `75 / 75 / 70` (en escala normalizada).

**Objetivo del taller:** definir las reglas de elegibilidad, evaluación, calibración y confidencialidad con **Desarrollo y Aprendizaje (D&A)** antes de construir el modelo de dominio (Etapa 1) y el motor de cálculo (Etapa 2).

Cada punto incluye una **propuesta sugerida** para acelerar la sesión: D&A solo debe confirmar o ajustar los valores.

---

## 1. Requisitos de elegibilidad del Counter
- **Pregunta:** ¿qué condiciones mínimas debe cumplir un Counter para postular a una convocatoria de Encargado de Agencia?
- **Propuesta sugerida para validar:**
  - Puesto actual activo en padrón: `Counter` (o variantes aprobadas).
  - Antigüedad mínima en el puesto: `6` o `12` meses.
  - Última evaluación de desempeño vigente ≥ `80%` (o calificación "Esperado / Sobresaliente").
  - Sin sanciones disciplinarias graves vigentes en los últimos `6` meses.
- **Decisión D&A:**
  - Antigüedad mínima: `________`
  - Desempeño previo mínimo: `________`
  - Restricciones adicionales (sanciones / ausentismo / traslado): `________`

---

## 2. Perfil de competencias del Encargado de Agencia
- **Pregunta:** ¿qué competencias componen el perfil objetivo del Encargado de Agencia y cuál es el nivel esperado en cada una (ej. escala 1 a 4 o 1 a 5)?
- **Propuesta sugerida (ejemplo base a ajustar):**
  1. Liderazgo y gestión de equipo de agencia — Nivel esperado: `4/5`
  2. Gestión comercial y experiencia de cliente — Nivel esperado: `4/5`
  3. Control operativo, caja y cuadre — Nivel esperado: `4/5`
  4. Cumplimiento de políticas y prevención de riesgos — Nivel esperado: `4/5`
  5. Resolución de problemas e incidencias en agencia — Nivel esperado: `3.5/5`
- **Decisión D&A:**
  - Escala oficial (`1–4` / `1–5` / `0–100%`): `________`
  - Lista definitiva de competencias y nivel esperado: `________`

---

## 3. Actores y formato de cada instrumento (`EVA-001` a `EVA-006`)
- **Pregunta:** ¿quién responde cada instrumento, con qué escala y en qué momento del proceso?
- **Propuesta sugerida para validar:**

| Código | Instrumento | Finalidad | ¿Quién responde? | Escala |
|---|---|---|---|---|
| `EVA-001` | Evaluación de Potencial | Destino | Jefe Zonal / Evaluador D&A | `________` |
| `EVA-002` | Identificación de Barreras | Actual | Counter (autoevaluación) + D&A | `________` |
| `EVA-003` | Evaluación de Comportamientos | Actual | Encargado actual / Jefe directo | `________` |
| `EVA-004` | Evaluación de Competencias | Destino | Jefe Zonal + D&A (assessment) | `________` |
| `EVA-005` | Conocimiento Técnico Operativo | Destino | Counter (prueba objetiva) | `________` |
| `EVA-006` | Evaluación de Desempeño | Actual | Jefe directo / KPIs de agencia | `________` |

- **Plazo estándar (SLA)** para completar evaluaciones asignadas: `____` días calendario.

---

## 4. Ponderaciones por instrumento
- **Pregunta:** ¿cuánto pesa cada instrumento en el cálculo de **Potencial**, **Desempeño** y **Aptitud Técnica**?
- **Propuesta sugerida:**
  - Eje **Potencial**: `EVA-001` (`60%`) + `EVA-004` (`40%`) = `100%`
  - Eje **Desempeño**: `EVA-006` (`70%`) + `EVA-003` (`30%`) = `100%`
  - Requisito habilitante técnico (`EVA-005`): nota mínima aprobatoria `70%` (o ponderado).
  - `EVA-002` (Barreras): informativo / alerta cualitativa para el PDI (no resta puntaje o sí resta: definir).
- **Decisión D&A:** `________`

---

## 5. Reglas de la matriz Nine Box (3×3)
- **Pregunta:** ¿cuáles son los puntos de corte Bajo / Medio / Alto en cada eje y el nombre oficial de los 9 cuadrantes?
- **Propuesta sugerida:**
  - **Cortes estándar:** Bajo `< 60%` · Medio `60% – 79.9%` · Alto `>= 80%`.
  - **Cuadrantes clave:** definir nombres oficiales para los 9 cuadrantes (especialmente cuáles califican como "Talento Clave" en los KPIs).
- **Decisión D&A:**
  - Corte Bajo / Medio / Alto en Potencial: `________`
  - Corte Bajo / Medio / Alto en Desempeño: `________`
  - Nombres oficiales de los 9 cuadrantes: `________`

---

## 6. Reglas de Readiness y Brecha
- **Pregunta:** ¿cómo se clasifican automáticamente `Ready Now`, `Ready Soon`, `Ready Later`, `Not Ready` y la brecha (`sin_brecha`, `moderada`, `critica`)?
- **Propuesta sugerida:**
  - `Ready Now`: Potencial ≥ `80%`, Desempeño ≥ `80%`, `EVA-005` ≥ `75%` y sin brechas críticas.
  - `Ready Soon` (3–6 meses): cumple Desempeño y Potencial ≥ `70%`, brecha moderada cerrable con PDI.
  - `Ready Later` (6–12 meses): potencial en desarrollo, requiere PDI estructurado.
  - `Not Ready`: incumple piso de desempeño, prueba técnica o tiene brecha crítica en competencias core.
- **Decisión D&A:** `________`

---

## 7. Gobierno del Comité de Calibración
- **Pregunta:** ¿quiénes integran el comité, si puede ajustar manualmente el cuadrante o Readiness calculado y qué justificación exige?
- **Propuesta sugerida:**
  - Integrantes: Jefe de D&A, Gerencia de Operaciones / Jefe Zonal, RR. HH.
  - El sistema calcula el resultado base automáticamente; el comité puede ajustarlo en sesión **con comentario obligatorio de sustento** y quedando registro en historial de auditoría.
- **Decisión D&A:** `________`

---

## 8. Confidencialidad y visibilidad para el Counter
- **Pregunta:** ¿qué puede ver el Counter en su portal y en qué momento?
- **Propuesta sugerida:**
  - Durante evaluación: estado de su postulación y evaluaciones pendientes propias (`EVA-002`, `EVA-005`).
  - Post-comité: retroalimentación de brechas, Readiness y su PDI asignado (sin ver el puntaje crudo del Nine Box ni comparativas con otros candidatos).
- **Decisión D&A:** `________`

---

## 9. Origen y sincronización del Padrón RR. HH.
- **Pregunta:** ¿de qué sistema sale el padrón de Counters y agencias, y con qué frecuencia se actualiza?
- **Decisión D&A:**
  - Sistema origen (Excel / ERP / Planilla): `________`
  - Frecuencia de actualización (semanal / mensual / por convocatoria): `________`
  - Campos obligatorios por agencia (código, nombre, zona/región): `________`

---

## 10. Alcance inicial y piloto
- **Pregunta:** ¿cuántos Counters y agencias participarán en el primer despliegue?
- **Decisión D&A:**
  - Total aproximado de agencias y Counters a nivel nacional: `________`
  - Zonas o agencias seleccionadas para el piloto: `________`
  - Fecha objetivo de la primera convocatoria real: `________`
