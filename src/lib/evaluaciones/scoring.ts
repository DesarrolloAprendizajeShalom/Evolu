/**
 * Motor puro de calificación de evaluaciones EVOLU (zero-DB, zero-React).
 *
 * REGLAS CRÍTICAS IMPLEMENTADAS:
 * 1. Nunca asume escala fija 1–5: minPregunta y maxPregunta salen dinámicamente
 *    de las alternativas activas de cada pregunta.
 * 2. Usa LITERALMENTE opcionSeleccionada.puntaje (NUNCA vuelve a invertir
 *    ítems con DIRECCION_ITEM = 'INVERSA' en EVA-002).
 * 3. Separa los ítems ES_CONTROL (ej. POT-026..POT-030 en EVA-001) del puntaje
 *    principal salvo que config.incluirControl sea true; siempre devuelve su
 *    resumen aparte.
 * 4. Calcula y expone porcentajeBruto y porcentajeNormalizado (0–100%), y
 *    selecciona cuál rige según config.formula ('bruto' | 'normalizado').
 * 5. En instrumentos de lectura de riesgo (EVA-002), expone porcentajeRiesgo y
 *    porcentajeFavorable = 100 - porcentajeRiesgo, aplicando semáforo inverso.
 * 6. Evalúa alerta crítica por instrumento:
 *    puntaje <= (umbralInstrumento ?? minPregunta).
 */

export type EstadoItemScoring = "ACTIVA" | "INACTIVA";
export type DireccionItemScoring = "DIRECTA" | "INVERSA" | "N/A";
export type NivelSemaforo = "verde" | "ambar" | "rojo";
export type FormulaScoringMode = "bruto" | "normalizado";
export type OrdenRubricaMode = "puntaje_asc" | "orden_excel";

export interface ScoringAlternativa {
  idAlternativa: string;
  idPregunta: string;
  orden: number;
  alternativa: string;
  puntaje: number;
  estado?: EstadoItemScoring;
}

export interface ScoringPregunta {
  idPregunta: string;
  idEvaluacion: string;
  orden?: number | null;
  dimension?: string | null;
  dimensionNormalizada?: string | null;
  subdimension?: string | null;
  pregunta: string;
  esCritica: boolean;
  esControl: boolean;
  estado?: EstadoItemScoring;
  direccionItem?: DireccionItemScoring;
  alternativas: ScoringAlternativa[];
}

export interface ScoringInstrumentoMeta {
  codigo: string;
  nombre?: string;
  esLecturaRiesgo?: boolean;
  alertaCriticaUmbral?: number | null;
}

export interface ScoringConfigInput {
  formula: FormulaScoringMode;
  incluirControl?: boolean;
  semaforoNormal: { verdeMin: number; ambarMin: number };
  semaforoRiesgo: { verdeMax: number; ambarMax: number };
  alertaCriticaPorInstrumento?: Record<string, number | null>;
}

export interface ScoringRespuestaItem {
  idPregunta: string;
  idAlternativa: string;
  notasEvidencia?: string | null;
}

export interface ScoringItemAlerta {
  idPregunta: string;
  dimension: string;
  subdimension: string | null;
  pregunta: string;
  puntaje: number;
  umbralAplicado: number;
  minPregunta: number;
  maxPregunta: number;
  alternativa: string;
}

export interface ScoringGrupoResumen {
  clave: string;
  etiqueta: string;
  itemsTotal: number;
  itemsRespondidos: number;
  puntajeObtenido: number;
  minPosible: number;
  maxPosible: number;
  porcentajeBruto: number;
  porcentajeNormalizado: number;
  porcentajeAplicado: number;
  porcentajeRiesgo: number | null;
  porcentajeFavorable: number | null;
  semaforo: NivelSemaforo;
  alertasCriticas: number;
}

export interface ScoringControlResumen {
  itemsTotal: number;
  itemsRespondidos: number;
  incluidoEnPuntajePrincipal: boolean;
  puntajeObtenido: number;
  minPosible: number;
  maxPosible: number;
  porcentajeBruto: number;
  porcentajeNormalizado: number;
  items: Array<{
    idPregunta: string;
    puntaje: number | null;
    minPregunta: number;
    maxPregunta: number;
    alternativa: string | null;
  }>;
}

export interface ScoringResult {
  instrumentoCodigo: string;
  formulaAplicada: FormulaScoringMode;
  esLecturaRiesgo: boolean;
  itemsPrincipalesTotal: number;
  itemsPrincipalesRespondidos: number;
  itemsFaltantes: string[];
  puntajeObtenido: number;
  minPosible: number;
  maxPosible: number;
  porcentajeBruto: number;
  porcentajeNormalizado: number;
  porcentajeAplicado: number;
  porcentajeRiesgo: number | null;
  porcentajeFavorable: number | null;
  semaforo: NivelSemaforo;
  tieneAlertaCritica: boolean;
  itemsEnAlerta: ScoringItemAlerta[];
  control: ScoringControlResumen;
  porDimension: ScoringGrupoResumen[];
  porSubdimension: ScoringGrupoResumen[];
  rangoRealTotal: {
    minBase: number;
    maxBase: number;
    minConControl: number;
    maxConControl: number;
  };
  detallesPorItem: Array<{
    idPregunta: string;
    idAlternativa: string;
    puntajeLiteral: number;
    minPregunta: number;
    maxPregunta: number;
    esCritica: boolean;
    esControl: boolean;
    esAlertaCritica: boolean;
    dimension: string;
    subdimension: string | null;
    direccionItem: DireccionItemScoring;
    notasEvidencia: string | null;
  }>;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return round2(Math.min(100, Math.max(0, value)));
}

function normalizeKey(value: string | null | undefined): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

export function calcPorcentajeBruto(
  obtenido: number,
  maxPosible: number,
): number {
  if (!Number.isFinite(maxPosible) || maxPosible <= 0) return 0;
  return clampPct((obtenido / maxPosible) * 100);
}

export function calcPorcentajeNormalizado(
  obtenido: number,
  minPosible: number,
  maxPosible: number,
): number {
  const span = maxPosible - minPosible;
  if (!Number.isFinite(span) || span <= 0) return 0;
  return clampPct(((obtenido - minPosible) / span) * 100);
}

export function evaluarSemaforoNormal(
  porcentaje: number,
  config: { verdeMin: number; ambarMin: number },
): NivelSemaforo {
  if (porcentaje >= config.verdeMin) return "verde";
  if (porcentaje >= config.ambarMin) return "ambar";
  return "rojo";
}

export function evaluarSemaforoRiesgo(
  porcentajeRiesgo: number,
  config: { verdeMax: number; ambarMax: number },
): NivelSemaforo {
  if (porcentajeRiesgo <= config.verdeMax) return "verde";
  if (porcentajeRiesgo <= config.ambarMax) return "ambar";
  return "rojo";
}

export function ordenarAlternativas<
  T extends { orden: number; puntaje: number },
>(alternativas: T[], modo: OrdenRubricaMode): T[] {
  const copy = [...alternativas];
  if (modo === "orden_excel") {
    return copy.sort((a, b) => a.orden - b.orden);
  }
  return copy.sort((a, b) => {
    if (a.puntaje !== b.puntaje) return a.puntaje - b.puntaje;
    return a.orden - b.orden;
  });
}

export function obtenerRangoPregunta(pregunta: ScoringPregunta): {
  minPregunta: number;
  maxPregunta: number;
  alternativasActivas: ScoringAlternativa[];
} {
  const activas = pregunta.alternativas.filter(
    (a) => (a.estado ?? "ACTIVA") === "ACTIVA",
  );
  if (activas.length === 0) {
    return { minPregunta: 0, maxPregunta: 0, alternativasActivas: [] };
  }
  let minP = Number.POSITIVE_INFINITY;
  let maxP = Number.NEGATIVE_INFINITY;
  for (const alt of activas) {
    const p = Number(alt.puntaje);
    if (Number.isFinite(p)) {
      if (p < minP) minP = p;
      if (p > maxP) maxP = p;
    }
  }
  if (!Number.isFinite(minP) || !Number.isFinite(maxP)) {
    return { minPregunta: 0, maxPregunta: 0, alternativasActivas: activas };
  }
  return { minPregunta: minP, maxPregunta: maxP, alternativasActivas: activas };
}

export function calcularPuntajeEvaluacion(params: {
  instrumento: ScoringInstrumentoMeta;
  preguntas: ScoringPregunta[];
  respuestas: ScoringRespuestaItem[];
  config: ScoringConfigInput;
}): ScoringResult {
  const { instrumento, config } = params;
  const esLecturaRiesgo =
    Boolean(instrumento.esLecturaRiesgo) || instrumento.codigo === "EVA-002";

  const incluirControl = Boolean(config.incluirControl);

  const preguntasActivas = params.preguntas.filter(
    (p) => (p.estado ?? "ACTIVA") === "ACTIVA",
  );
  const respuestasMap = new Map<string, ScoringRespuestaItem>();
  for (const r of params.respuestas) {
    respuestasMap.set(r.idPregunta, r);
  }

  // Umbral crítico específico por instrumento (evita falsos positivos entre escalas 0–2 y 1–3)
  const overrideConfig =
    config.alertaCriticaPorInstrumento &&
    Object.prototype.hasOwnProperty.call(
      config.alertaCriticaPorInstrumento,
      instrumento.codigo,
    )
      ? config.alertaCriticaPorInstrumento[instrumento.codigo]
      : undefined;
  const umbralInstrumento =
    overrideConfig !== undefined
      ? overrideConfig
      : (instrumento.alertaCriticaUmbral ?? null);

  let minBase = 0;
  let maxBase = 0;
  let minConControl = 0;
  let maxConControl = 0;

  let puntajeObtenido = 0;
  let minPosible = 0;
  let maxPosible = 0;
  let itemsPrincipalesTotal = 0;
  let itemsPrincipalesRespondidos = 0;
  const itemsFaltantes: string[] = [];

  let controlItemsTotal = 0;
  let controlItemsRespondidos = 0;
  let controlPuntaje = 0;
  let controlMin = 0;
  let controlMax = 0;
  const controlDetalle: ScoringControlResumen["items"] = [];

  const itemsEnAlerta: ScoringItemAlerta[] = [];
  const detallesPorItem: ScoringResult["detallesPorItem"] = [];

  type BucketAcc = {
    clave: string;
    etiqueta: string;
    itemsTotal: number;
    itemsRespondidos: number;
    puntajeObtenido: number;
    minPosible: number;
    maxPosible: number;
    alertasCriticas: number;
  };
  const dimBuckets = new Map<string, BucketAcc>();
  const subdimBuckets = new Map<string, BucketAcc>();

  const touchBucket = (
    map: Map<string, BucketAcc>,
    clave: string,
    etiqueta: string,
  ): BucketAcc => {
    const existing = map.get(clave);
    if (existing) return existing;
    const created: BucketAcc = {
      clave,
      etiqueta,
      itemsTotal: 0,
      itemsRespondidos: 0,
      puntajeObtenido: 0,
      minPosible: 0,
      maxPosible: 0,
      alertasCriticas: 0,
    };
    map.set(clave, created);
    return created;
  };

  for (const pregunta of preguntasActivas) {
    const { minPregunta, maxPregunta, alternativasActivas } =
      obtenerRangoPregunta(pregunta);
    if (alternativasActivas.length === 0) continue;

    minConControl += minPregunta;
    maxConControl += maxPregunta;
    if (!pregunta.esControl) {
      minBase += minPregunta;
      maxBase += maxPregunta;
    }

    const respuesta = respuestasMap.get(pregunta.idPregunta);
    const alternativa = respuesta
      ? alternativasActivas.find(
          (a) => a.idAlternativa === respuesta.idAlternativa,
        )
      : undefined;

    // Usar literalmente opcionSeleccionada.puntaje (NUNCA re-invertir INVERSA)
    const puntajeLiteral = alternativa ? Number(alternativa.puntaje) : null;

    if (pregunta.esControl) {
      controlItemsTotal += 1;
      controlMin += minPregunta;
      controlMax += maxPregunta;
      if (puntajeLiteral !== null && Number.isFinite(puntajeLiteral)) {
        controlItemsRespondidos += 1;
        controlPuntaje += puntajeLiteral;
      }
      controlDetalle.push({
        idPregunta: pregunta.idPregunta,
        puntaje: puntajeLiteral,
        minPregunta,
        maxPregunta,
        alternativa: alternativa?.alternativa ?? null,
      });

      if (!incluirControl) {
        if (alternativa && puntajeLiteral !== null) {
          detallesPorItem.push({
            idPregunta: pregunta.idPregunta,
            idAlternativa: alternativa.idAlternativa,
            puntajeLiteral,
            minPregunta,
            maxPregunta,
            esCritica: pregunta.esCritica,
            esControl: true,
            esAlertaCritica: false,
            dimension: pregunta.dimension?.trim() || "Sin dimensión",
            subdimension: pregunta.subdimension?.trim() || null,
            direccionItem: pregunta.direccionItem ?? "N/A",
            notasEvidencia: respuesta?.notasEvidencia?.trim() || null,
          });
        }
        continue;
      }
    }

    itemsPrincipalesTotal += 1;
    const dimLabel = pregunta.dimension?.trim() || "Sin dimensión";
    const dimKey =
      pregunta.dimensionNormalizada?.trim() ||
      normalizeKey(dimLabel) ||
      "SIN DIMENSION";
    const subLabel = pregunta.subdimension?.trim() || null;

    const dimBucket = touchBucket(dimBuckets, dimKey, dimLabel);
    dimBucket.itemsTotal += 1;

    const subBucket = subLabel
      ? touchBucket(
          subdimBuckets,
          `${dimKey}::${normalizeKey(subLabel)}`,
          `${dimLabel} · ${subLabel}`,
        )
      : null;
    if (subBucket) {
      subBucket.itemsTotal += 1;
    }

    if (!alternativa || puntajeLiteral === null || !Number.isFinite(puntajeLiteral)) {
      itemsFaltantes.push(pregunta.idPregunta);
      continue;
    }

    itemsPrincipalesRespondidos += 1;
    puntajeObtenido += puntajeLiteral;
    minPosible += minPregunta;
    maxPosible += maxPregunta;

    dimBucket.itemsRespondidos += 1;
    dimBucket.puntajeObtenido += puntajeLiteral;
    dimBucket.minPosible += minPregunta;
    dimBucket.maxPosible += maxPregunta;

    if (subBucket) {
      subBucket.itemsRespondidos += 1;
      subBucket.puntajeObtenido += puntajeLiteral;
      subBucket.minPosible += minPregunta;
      subBucket.maxPosible += maxPregunta;
    }

    const umbralAplicado =
      umbralInstrumento !== null ? umbralInstrumento : minPregunta;
    const esAlerta = pregunta.esCritica && puntajeLiteral <= umbralAplicado;

    if (esAlerta) {
      dimBucket.alertasCriticas += 1;
      if (subBucket) subBucket.alertasCriticas += 1;
      itemsEnAlerta.push({
        idPregunta: pregunta.idPregunta,
        dimension: dimLabel,
        subdimension: subLabel,
        pregunta: pregunta.pregunta,
        puntaje: round2(puntajeLiteral),
        umbralAplicado: round2(umbralAplicado),
        minPregunta: round2(minPregunta),
        maxPregunta: round2(maxPregunta),
        alternativa: alternativa.alternativa,
      });
    }

    detallesPorItem.push({
      idPregunta: pregunta.idPregunta,
      idAlternativa: alternativa.idAlternativa,
      puntajeLiteral: round2(puntajeLiteral),
      minPregunta: round2(minPregunta),
      maxPregunta: round2(maxPregunta),
      esCritica: pregunta.esCritica,
      esControl: pregunta.esControl,
      esAlertaCritica: esAlerta,
      dimension: dimLabel,
      subdimension: subLabel,
      direccionItem: pregunta.direccionItem ?? "N/A",
      notasEvidencia: respuesta?.notasEvidencia?.trim() || null,
    });
  }

  const porcentajeBruto = calcPorcentajeBruto(puntajeObtenido, maxPosible);
  const porcentajeNormalizado = calcPorcentajeNormalizado(
    puntajeObtenido,
    minPosible,
    maxPosible,
  );
  const porcentajeAplicado =
    config.formula === "bruto" ? porcentajeBruto : porcentajeNormalizado;

  const porcentajeRiesgo = esLecturaRiesgo ? porcentajeAplicado : null;
  const porcentajeFavorable =
    esLecturaRiesgo && porcentajeRiesgo !== null
      ? round2(100 - porcentajeRiesgo)
      : null;

  const semaforo = esLecturaRiesgo
    ? evaluarSemaforoRiesgo(porcentajeRiesgo ?? 0, config.semaforoRiesgo)
    : evaluarSemaforoNormal(porcentajeAplicado, config.semaforoNormal);

  const finalizeBuckets = (
    map: Map<string, BucketAcc>,
  ): ScoringGrupoResumen[] =>
    Array.from(map.values()).map((b) => {
      const pBruto = calcPorcentajeBruto(b.puntajeObtenido, b.maxPosible);
      const pNorm = calcPorcentajeNormalizado(
        b.puntajeObtenido,
        b.minPosible,
        b.maxPosible,
      );
      const pAplicado = config.formula === "bruto" ? pBruto : pNorm;
      const pRiesgo = esLecturaRiesgo ? pAplicado : null;
      const pFav =
        esLecturaRiesgo && pRiesgo !== null ? round2(100 - pRiesgo) : null;
      const sem = esLecturaRiesgo
        ? evaluarSemaforoRiesgo(pRiesgo ?? 0, config.semaforoRiesgo)
        : evaluarSemaforoNormal(pAplicado, config.semaforoNormal);

      return {
        clave: b.clave,
        etiqueta: b.etiqueta,
        itemsTotal: b.itemsTotal,
        itemsRespondidos: b.itemsRespondidos,
        puntajeObtenido: round2(b.puntajeObtenido),
        minPosible: round2(b.minPosible),
        maxPosible: round2(b.maxPosible),
        porcentajeBruto: pBruto,
        porcentajeNormalizado: pNorm,
        porcentajeAplicado: pAplicado,
        porcentajeRiesgo: pRiesgo,
        porcentajeFavorable: pFav,
        semaforo: sem,
        alertasCriticas: b.alertasCriticas,
      };
    });

  return {
    instrumentoCodigo: instrumento.codigo,
    formulaAplicada: config.formula,
    esLecturaRiesgo,
    itemsPrincipalesTotal,
    itemsPrincipalesRespondidos,
    itemsFaltantes,
    puntajeObtenido: round2(puntajeObtenido),
    minPosible: round2(minPosible),
    maxPosible: round2(maxPosible),
    porcentajeBruto,
    porcentajeNormalizado,
    porcentajeAplicado,
    porcentajeRiesgo,
    porcentajeFavorable,
    semaforo,
    tieneAlertaCritica: itemsEnAlerta.length > 0,
    itemsEnAlerta,
    control: {
      itemsTotal: controlItemsTotal,
      itemsRespondidos: controlItemsRespondidos,
      incluidoEnPuntajePrincipal: incluirControl,
      puntajeObtenido: round2(controlPuntaje),
      minPosible: round2(controlMin),
      maxPosible: round2(controlMax),
      porcentajeBruto: calcPorcentajeBruto(controlPuntaje, controlMax),
      porcentajeNormalizado: calcPorcentajeNormalizado(
        controlPuntaje,
        controlMin,
        controlMax,
      ),
      items: controlDetalle,
    },
    porDimension: finalizeBuckets(dimBuckets),
    porSubdimension: finalizeBuckets(subdimBuckets),
    rangoRealTotal: {
      minBase: round2(minBase),
      maxBase: round2(maxBase),
      minConControl: round2(minConControl),
      maxConControl: round2(maxConControl),
    },
    detallesPorItem,
  };
}

export interface ConsolidacionTalentoResult {
  potencialPct: number | null;
  desempenoPct: number | null;
  riesgoBarrerasPct: number | null;
  cuadranteNineBox: string | null;
  readiness: "ready_now" | "ready_soon" | "ready_later" | "not_ready" | null;
  brecha: "sin_brecha" | "moderada" | "critica" | null;
}

const NINE_BOX_MATRIX: Record<
  "alto" | "medio" | "bajo",
  Record<"alto" | "medio" | "bajo", string>
> = {
  alto: {
    bajo: "Enigma",
    medio: "Alto Potencial",
    alto: "Estrella",
  },
  medio: {
    bajo: "Dilema",
    medio: "Colaborador Clave",
    alto: "Alto Desempeño",
  },
  bajo: {
    bajo: "Bajo Desempeño",
    medio: "Profesional Sólido",
    alto: "Experto Confiable",
  },
};

function weightedAverage(
  scoresByCode: Record<string, number | null | undefined>,
  weights: Record<string, number>,
): number | null {
  let sumWeighted = 0;
  let sumWeights = 0;
  for (const [code, weight] of Object.entries(weights)) {
    const score = scoresByCode[code];
    if (score !== null && score !== undefined && Number.isFinite(score) && weight > 0) {
      sumWeighted += score * weight;
      sumWeights += weight;
    }
  }
  if (sumWeights <= 0) return null;
  return clampPct(sumWeighted / sumWeights);
}

function classifyNivel(
  value: number,
  cortes: { bajo_max: number; medio_max: number },
): "bajo" | "medio" | "alto" {
  if (value <= cortes.bajo_max) return "bajo";
  if (value <= cortes.medio_max) return "medio";
  return "alto";
}

export function consolidarTalento(params: {
  puntajesPorCodigo: Record<string, number | null | undefined>;
  riesgoBarrerasPct?: number | null;
  pesos: {
    potencial: Record<string, number>;
    desempeno: Record<string, number>;
  };
  cortesNineBox: {
    potencial: { bajo_max: number; medio_max: number };
    desempeno: { bajo_max: number; medio_max: number };
  };
  umbralesReadiness: {
    ready_now: { potencial_min: number; desempeno_min: number; eva_005_min: number };
    ready_soon: { potencial_min: number; desempeno_min: number };
    ready_later: { potencial_min: number; desempeno_min: number };
  };
  umbralesBrecha: { sin_brecha_min: number; moderada_min: number };
}): ConsolidacionTalentoResult {
  const potencialPct = weightedAverage(
    params.puntajesPorCodigo,
    params.pesos.potencial,
  );
  const desempenoPct = weightedAverage(
    params.puntajesPorCodigo,
    params.pesos.desempeno,
  );
  const riesgoBarrerasPct =
    params.riesgoBarrerasPct !== null &&
    params.riesgoBarrerasPct !== undefined &&
    Number.isFinite(params.riesgoBarrerasPct)
      ? clampPct(params.riesgoBarrerasPct)
      : null;

  if (potencialPct === null || desempenoPct === null) {
    return {
      potencialPct,
      desempenoPct,
      riesgoBarrerasPct,
      cuadranteNineBox: null,
      readiness: null,
      brecha: null,
    };
  }

  const potNivel = classifyNivel(potencialPct, params.cortesNineBox.potencial);
  const desNivel = classifyNivel(desempenoPct, params.cortesNineBox.desempeno);
  const cuadranteNineBox = NINE_BOX_MATRIX[potNivel][desNivel];

  const eva005 = params.puntajesPorCodigo["EVA-005"];
  const meetsEva005 =
    eva005 === null ||
    eva005 === undefined ||
    eva005 >= params.umbralesReadiness.ready_now.eva_005_min;

  let readiness: ConsolidacionTalentoResult["readiness"] = "not_ready";
  if (
    potencialPct >= params.umbralesReadiness.ready_now.potencial_min &&
    desempenoPct >= params.umbralesReadiness.ready_now.desempeno_min &&
    meetsEva005
  ) {
    readiness = "ready_now";
  } else if (
    potencialPct >= params.umbralesReadiness.ready_soon.potencial_min &&
    desempenoPct >= params.umbralesReadiness.ready_soon.desempeno_min
  ) {
    readiness = "ready_soon";
  } else if (
    potencialPct >= params.umbralesReadiness.ready_later.potencial_min &&
    desempenoPct >= params.umbralesReadiness.ready_later.desempeno_min
  ) {
    readiness = "ready_later";
  }

  const minEje = Math.min(potencialPct, desempenoPct);
  let brecha: ConsolidacionTalentoResult["brecha"] = "critica";
  if (minEje >= params.umbralesBrecha.sin_brecha_min) {
    brecha = "sin_brecha";
  } else if (minEje >= params.umbralesBrecha.moderada_min) {
    brecha = "moderada";
  }

  return {
    potencialPct,
    desempenoPct,
    riesgoBarrerasPct,
    cuadranteNineBox,
    readiness,
    brecha,
  };
}
