import { CLAVE_KPI_EXTERNOS_EJE_X } from "@/lib/nine-box/constants";
import type {
  CortesEjeConfig,
  FormulaEscalaNineBox,
  NineBoxConfigInstrumentoMotor,
  NineBoxConfiguracionMotor,
  PoliticaDatosFaltantes,
  ReglasBrechaConfig,
  ReglasReadinessConfig,
  RolInstrumentoNineBox,
  TratamientoEva002,
} from "@/lib/nine-box/types";
import type {
  EstadoDefinicionNineBox,
  EvaluacionInstrumento,
  NineBoxConfigInstrumento,
  NineBoxConfiguracion,
  Readiness,
} from "@/lib/supabase/database.types";

export interface InstrumentoDraftRow {
  instrumento_id: string;
  codigo: string;
  nombre: string;
  es_lectura_riesgo: boolean;
  rol_en_modelo: RolInstrumentoNineBox;
  peso: string; // "" when NULL
  obligatorio_para_ubicar: boolean;
  notas: string;
}

export interface ReadinessDraftState {
  habilitado: boolean;
  readyNowPot: string;
  readyNowDes: string;
  readySoonPot: string;
  readySoonDes: string;
  readyLaterPot: string;
  readyLaterDes: string;
  instrumentosRequeridos: string[];
  minPorInstrumento: Record<string, string>;
  alertasCriticasBloquean: boolean;
  maxRiesgoBarreras: string;
  exigirEva002: boolean;
  readinessSiAlerta: Readiness;
}

export interface BrechaDraftState {
  habilitado: boolean;
  sinBrechaMax: string;
  moderadaMax: string;
}

export interface ConfigEditorDraft {
  configId: string;
  programaId: string;
  version: number;
  estado_definicion: EstadoDefinicionNineBox;
  formula_escala: FormulaEscalaNineBox | "";
  tratamiento_eva002: TratamientoEva002 | "";
  incluir_control_eva001: boolean;
  politica_datos_faltantes: PoliticaDatosFaltantes | "";
  min_completitud_eje_pct: string;
  peso_kpis_externos_eje_x: string;
  corteXBajo: string;
  corteXMedio: string;
  corteYBajo: string;
  corteYMedio: string;
  readiness: ReadinessDraftState;
  brecha: BrechaDraftState;
  notas_comite: string;
  instrumentos: InstrumentoDraftRow[];
}

export function parseOptionalNum(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : Number.NaN;
}

function numToInput(v: unknown): string {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

export function buildDraftFromConfig(
  cfg: NineBoxConfiguracion,
  allInstrumentos: EvaluacionInstrumento[],
  cfgInstrumentos: NineBoxConfigInstrumento[],
): ConfigEditorDraft {
  const ciMap = new Map<string, NineBoxConfigInstrumento>();
  for (const ci of cfgInstrumentos) {
    if (ci.configuracion_id === cfg.id) {
      ciMap.set(ci.instrumento_id, ci);
    }
  }

  const pesosX = (cfg.pesos_eje_x ?? {}) as Record<string, unknown>;
  const pesosY = (cfg.pesos_eje_y ?? {}) as Record<string, unknown>;

  const instrumentos: InstrumentoDraftRow[] = allInstrumentos.map((inst) => {
    const ci = ciMap.get(inst.id);
    const rol: RolInstrumentoNineBox = ci?.rol_en_modelo ?? "excluido";
    const codigo = inst.codigo.toUpperCase();
    const rawPeso =
      ci?.peso !== null && ci?.peso !== undefined
        ? ci.peso
        : rol === "eje_x"
          ? pesosX[codigo]
          : rol === "eje_y"
            ? pesosY[codigo]
            : null;
    return {
      instrumento_id: inst.id,
      codigo: inst.codigo,
      nombre: inst.nombre,
      es_lectura_riesgo: Boolean(inst.es_lectura_riesgo),
      rol_en_modelo: rol,
      peso: numToInput(rawPeso),
      obligatorio_para_ubicar: Boolean(ci?.obligatorio_para_ubicar),
      notas: ci?.notas ?? "",
    };
  });

  const cx = (cfg.cortes_eje_x ?? null) as Partial<CortesEjeConfig> | null;
  const cy = (cfg.cortes_eje_y ?? null) as Partial<CortesEjeConfig> | null;
  const rr = (cfg.reglas_readiness ?? null) as Partial<ReglasReadinessConfig> | null;
  const rb = (cfg.reglas_brecha ?? null) as Partial<ReglasBrechaConfig> | null;

  const minPorInstStr: Record<string, string> = {};
  if (rr?.min_por_instrumento_ready_now) {
    for (const [k, v] of Object.entries(rr.min_por_instrumento_ready_now)) {
      minPorInstStr[k] = numToInput(v);
    }
  }

  return {
    configId: cfg.id,
    programaId: cfg.programa_id,
    version: cfg.version,
    estado_definicion: cfg.estado_definicion,
    formula_escala: cfg.formula_escala ?? "",
    tratamiento_eva002: cfg.tratamiento_eva002 ?? "",
    incluir_control_eva001: Boolean(cfg.incluir_control_eva001),
    politica_datos_faltantes: cfg.politica_datos_faltantes ?? "",
    min_completitud_eje_pct: numToInput(cfg.min_completitud_eje_pct),
    peso_kpis_externos_eje_x: numToInput(pesosX[CLAVE_KPI_EXTERNOS_EJE_X]),
    corteXBajo: numToInput(cx?.bajo_max),
    corteXMedio: numToInput(cx?.medio_max),
    corteYBajo: numToInput(cy?.bajo_max),
    corteYMedio: numToInput(cy?.medio_max),
    readiness: {
      habilitado: rr !== null,
      readyNowPot: numToInput(rr?.ready_now?.potencial_min),
      readyNowDes: numToInput(rr?.ready_now?.desempeno_min),
      readySoonPot: numToInput(rr?.ready_soon?.potencial_min),
      readySoonDes: numToInput(rr?.ready_soon?.desempeno_min),
      readyLaterPot: numToInput(rr?.ready_later?.potencial_min),
      readyLaterDes: numToInput(rr?.ready_later?.desempeno_min),
      instrumentosRequeridos: rr?.instrumentos_requeridos_ready_now ?? [],
      minPorInstrumento: minPorInstStr,
      alertasCriticasBloquean: rr?.alertas_criticas_bloquean_ready_now !== false,
      maxRiesgoBarreras: numToInput(rr?.max_riesgo_barreras_ready_now),
      exigirEva002: Boolean(rr?.exigir_eva002_para_ready_now),
      readinessSiAlerta: rr?.readiness_si_alerta_critica ?? "not_ready",
    },
    brecha: {
      habilitado: rb !== null,
      sinBrechaMax: numToInput(rb?.sin_brecha_max_pct),
      moderadaMax: numToInput(rb?.moderada_max_pct),
    },
    notas_comite: cfg.notas_comite ?? "",
    instrumentos,
  };
}

export function buildCortesPayload(
  bajo: string,
  medio: string,
): CortesEjeConfig | null {
  const b = parseOptionalNum(bajo);
  const m = parseOptionalNum(medio);
  if (b === null && m === null) return null;
  return {
    bajo_max: b === null ? Number.NaN : b,
    medio_max: m === null ? Number.NaN : m,
  };
}

export function buildReadinessPayload(
  r: ReadinessDraftState,
): ReglasReadinessConfig | null {
  if (!r.habilitado) return null;
  const rnPot = parseOptionalNum(r.readyNowPot);
  const rnDes = parseOptionalNum(r.readyNowDes);
  const rsPot = parseOptionalNum(r.readySoonPot);
  const rsDes = parseOptionalNum(r.readySoonDes);
  const rlPot = parseOptionalNum(r.readyLaterPot);
  const rlDes = parseOptionalNum(r.readyLaterDes);

  const minPorInst: Record<string, number> = {};
  for (const [k, v] of Object.entries(r.minPorInstrumento)) {
    const parsed = parseOptionalNum(v);
    if (parsed !== null) minPorInst[k] = parsed;
  }

  return {
    ready_now: {
      potencial_min: rnPot === null ? Number.NaN : rnPot,
      desempeno_min: rnDes === null ? Number.NaN : rnDes,
    },
    ready_soon:
      rsPot !== null || rsDes !== null
        ? {
            potencial_min: rsPot === null ? Number.NaN : rsPot,
            desempeno_min: rsDes === null ? Number.NaN : rsDes,
          }
        : null,
    ready_later:
      rlPot !== null || rlDes !== null
        ? {
            potencial_min: rlPot === null ? Number.NaN : rlPot,
            desempeno_min: rlDes === null ? Number.NaN : rlDes,
          }
        : null,
    instrumentos_requeridos_ready_now: r.instrumentosRequeridos,
    min_por_instrumento_ready_now: minPorInst,
    alertas_criticas_bloquean_ready_now: r.alertasCriticasBloquean,
    max_riesgo_barreras_ready_now: parseOptionalNum(r.maxRiesgoBarreras),
    exigir_eva002_para_ready_now: r.exigirEva002,
    readiness_si_alerta_critica: r.readinessSiAlerta,
  };
}

export function buildBrechaPayload(
  b: BrechaDraftState,
): ReglasBrechaConfig | null {
  if (!b.habilitado) return null;
  const s = parseOptionalNum(b.sinBrechaMax);
  const m = parseOptionalNum(b.moderadaMax);
  return {
    sin_brecha_max_pct: s === null ? Number.NaN : s,
    moderada_max_pct: m === null ? Number.NaN : m,
  };
}

export function draftToMotorConfig(draft: ConfigEditorDraft): {
  config: NineBoxConfiguracionMotor;
  instrumentosConfig: NineBoxConfigInstrumentoMotor[];
} {
  const pesosX: Record<string, number> = {};
  const pesosY: Record<string, number> = {};
  const instrumentosConfig: NineBoxConfigInstrumentoMotor[] = [];

  for (const row of draft.instrumentos) {
    const peso = parseOptionalNum(row.peso);
    const validPeso = peso !== null && Number.isFinite(peso) && peso >= 0 ? peso : null;
    if (row.rol_en_modelo === "eje_x" && validPeso !== null) {
      pesosX[row.codigo.toUpperCase()] = validPeso;
    }
    if (row.rol_en_modelo === "eje_y" && validPeso !== null) {
      pesosY[row.codigo.toUpperCase()] = validPeso;
    }
    instrumentosConfig.push({
      instrumento_id: row.instrumento_id,
      codigo: row.codigo,
      rol_en_modelo: row.rol_en_modelo,
      peso: validPeso,
      obligatorio_para_ubicar: row.obligatorio_para_ubicar,
    });
  }

  const wKpi = parseOptionalNum(draft.peso_kpis_externos_eje_x);
  if (wKpi !== null && Number.isFinite(wKpi) && wKpi > 0) {
    pesosX[CLAVE_KPI_EXTERNOS_EJE_X] = wKpi;
  }

  const cortesX = buildCortesPayload(draft.corteXBajo, draft.corteXMedio);
  const cortesY = buildCortesPayload(draft.corteYBajo, draft.corteYMedio);
  const validCortesX =
    cortesX && Number.isFinite(cortesX.bajo_max) && Number.isFinite(cortesX.medio_max)
      ? cortesX
      : null;
  const validCortesY =
    cortesY && Number.isFinite(cortesY.bajo_max) && Number.isFinite(cortesY.medio_max)
      ? cortesY
      : null;

  const minComp = parseOptionalNum(draft.min_completitud_eje_pct);

  return {
    config: {
      id: draft.configId,
      programa_id: draft.programaId,
      version: draft.version,
      estado_definicion: draft.estado_definicion,
      formula_escala: draft.formula_escala || null,
      tratamiento_eva002: draft.tratamiento_eva002 || null,
      incluir_control_eva001: draft.incluir_control_eva001,
      politica_datos_faltantes: draft.politica_datos_faltantes || null,
      min_completitud_eje_pct:
        minComp !== null && Number.isFinite(minComp) ? minComp : null,
      pesos_eje_x: Object.keys(pesosX).length > 0 ? pesosX : null,
      pesos_eje_y: Object.keys(pesosY).length > 0 ? pesosY : null,
      cortes_eje_x: validCortesX,
      cortes_eje_y: validCortesY,
      reglas_readiness: buildReadinessPayload(draft.readiness),
      reglas_brecha: buildBrechaPayload(draft.brecha),
    },
    instrumentosConfig,
  };
}

export const ESTADO_CONFIG_BADGE: Record<
  EstadoDefinicionNineBox,
  { label: string; className: string }
> = {
  pendiente_definicion: {
    label: "PENDIENTE DE DEFINICIÓN",
    className: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  borrador: {
    label: "BORRADOR",
    className: "bg-slate-100 text-[#3F3F3F] ring-slate-200",
  },
  validado: {
    label: "VALIDADO",
    className: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  },
  archivado: {
    label: "ARCHIVADO",
    className: "bg-slate-100 text-[#3F3F3F]/65 ring-slate-200",
  },
};
