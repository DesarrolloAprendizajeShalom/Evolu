import type {
  FormulaScoringMode,
  NivelSemaforo,
  ScoringControlResumen,
  ScoringGrupoResumen,
  ScoringItemAlerta,
  ScoringResult,
} from "./scoring";
import type { RolUsuario } from "../supabase/database.types";

/**
 * Contrato único del JSON almacenado en evaluaciones_asignaciones.resumen_scoring.
 * Consumido por EvaluationRunner, FichaTalentoDrawer y src/lib/nine-box/mapping.ts.
 */
export interface EvaluacionResumenScoring {
  formula: FormulaScoringMode;
  semaforo: NivelSemaforo;
  esLecturaRiesgo: boolean;
  control: ScoringControlResumen;
  porDimension: ScoringGrupoResumen[];
  porSubdimension: ScoringGrupoResumen[];
  itemsEnAlerta: ScoringItemAlerta[];
  rangoRealTotal: {
    minBase: number;
    maxBase: number;
    minConControl: number;
    maxConControl: number;
  };
}

export function construirResumenScoring(
  result: ScoringResult,
): EvaluacionResumenScoring {
  return {
    formula: result.formulaAplicada,
    semaforo: result.semaforo,
    esLecturaRiesgo: result.esLecturaRiesgo,
    control: result.control,
    porDimension: result.porDimension,
    porSubdimension: result.porSubdimension,
    itemsEnAlerta: result.itemsEnAlerta,
    rangoRealTotal: result.rangoRealTotal,
  };
}

export interface ControlResumenLectura {
  itemsTotal: number;
  itemsRespondidos: number;
  incluidoEnPuntajePrincipal: boolean;
  puntajeObtenido: number;
  minPosible: number;
  maxPosible: number;
  porcentajeBruto: number;
  porcentajeNormalizado: number;
}

/**
 * Extrae el resumen de ítems ES_CONTROL desde resumen_scoring.control
 * (contrato real escrito por evaluaciones/actions.ts).
 */
export function extractControlResumen(
  raw: Record<string, unknown> | EvaluacionResumenScoring | null | undefined,
): ControlResumenLectura | null {
  if (!raw || typeof raw !== "object") return null;
  const ctrl = (raw as { control?: Partial<ScoringControlResumen> | null })
    .control;
  if (!ctrl || typeof ctrl !== "object") return null;
  const itemsTotal = Number(ctrl.itemsTotal ?? 0);
  if (!Number.isFinite(itemsTotal) || itemsTotal <= 0) return null;
  return {
    itemsTotal,
    itemsRespondidos: Number(ctrl.itemsRespondidos ?? 0),
    incluidoEnPuntajePrincipal: Boolean(ctrl.incluidoEnPuntajePrincipal),
    puntajeObtenido: Number(ctrl.puntajeObtenido ?? 0),
    minPosible: Number(ctrl.minPosible ?? 0),
    maxPosible: Number(ctrl.maxPosible ?? 0),
    porcentajeBruto: Number(ctrl.porcentajeBruto ?? 0),
    porcentajeNormalizado: Number(ctrl.porcentajeNormalizado ?? 0),
  };
}

export function buildSubmitEvalResponseForRole(params: {
  rol: RolUsuario;
  instrumentoCodigo: string;
  porcentajeAplicado: number;
}): {
  ok: true;
  message: string;
  puntajeAplicado?: number;
} {
  if (params.rol === "postulante") {
    return {
      ok: true,
      message:
        "¡Evaluación registrada exitosamente! Gracias por completar tu participación.",
    };
  }
  return {
    ok: true,
    puntajeAplicado: params.porcentajeAplicado,
    message: `Evaluación ${params.instrumentoCodigo} registrada correctamente (${params.porcentajeAplicado}%).`,
  };
}
