export type FormulaScoring = "bruto" | "normalizado";
export type OrdenRubrica = "puntaje_asc" | "orden_excel";

export interface SemaforoNormalConfig {
  verde_min: number;
  ambar_min: number;
}

export interface SemaforoRiesgoConfig {
  verde_max: number;
  ambar_max: number;
}

export interface ReglasCalificacionConfig {
  formula: FormulaScoring;
  incluir_control_eva001: boolean;
  orden_rubrica: OrdenRubrica;
  semaforo_normal: SemaforoNormalConfig;
  semaforo_riesgo_eva002: SemaforoRiesgoConfig;
  alerta_critica_por_instrumento: Record<string, number | null>;
}

export interface PlazosYAlertasConfig {
  dias_respuesta_default: number;
  alerta_solicitud_horas: number;
  alerta_vencimiento_dias: number;
}

export interface PesosEvaluacionesConfig {
  potencial: Record<string, number>;
  desempeno: Record<string, number>;
}

export interface CortesNineBoxConfig {
  potencial: { bajo_max: number; medio_max: number };
  desempeno: { bajo_max: number; medio_max: number };
}

export interface UmbralesReadinessConfig {
  ready_now: { potencial_min: number; desempeno_min: number; eva_005_min: number };
  ready_soon: { potencial_min: number; desempeno_min: number };
  ready_later: { potencial_min: number; desempeno_min: number };
}

export interface UmbralesBrechaConfig {
  sin_brecha_min: number;
  moderada_min: number;
}

export const DEFAULT_REGLAS_CALIFICACION: ReglasCalificacionConfig = {
  formula: "normalizado",
  incluir_control_eva001: false,
  orden_rubrica: "puntaje_asc",
  semaforo_normal: { verde_min: 80, ambar_min: 60 },
  semaforo_riesgo_eva002: { verde_max: 35, ambar_max: 60 },
  alerta_critica_por_instrumento: {
    "EVA-003": 0,
    "EVA-004": 0,
    "EVA-006": 1,
    "EVA-007": 0,
  },
};

export const DEFAULT_PLAZOS_Y_ALERTAS: PlazosYAlertasConfig = {
  dias_respuesta_default: 7,
  alerta_solicitud_horas: 48,
  alerta_vencimiento_dias: 2,
};

export const DEFAULT_PESOS_EVALUACIONES: PesosEvaluacionesConfig = {
  potencial: { "EVA-001": 0.4, "EVA-004": 0.4, "EVA-003": 0.2 },
  desempeno: { "EVA-006": 0.7, "EVA-005": 0.3 },
};

export const DEFAULT_CORTES_NINE_BOX: CortesNineBoxConfig = {
  potencial: { bajo_max: 59.99, medio_max: 79.99 },
  desempeno: { bajo_max: 59.99, medio_max: 79.99 },
};

export const DEFAULT_UMBRALES_READINESS: UmbralesReadinessConfig = {
  ready_now: { potencial_min: 80, desempeno_min: 80, eva_005_min: 75 },
  ready_soon: { potencial_min: 70, desempeno_min: 70 },
  ready_later: { potencial_min: 60, desempeno_min: 60 },
};

export const DEFAULT_UMBRALES_BRECHA: UmbralesBrechaConfig = {
  sin_brecha_min: 80,
  moderada_min: 60,
};

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asFiniteNumber(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function parseReglasCalificacion(
  raw: unknown,
): ReglasCalificacionConfig {
  const obj = asObject(raw);
  const semaforoNormalObj = asObject(obj.semaforo_normal);
  const semaforoRiesgoObj = asObject(obj.semaforo_riesgo_eva002);
  const alertasRaw = asObject(obj.alerta_critica_por_instrumento);

  const alertaCriticaPorInstrumento: Record<string, number | null> = {
    ...DEFAULT_REGLAS_CALIFICACION.alerta_critica_por_instrumento,
  };
  for (const [k, v] of Object.entries(alertasRaw)) {
    if (v === null || v === "") {
      alertaCriticaPorInstrumento[k] = null;
    } else {
      const n = Number(v);
      if (Number.isFinite(n)) {
        alertaCriticaPorInstrumento[k] = n;
      }
    }
  }

  return {
    formula: obj.formula === "bruto" ? "bruto" : "normalizado",
    incluir_control_eva001: Boolean(obj.incluir_control_eva001),
    orden_rubrica:
      obj.orden_rubrica === "orden_excel" ? "orden_excel" : "puntaje_asc",
    semaforo_normal: {
      verde_min: asFiniteNumber(
        semaforoNormalObj.verde_min,
        DEFAULT_REGLAS_CALIFICACION.semaforo_normal.verde_min,
      ),
      ambar_min: asFiniteNumber(
        semaforoNormalObj.ambar_min,
        DEFAULT_REGLAS_CALIFICACION.semaforo_normal.ambar_min,
      ),
    },
    semaforo_riesgo_eva002: {
      verde_max: asFiniteNumber(
        semaforoRiesgoObj.verde_max,
        DEFAULT_REGLAS_CALIFICACION.semaforo_riesgo_eva002.verde_max,
      ),
      ambar_max: asFiniteNumber(
        semaforoRiesgoObj.ambar_max,
        DEFAULT_REGLAS_CALIFICACION.semaforo_riesgo_eva002.ambar_max,
      ),
    },
    alerta_critica_por_instrumento: alertaCriticaPorInstrumento,
  };
}

export function parsePlazosYAlertas(raw: unknown): PlazosYAlertasConfig {
  const obj = asObject(raw);
  return {
    dias_respuesta_default: Math.max(
      1,
      Math.round(
        asFiniteNumber(
          obj.dias_respuesta_default,
          DEFAULT_PLAZOS_Y_ALERTAS.dias_respuesta_default,
        ),
      ),
    ),
    alerta_solicitud_horas: Math.max(
      1,
      Math.round(
        asFiniteNumber(
          obj.alerta_solicitud_horas,
          DEFAULT_PLAZOS_Y_ALERTAS.alerta_solicitud_horas,
        ),
      ),
    ),
    alerta_vencimiento_dias: Math.max(
      0,
      Math.round(
        asFiniteNumber(
          obj.alerta_vencimiento_dias,
          DEFAULT_PLAZOS_Y_ALERTAS.alerta_vencimiento_dias,
        ),
      ),
    ),
  };
}

export function parsePesosEvaluaciones(raw: unknown): PesosEvaluacionesConfig {
  const obj = asObject(raw);
  const parseBucket = (
    bucketRaw: unknown,
    fallback: Record<string, number>,
  ): Record<string, number> => {
    const bucketObj = asObject(bucketRaw);
    const entries = Object.entries(bucketObj).filter(([, v]) =>
      Number.isFinite(Number(v)),
    );
    if (entries.length === 0) return { ...fallback };
    return Object.fromEntries(entries.map(([k, v]) => [k, Number(v)]));
  };

  return {
    potencial: parseBucket(obj.potencial, DEFAULT_PESOS_EVALUACIONES.potencial),
    desempeno: parseBucket(obj.desempeno, DEFAULT_PESOS_EVALUACIONES.desempeno),
  };
}

export function parseCortesNineBox(raw: unknown): CortesNineBoxConfig {
  const obj = asObject(raw);
  const pot = asObject(obj.potencial);
  const des = asObject(obj.desempeno);
  return {
    potencial: {
      bajo_max: asFiniteNumber(
        pot.bajo_max,
        DEFAULT_CORTES_NINE_BOX.potencial.bajo_max,
      ),
      medio_max: asFiniteNumber(
        pot.medio_max,
        DEFAULT_CORTES_NINE_BOX.potencial.medio_max,
      ),
    },
    desempeno: {
      bajo_max: asFiniteNumber(
        des.bajo_max,
        DEFAULT_CORTES_NINE_BOX.desempeno.bajo_max,
      ),
      medio_max: asFiniteNumber(
        des.medio_max,
        DEFAULT_CORTES_NINE_BOX.desempeno.medio_max,
      ),
    },
  };
}

export function parseUmbralesReadiness(raw: unknown): UmbralesReadinessConfig {
  const obj = asObject(raw);
  const now = asObject(obj.ready_now);
  const soon = asObject(obj.ready_soon);
  const later = asObject(obj.ready_later);
  return {
    ready_now: {
      potencial_min: asFiniteNumber(
        now.potencial_min,
        DEFAULT_UMBRALES_READINESS.ready_now.potencial_min,
      ),
      desempeno_min: asFiniteNumber(
        now.desempeno_min,
        DEFAULT_UMBRALES_READINESS.ready_now.desempeno_min,
      ),
      eva_005_min: asFiniteNumber(
        now.eva_005_min,
        DEFAULT_UMBRALES_READINESS.ready_now.eva_005_min,
      ),
    },
    ready_soon: {
      potencial_min: asFiniteNumber(
        soon.potencial_min,
        DEFAULT_UMBRALES_READINESS.ready_soon.potencial_min,
      ),
      desempeno_min: asFiniteNumber(
        soon.desempeno_min,
        DEFAULT_UMBRALES_READINESS.ready_soon.desempeno_min,
      ),
    },
    ready_later: {
      potencial_min: asFiniteNumber(
        later.potencial_min,
        DEFAULT_UMBRALES_READINESS.ready_later.potencial_min,
      ),
      desempeno_min: asFiniteNumber(
        later.desempeno_min,
        DEFAULT_UMBRALES_READINESS.ready_later.desempeno_min,
      ),
    },
  };
}

export function parseUmbralesBrecha(raw: unknown): UmbralesBrechaConfig {
  const obj = asObject(raw);
  return {
    sin_brecha_min: asFiniteNumber(
      obj.sin_brecha_min,
      DEFAULT_UMBRALES_BRECHA.sin_brecha_min,
    ),
    moderada_min: asFiniteNumber(
      obj.moderada_min,
      DEFAULT_UMBRALES_BRECHA.moderada_min,
    ),
  };
}
