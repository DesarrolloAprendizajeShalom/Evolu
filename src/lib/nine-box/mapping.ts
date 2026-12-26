import type {
  ControlItemInput,
  DimensionResultadoInput,
  ItemAlertaCriticaInput,
  ResultadoInstrumentoInput,
} from "./types";
import type { EvaluacionResumenScoring } from "../evaluaciones/types";

function toFiniteOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function splitSubdimKey(clave: string): { dimKey: string | null; subKey: string | null } {
  const parts = String(clave ?? "").split("::");
  const dimRaw = (parts[0] ?? "").trim();
  const subRaw = (parts[1] ?? "").trim();
  return {
    dimKey: dimRaw && dimRaw !== "SIN DIMENSION" ? dimRaw : null,
    subKey: subRaw || null,
  };
}

function splitSubdimLabel(etiqueta: string): { dimLabel: string | null; subLabel: string | null } {
  const parts = String(etiqueta ?? "").split(" · ");
  const dim = (parts[0] ?? "").trim();
  const sub = parts.slice(1).join(" · ").trim();
  return {
    dimLabel: dim && dim !== "Sin dimensión" ? dim : null,
    subLabel: sub || null,
  };
}

export interface AsignacionParaMapping {
  instrumento_id: string | unknown;
  puntaje_bruto_obtenido?: number | string | null;
  min_posible?: number | string | null;
  max_posible?: number | string | null;
  puntaje_bruto_pct?: number | string | null;
  puntaje_normalizado_pct?: number | string | null;
  puntaje_riesgo_pct?: number | string | null;
  puntaje_favorable_pct?: number | string | null;
  tiene_alerta_critica?: boolean | null;
  resumen_scoring?: EvaluacionResumenScoring | Record<string, unknown> | null;
}

/**
 * Mapea una fila completada de evaluaciones_asignaciones (junto con su
 * resumen_scoring producido por scoring.ts) al contrato ResultadoInstrumentoInput
 * que consume el motor Nine Box v2 (engine.ts).
 *
 * - Usa porSubdimension cuando una dimensión tiene subdimensiones (evita doble
 *   conteo con porDimension y habilita mapeos precisos como EVA-003).
 * - Normaliza "SIN DIMENSION" -> null para compatibilidad directa con EVA-005.
 * - Expone control_items (ES_CONTROL) y items_en_alerta por separado.
 * - En instrumentos de riesgo (EVA-002), deriva riesgo bruto y normalizado
 *   directamente de puntaje_bruto_pct / puntaje_normalizado_pct sin fallback a
 *   puntaje_porcentaje ni re-inversión.
 */
export function mapearAsignacionAResultadoInput(
  asig: AsignacionParaMapping,
  meta: { codigo: string; es_lectura_riesgo: boolean },
): ResultadoInstrumentoInput {
  const resumen = (asig.resumen_scoring ?? null) as Partial<EvaluacionResumenScoring> | null;

  const subDimsRaw = Array.isArray(resumen?.porSubdimension)
    ? resumen!.porSubdimension
    : [];
  const dimsRaw = Array.isArray(resumen?.porDimension)
    ? resumen!.porDimension
    : [];

  const dimsConSubdimension = new Set<string>();
  const dimensiones: DimensionResultadoInput[] = [];

  for (const s of subDimsRaw) {
    const { dimKey, subKey } = splitSubdimKey(s.clave);
    const { dimLabel, subLabel } = splitSubdimLabel(s.etiqueta);
    if (dimKey) dimsConSubdimension.add(dimKey);
    dimensiones.push({
      dimension: dimLabel,
      dimension_normalizada: dimKey,
      subdimension: subLabel,
      subdimension_normalizada: subKey,
      puntaje_obtenido: toFiniteOrNull(s.puntajeObtenido),
      min_posible: toFiniteOrNull(s.minPosible),
      max_posible: toFiniteOrNull(s.maxPosible),
      puntaje_bruto_pct: toFiniteOrNull(s.porcentajeBruto),
      puntaje_normalizado_pct: toFiniteOrNull(s.porcentajeNormalizado),
      puntaje_riesgo_pct: toFiniteOrNull(s.porcentajeRiesgo),
      puntaje_favorable_pct: toFiniteOrNull(s.porcentajeFavorable),
      es_control: false,
    });
  }

  for (const d of dimsRaw) {
    const dimKey =
      String(d.clave ?? "").trim() && String(d.clave).trim() !== "SIN DIMENSION"
        ? String(d.clave).trim()
        : null;
    if (dimKey && dimsConSubdimension.has(dimKey)) {
      continue;
    }
    const dimLabel =
      String(d.etiqueta ?? "").trim() &&
      String(d.etiqueta).trim() !== "Sin dimensión"
        ? String(d.etiqueta).trim()
        : null;
    dimensiones.push({
      dimension: dimLabel,
      dimension_normalizada: dimKey,
      subdimension: null,
      subdimension_normalizada: null,
      puntaje_obtenido: toFiniteOrNull(d.puntajeObtenido),
      min_posible: toFiniteOrNull(d.minPosible),
      max_posible: toFiniteOrNull(d.maxPosible),
      puntaje_bruto_pct: toFiniteOrNull(d.porcentajeBruto),
      puntaje_normalizado_pct: toFiniteOrNull(d.porcentajeNormalizado),
      puntaje_riesgo_pct: toFiniteOrNull(d.porcentajeRiesgo),
      puntaje_favorable_pct: toFiniteOrNull(d.porcentajeFavorable),
      es_control: false,
    });
  }

  const controlItemsRaw = Array.isArray(resumen?.control?.items)
    ? resumen!.control.items
    : [];
  const controlItems: ControlItemInput[] = controlItemsRaw
    .filter((item) => toFiniteOrNull(item.puntaje) !== null)
    .map((item) => ({
      id_pregunta: String(item.idPregunta),
      puntaje: Number(item.puntaje),
      min_pregunta: Number(item.minPregunta),
      max_pregunta: Number(item.maxPregunta),
    }));

  const alertasRaw = Array.isArray(resumen?.itemsEnAlerta)
    ? resumen!.itemsEnAlerta
    : [];
  const itemsEnAlerta: ItemAlertaCriticaInput[] = alertasRaw.map((item) => ({
    id_pregunta: String(item.idPregunta),
    puntaje: Number(item.puntaje),
    umbral_critico: Number(item.umbralAplicado),
    es_critica: true,
  }));

  const brutoPct = toFiniteOrNull(asig.puntaje_bruto_pct);
  const normPct = toFiniteOrNull(asig.puntaje_normalizado_pct);
  const riesgoPct = toFiniteOrNull(asig.puntaje_riesgo_pct);
  const favPct = toFiniteOrNull(asig.puntaje_favorable_pct);

  return {
    instrumento_id: String(asig.instrumento_id),
    codigo: meta.codigo,
    es_lectura_riesgo: meta.es_lectura_riesgo,
    estado: "completada",
    puntaje_obtenido: toFiniteOrNull(asig.puntaje_bruto_obtenido),
    min_posible: toFiniteOrNull(asig.min_posible),
    max_posible: toFiniteOrNull(asig.max_posible),
    puntaje_bruto_pct: brutoPct,
    puntaje_normalizado_pct: normPct,
    puntaje_riesgo_pct: meta.es_lectura_riesgo ? riesgoPct : null,
    puntaje_riesgo_bruto_pct: meta.es_lectura_riesgo ? brutoPct : null,
    puntaje_riesgo_normalizado_pct: meta.es_lectura_riesgo ? normPct : null,
    puntaje_favorable_pct: meta.es_lectura_riesgo ? favPct : null,
    control_items: controlItems,
    tiene_alerta_critica: Boolean(asig.tiene_alerta_critica) || itemsEnAlerta.length > 0,
    items_en_alerta: itemsEnAlerta,
    dimensiones,
  };
}
