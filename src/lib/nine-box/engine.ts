/**
 * Motor puro y determinístico de consolidación Nine Box v2, Brechas y
 * Completitud (EVOLU).
 *
 * REGLAS INVIOLABLES:
 * 1. Cero efectos secundarios: sin Supabase, sin Math.random, sin Date.now.
 * 2. Nunca inventa pesos, cortes ni reglas: si la configuración no está validada
 *    (o faltan parámetros obligatorios), devuelve estado 'pendiente_definicion'.
 * 3. Nunca mezcla '% bruto' y '% normalizado' dentro de un mismo eje.
 * 4. En instrumentos de lectura de riesgo (es_lectura_riesgo = true, EVA-002),
 *    NUNCA re-invierte ítems INVERSA: lee el riesgo literal y deriva
 *    barreras_favorable_pct = 100 - riesgo_barreras_pct.
 * 5. Nunca renormaliza silenciosamente ante datos faltantes.
 * 6. Alto Potencial NUNCA equivale automáticamente a Ready Now.
 */

import {
  CLAVE_KPI_EXTERNOS_EJE_X,
  CUADRANTES_POR_EJES,
} from "./constants";
import type {
  BrechaCompetencia,
  CalcularNineBoxInput,
  ComparativaSnapshots,
  CompetenciaDimensionMapeo,
  CompetenciaMaestra,
  ContextoReadiness,
  ControlEvaluadoResumen,
  CortesEjeConfig,
  FormulaEscalaNineBox,
  FuenteCompetenciaDetalle,
  KpiOperativoInput,
  KpiProyectadoDetalle,
  NivelCompetenciaAgrupada,
  NivelEjeNineBox,
  NineBoxConfigInstrumentoMotor,
  NineBoxConfiguracionMotor,
  PerfilObjetivoCompetencia,
  PuntajeInstrumentoEvaluado,
  Readiness,
  ReglasBrechaConfig,
  ReglasReadinessConfig,
  ResultadoAgrupacionCompetencias,
  ResultadoCalculoEje,
  ResultadoInstrumentoInput,
  ResultadoNineBoxParticipante,
  ResultadoReadiness,
  RolAporteCompetencia,
  SnapshotComparable,
} from "./types";

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 100) return 100;
  return round2(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function normalizarClave(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const cleaned = String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
}

function calcularPorcentajesDesdeBrutos(
  obtenido: number | null | undefined,
  minPosible: number | null | undefined,
  maxPosible: number | null | undefined,
): { bruto: number | null; normalizado: number | null } {
  if (
    !isFiniteNumber(obtenido) ||
    !isFiniteNumber(minPosible) ||
    !isFiniteNumber(maxPosible)
  ) {
    return { bruto: null, normalizado: null };
  }
  const bruto = maxPosible > 0 ? clampPct((obtenido / maxPosible) * 100) : null;
  const rango = maxPosible - minPosible;
  const normalizado =
    rango > 0 ? clampPct(((obtenido - minPosible) / rango) * 100) : null;
  return { bruto, normalizado };
}

function resumirControl(
  resultado: ResultadoInstrumentoInput,
  formulaEscala: FormulaEscalaNineBox,
  incluirEnEje: boolean,
): ControlEvaluadoResumen {
  const items = resultado.control_items ?? [];
  if (items.length === 0) {
    return {
      tiene_control: false,
      incluido_en_eje: false,
      cantidad_items: 0,
      puntaje_obtenido: null,
      min_posible: null,
      max_posible: null,
      porcentaje_bruto: null,
      porcentaje_normalizado: null,
      porcentaje_aplicado: null,
    };
  }

  let obtenido = 0;
  let minP = 0;
  let maxP = 0;
  for (const item of items) {
    obtenido += Number(item.puntaje);
    minP += Number(item.min_pregunta);
    maxP += Number(item.max_pregunta);
  }
  const { bruto, normalizado } = calcularPorcentajesDesdeBrutos(
    obtenido,
    minP,
    maxP,
  );
  const aplicado = formulaEscala === "normalizado" ? normalizado : bruto;

  return {
    tiene_control: true,
    incluido_en_eje: incluirEnEje,
    cantidad_items: items.length,
    puntaje_obtenido: round2(obtenido),
    min_posible: round2(minP),
    max_posible: round2(maxP),
    porcentaje_bruto: bruto,
    porcentaje_normalizado: normalizado,
    porcentaje_aplicado: aplicado,
  };
}

/**
 * Obtiene el puntaje de un instrumento aplicando UNA única fórmula porcentual
 * ('normalizado' | 'bruto'), separando ES_CONTROL por defecto y respetando
 * puntajes literales de riesgo en instrumentos es_lectura_riesgo (EVA-002).
 */
export function obtenerPuntajeInstrumento(
  resultado: ResultadoInstrumentoInput,
  formulaEscala: FormulaEscalaNineBox,
  opciones?: { incluirControlEva001?: boolean },
): PuntajeInstrumentoEvaluado {
  const banderas: string[] = [];
  const esRiesgo = Boolean(resultado.es_lectura_riesgo);
  const incluirControl =
    Boolean(opciones?.incluirControlEva001) &&
    resultado.codigo.toUpperCase() === "EVA-001";

  const controlResumen = resumirControl(resultado, formulaEscala, incluirControl);

  const itemsAlerta = resultado.items_en_alerta ?? [];
  const tieneAlertaCritica =
    Boolean(resultado.tiene_alerta_critica) || itemsAlerta.length > 0;

  if (esRiesgo) {
    // Lectura literal de riesgo (sin re-invertir INVERSA y sin fallback silencioso)
    const desdeBrutos = calcularPorcentajesDesdeBrutos(
      resultado.puntaje_obtenido,
      resultado.min_posible,
      resultado.max_posible,
    );

    const riesgoBruto = isFiniteNumber(resultado.puntaje_riesgo_bruto_pct)
      ? clampPct(resultado.puntaje_riesgo_bruto_pct)
      : desdeBrutos.bruto;

    const riesgoNormalizado = isFiniteNumber(
      resultado.puntaje_riesgo_normalizado_pct,
    )
      ? clampPct(resultado.puntaje_riesgo_normalizado_pct)
      : desdeBrutos.normalizado;

    let riesgoAplicado: number | null =
      formulaEscala === "normalizado" ? riesgoNormalizado : riesgoBruto;

    if (
      riesgoAplicado === null &&
      isFiniteNumber(resultado.puntaje_riesgo_pct) &&
      riesgoBruto === null &&
      riesgoNormalizado === null
    ) {
      // Acepta puntaje_riesgo_pct precomputado cuando no coexisten bruto/normalizado separados.
      riesgoAplicado = clampPct(resultado.puntaje_riesgo_pct);
    }

    if (riesgoAplicado === null) {
      banderas.push(
        `Dato de riesgo (${formulaEscala}) faltante o inválido en ${resultado.codigo}; no se aplica fallback.`,
      );
      return {
        instrumento_id: resultado.instrumento_id,
        codigo: resultado.codigo,
        es_lectura_riesgo: true,
        formula_escala: formulaEscala,
        puntaje_aplicado_pct: null,
        puntaje_bruto_pct: riesgoBruto,
        puntaje_normalizado_pct: riesgoNormalizado,
        riesgo_barreras_pct: null,
        barreras_favorable_pct: null,
        dato_riesgo_faltante: true,
        tiene_alerta_critica: tieneAlertaCritica,
        items_en_alerta: itemsAlerta,
        control_resumen: controlResumen,
        banderas,
      };
    }

    const favorable = round2(100 - riesgoAplicado);
    return {
      instrumento_id: resultado.instrumento_id,
      codigo: resultado.codigo,
      es_lectura_riesgo: true,
      formula_escala: formulaEscala,
      // En lectura de riesgo el puntaje literal sigue siendo riesgo; favorable se expone aparte.
      puntaje_aplicado_pct: riesgoAplicado,
      puntaje_bruto_pct: riesgoBruto,
      puntaje_normalizado_pct: riesgoNormalizado,
      riesgo_barreras_pct: riesgoAplicado,
      barreras_favorable_pct: favorable,
      dato_riesgo_faltante: false,
      tiene_alerta_critica: tieneAlertaCritica,
      items_en_alerta: itemsAlerta,
      control_resumen: controlResumen,
      banderas,
    };
  }

  // Instrumentos estándar (mayor = mejor)
  const desdeBrutos = calcularPorcentajesDesdeBrutos(
    resultado.puntaje_obtenido,
    resultado.min_posible,
    resultado.max_posible,
  );

  let brutoPct: number | null = null;
  let normPct: number | null = null;

  if (incluirControl) {
    if (
      isFiniteNumber(resultado.puntaje_con_control_bruto_pct) ||
      isFiniteNumber(resultado.puntaje_con_control_normalizado_pct)
    ) {
      brutoPct = isFiniteNumber(resultado.puntaje_con_control_bruto_pct)
        ? clampPct(resultado.puntaje_con_control_bruto_pct)
        : null;
      normPct = isFiniteNumber(resultado.puntaje_con_control_normalizado_pct)
        ? clampPct(resultado.puntaje_con_control_normalizado_pct)
        : null;
    } else if (
      controlResumen.tiene_control &&
      isFiniteNumber(resultado.puntaje_obtenido) &&
      isFiniteNumber(resultado.min_posible) &&
      isFiniteNumber(resultado.max_posible) &&
      isFiniteNumber(controlResumen.puntaje_obtenido) &&
      isFiniteNumber(controlResumen.min_posible) &&
      isFiniteNumber(controlResumen.max_posible)
    ) {
      const comb = calcularPorcentajesDesdeBrutos(
        resultado.puntaje_obtenido + controlResumen.puntaje_obtenido,
        resultado.min_posible + controlResumen.min_posible,
        resultado.max_posible + controlResumen.max_posible,
      );
      brutoPct = comb.bruto;
      normPct = comb.normalizado;
    } else {
      brutoPct = isFiniteNumber(resultado.puntaje_bruto_pct)
        ? clampPct(resultado.puntaje_bruto_pct)
        : desdeBrutos.bruto;
      normPct = isFiniteNumber(resultado.puntaje_normalizado_pct)
        ? clampPct(resultado.puntaje_normalizado_pct)
        : desdeBrutos.normalizado;
    }
    if (controlResumen.tiene_control) {
      banderas.push(`Ítems ES_CONTROL incluidos en ${resultado.codigo} por configuración.`);
    }
  } else {
    brutoPct = isFiniteNumber(resultado.puntaje_base_bruto_pct)
      ? clampPct(resultado.puntaje_base_bruto_pct)
      : isFiniteNumber(resultado.puntaje_bruto_pct)
        ? clampPct(resultado.puntaje_bruto_pct)
        : desdeBrutos.bruto;
    normPct = isFiniteNumber(resultado.puntaje_base_normalizado_pct)
      ? clampPct(resultado.puntaje_base_normalizado_pct)
      : isFiniteNumber(resultado.puntaje_normalizado_pct)
        ? clampPct(resultado.puntaje_normalizado_pct)
        : desdeBrutos.normalizado;
    if (controlResumen.tiene_control) {
      banderas.push(
        `Ítems ES_CONTROL excluidos del puntaje principal de ${resultado.codigo} y reportados aparte.`,
      );
    }
  }

  // Cero mezcla entre fórmulas: si falta el campo de formulaEscala, permanece null.
  const aplicado = formulaEscala === "normalizado" ? normPct : brutoPct;

  return {
    instrumento_id: resultado.instrumento_id,
    codigo: resultado.codigo,
    es_lectura_riesgo: false,
    formula_escala: formulaEscala,
    puntaje_aplicado_pct: aplicado,
    puntaje_bruto_pct: brutoPct,
    puntaje_normalizado_pct: normPct,
    riesgo_barreras_pct: null,
    barreras_favorable_pct: null,
    dato_riesgo_faltante: false,
    tiene_alerta_critica: tieneAlertaCritica,
    items_en_alerta: itemsAlerta,
    control_resumen: controlResumen,
    banderas,
  };
}

function obtenerValorDimension(
  dim: {
    puntaje_obtenido?: number | null;
    min_posible?: number | null;
    max_posible?: number | null;
    puntaje_bruto_pct?: number | null;
    puntaje_normalizado_pct?: number | null;
    puntaje_riesgo_pct?: number | null;
    puntaje_favorable_pct?: number | null;
  },
  formulaEscala: FormulaEscalaNineBox,
  esLecturaRiesgo: boolean,
): { puntaje: number | null; esRiesgoInvertido: boolean } {
  if (esLecturaRiesgo) {
    if (isFiniteNumber(dim.puntaje_favorable_pct)) {
      return { puntaje: clampPct(dim.puntaje_favorable_pct), esRiesgoInvertido: true };
    }
    const desdeBrutos = calcularPorcentajesDesdeBrutos(
      dim.puntaje_obtenido,
      dim.min_posible,
      dim.max_posible,
    );
    const riesgo =
      formulaEscala === "normalizado"
        ? (isFiniteNumber(dim.puntaje_normalizado_pct)
            ? clampPct(dim.puntaje_normalizado_pct)
            : desdeBrutos.normalizado)
        : (isFiniteNumber(dim.puntaje_bruto_pct)
            ? clampPct(dim.puntaje_bruto_pct)
            : desdeBrutos.bruto);
    const riesgoFinal =
      riesgo !== null
        ? riesgo
        : isFiniteNumber(dim.puntaje_riesgo_pct)
          ? clampPct(dim.puntaje_riesgo_pct)
          : null;
    if (riesgoFinal === null) {
      return { puntaje: null, esRiesgoInvertido: true };
    }
    return { puntaje: round2(100 - riesgoFinal), esRiesgoInvertido: true };
  }

  const desdeBrutos = calcularPorcentajesDesdeBrutos(
    dim.puntaje_obtenido,
    dim.min_posible,
    dim.max_posible,
  );
  const val =
    formulaEscala === "normalizado"
      ? (isFiniteNumber(dim.puntaje_normalizado_pct)
          ? clampPct(dim.puntaje_normalizado_pct)
          : desdeBrutos.normalizado)
      : (isFiniteNumber(dim.puntaje_bruto_pct)
          ? clampPct(dim.puntaje_bruto_pct)
          : desdeBrutos.bruto);

  return { puntaje: val, esRiesgoInvertido: false };
}

/**
 * Consolida dimensiones repetidas de distintos instrumentos bajo una única
 * competencia_maestra antes de ponderar, evitando doble conteo y tolerando
 * dimension_normalizada = null (EVA-005) y subdimension_normalizada = null.
 */
export function agruparPorCompetenciaMaestra(
  resultados: ResultadoInstrumentoInput[],
  mapeos: CompetenciaDimensionMapeo[],
  formulaEscala: FormulaEscalaNineBox = "normalizado",
  opciones?: {
    competencias?: CompetenciaMaestra[];
    incluirControlEva001?: boolean;
  },
): ResultadoAgrupacionCompetencias {
  const compById = new Map<string, CompetenciaMaestra>();
  for (const c of opciones?.competencias ?? []) {
    compById.set(c.id, c);
  }

  const mapeosActivos = mapeos.filter((m) => m.activo);

  interface AcumuladorCompetencia {
    competencia_id: string;
    fuentes: FuenteCompetenciaDetalle[];
    roles: Set<RolAporteCompetencia>;
    vistos: Set<string>;
  }

  const acum = new Map<string, AcumuladorCompetencia>();
  const noMapeados: ResultadoAgrupacionCompetencias["noMapeados"] = [];

  for (const res of resultados) {
    if (res.estado && res.estado !== "completada") continue;

    const dims = (res.dimensiones ?? []).filter((d) =>
      opciones?.incluirControlEva001 ? true : !d.es_control,
    );

    // Si no vienen dimensiones detalladas (ej. puntaje agregado de EVA-005),
    // intentar mapeo a nivel instrumento (dimension_normalizada = null, subdimension_normalizada = null).
    if (dims.length === 0) {
      const mapeosInstrumento = mapeosActivos.filter(
        (m) =>
          m.instrumento_id === res.instrumento_id &&
          normalizarClave(m.dimension_normalizada) === null &&
          normalizarClave(m.subdimension_normalizada) === null,
      );
      if (mapeosInstrumento.length === 0) continue;

      const evalRes = obtenerPuntajeInstrumento(res, formulaEscala, {
        incluirControlEva001: opciones?.incluirControlEva001,
      });
      const val = res.es_lectura_riesgo
        ? evalRes.barreras_favorable_pct
        : evalRes.puntaje_aplicado_pct;
      if (val === null) continue;

      for (const m of mapeosInstrumento) {
        let entry = acum.get(m.competencia_id);
        if (!entry) {
          entry = {
            competencia_id: m.competencia_id,
            fuentes: [],
            roles: new Set<RolAporteCompetencia>(),
            vistos: new Set<string>(),
          };
          acum.set(m.competencia_id, entry);
        }
        const dedupKey = `${res.instrumento_id}|__NULL__|__NULL__`;
        if (entry.vistos.has(dedupKey)) continue;
        entry.vistos.add(dedupKey);
        entry.roles.add(m.rol_aporte);
        entry.fuentes.push({
          instrumento_id: res.instrumento_id,
          codigo: res.codigo,
          dimension_normalizada: null,
          subdimension_normalizada: null,
          puntaje_pct: val,
          peso_aplicado: isFiniteNumber(m.peso_en_competencia)
            ? m.peso_en_competencia
            : null,
          es_riesgo_invertido: res.es_lectura_riesgo,
        });
      }
      continue;
    }

    for (const dim of dims) {
      const dimNorm = normalizarClave(dim.dimension_normalizada ?? dim.dimension);
      const subNorm = normalizarClave(
        dim.subdimension_normalizada ?? dim.subdimension,
      );

      // Precedencia de mapeo: exacto (dim+sub) -> nivel dimensión (dim, null) -> nivel instrumento (null, null)
      const candidatos = mapeosActivos.filter((m) => {
        if (m.instrumento_id !== res.instrumento_id) return false;
        const mDim = normalizarClave(m.dimension_normalizada);
        const mSub = normalizarClave(m.subdimension_normalizada);
        if (mDim === dimNorm && mSub === subNorm) return true;
        if (mDim === dimNorm && mSub === null) return true;
        if (mDim === null && mSub === null) return true;
        return false;
      });

      if (candidatos.length === 0) {
        noMapeados.push({
          instrumento_id: res.instrumento_id,
          codigo: res.codigo,
          dimension_normalizada: dimNorm,
          subdimension_normalizada: subNorm,
        });
        continue;
      }

      // Elegir la especificidad más alta por competencia_id para no duplicar si hay mapeo exacto y genérico
      const mejorPorCompetencia = new Map<string, CompetenciaDimensionMapeo>();
      for (const m of candidatos) {
        const mDim = normalizarClave(m.dimension_normalizada);
        const mSub = normalizarClave(m.subdimension_normalizada);
        const score =
          mDim === dimNorm && mSub === subNorm
            ? 3
            : mDim === dimNorm && mSub === null
              ? 2
              : 1;
        const prev = mejorPorCompetencia.get(m.competencia_id);
        if (!prev) {
          mejorPorCompetencia.set(m.competencia_id, m);
          continue;
        }
        const pDim = normalizarClave(prev.dimension_normalizada);
        const pSub = normalizarClave(prev.subdimension_normalizada);
        const prevScore =
          pDim === dimNorm && pSub === subNorm
            ? 3
            : pDim === dimNorm && pSub === null
              ? 2
              : 1;
        if (score > prevScore) {
          mejorPorCompetencia.set(m.competencia_id, m);
        }
      }

      const { puntaje, esRiesgoInvertido } = obtenerValorDimension(
        dim,
        formulaEscala,
        res.es_lectura_riesgo,
      );
      if (puntaje === null) continue;

      for (const m of mejorPorCompetencia.values()) {
        let entry = acum.get(m.competencia_id);
        if (!entry) {
          entry = {
            competencia_id: m.competencia_id,
            fuentes: [],
            roles: new Set<RolAporteCompetencia>(),
            vistos: new Set<string>(),
          };
          acum.set(m.competencia_id, entry);
        }
        const dedupKey = `${res.instrumento_id}|${dimNorm ?? "__NULL__"}|${subNorm ?? "__NULL__"}`;
        if (entry.vistos.has(dedupKey)) continue;
        entry.vistos.add(dedupKey);
        entry.roles.add(m.rol_aporte);
        entry.fuentes.push({
          instrumento_id: res.instrumento_id,
          codigo: res.codigo,
          dimension_normalizada: dimNorm,
          subdimension_normalizada: subNorm,
          puntaje_pct: puntaje,
          peso_aplicado: isFiniteNumber(m.peso_en_competencia)
            ? m.peso_en_competencia
            : null,
          es_riesgo_invertido: esRiesgoInvertido,
        });
      }
    }
  }

  const porCompetencia: Record<string, NivelCompetenciaAgrupada> = {};
  const competenciasLista: NivelCompetenciaAgrupada[] = [];

  for (const [competenciaId, entry] of acum.entries()) {
    const meta = compById.get(competenciaId);
    const conPeso = entry.fuentes.filter(
      (f) => isFiniteNumber(f.peso_aplicado) && f.peso_aplicado > 0,
    );
    const todosConPeso =
      entry.fuentes.length > 0 && conPeso.length === entry.fuentes.length;

    let nivel: number | null = null;
    let usoPesoIgualitario = false;

    if (entry.fuentes.length > 0) {
      if (todosConPeso) {
        let sumW = 0;
        let sumP = 0;
        for (const f of entry.fuentes) {
          const w = f.peso_aplicado ?? 0;
          sumW += w;
          sumP += f.puntaje_pct * w;
        }
        nivel = sumW > 0 ? clampPct(sumP / sumW) : null;
      } else {
        // Promedio igualitario explícito cuando los pesos por dimensión aún no están definidos
        usoPesoIgualitario = true;
        const sum = entry.fuentes.reduce((acc, f) => acc + f.puntaje_pct, 0);
        nivel = clampPct(sum / entry.fuentes.length);
      }
    }

    const grouped: NivelCompetenciaAgrupada = {
      competencia_id: competenciaId,
      codigo_competencia: meta?.codigo ?? null,
      nombre_competencia: meta?.nombre ?? null,
      nivel_actual_pct: nivel,
      uso_peso_igualitario: usoPesoIgualitario,
      roles_aporte: Array.from(entry.roles),
      fuentes: entry.fuentes,
    };
    porCompetencia[competenciaId] = grouped;
    competenciasLista.push(grouped);
  }

  return { porCompetencia, competenciasLista, noMapeados };
}

/**
 * Calcula brechas frente al perfil objetivo por programa (nunca usa Math.min(pot, des)).
 * Incluye competencias provenientes de instrumentos marcados solo_brechas_pdi (EVA-003/EVA-005).
 */
export function calcularBrechasContraPerfil(
  nivelesPorCompetencia: Record<string, NivelCompetenciaAgrupada>,
  perfilObjetivo: PerfilObjetivoCompetencia[],
  reglasBrecha: ReglasBrechaConfig | null,
): BrechaCompetencia[] {
  const resultado: BrechaCompetencia[] = [];

  for (const obj of perfilObjetivo) {
    if (!obj.activo) continue;
    const nivel = nivelesPorCompetencia[obj.competencia_id];
    const actual = nivel?.nivel_actual_pct ?? null;
    const esperado = isFiniteNumber(obj.nivel_esperado_pct)
      ? obj.nivel_esperado_pct
      : null;

    if (esperado === null) {
      resultado.push({
        competencia_id: obj.competencia_id,
        codigo_competencia: nivel?.codigo_competencia ?? null,
        nombre_competencia: nivel?.nombre_competencia ?? null,
        nivel_actual_pct: actual,
        nivel_esperado_pct: null,
        brecha_pct: null,
        es_critica: obj.es_critica,
        prioridad: obj.prioridad,
        estado: "sin_perfil_esperado",
        severidad: "pendiente_definicion",
        fuentes: nivel?.fuentes ?? [],
      });
      continue;
    }

    if (actual === null) {
      resultado.push({
        competencia_id: obj.competencia_id,
        codigo_competencia: nivel?.codigo_competencia ?? null,
        nombre_competencia: nivel?.nombre_competencia ?? null,
        nivel_actual_pct: null,
        nivel_esperado_pct: esperado,
        brecha_pct: null,
        es_critica: obj.es_critica,
        prioridad: obj.prioridad,
        estado: "sin_evidencia",
        severidad: "sin_datos",
        fuentes: [],
      });
      continue;
    }

    const brechaPct = round2(esperado - actual);
    let severidad: BrechaCompetencia["severidad"] = "pendiente_definicion";
    if (
      reglasBrecha !== null &&
      isFiniteNumber(reglasBrecha.sin_brecha_max_pct) &&
      isFiniteNumber(reglasBrecha.moderada_max_pct)
    ) {
      if (brechaPct <= reglasBrecha.sin_brecha_max_pct) {
        severidad = "sin_brecha";
      } else if (brechaPct <= reglasBrecha.moderada_max_pct) {
        severidad = "moderada";
      } else {
        severidad = "critica";
      }
    }

    resultado.push({
      competencia_id: obj.competencia_id,
      codigo_competencia: nivel?.codigo_competencia ?? null,
      nombre_competencia: nivel?.nombre_competencia ?? null,
      nivel_actual_pct: actual,
      nivel_esperado_pct: esperado,
      brecha_pct: brechaPct,
      es_critica: obj.es_critica,
      prioridad: obj.prioridad,
      estado: "calculada",
      severidad,
      fuentes: nivel?.fuentes ?? [],
    });
  }

  return resultado;
}

function clasificarNivelEje(
  valor: number | null,
  cortes: CortesEjeConfig | null,
): NivelEjeNineBox | null {
  if (valor === null || cortes === null) return null;
  if (!isFiniteNumber(cortes.bajo_max) || !isFiniteNumber(cortes.medio_max)) {
    return null;
  }
  if (valor <= cortes.bajo_max) return "bajo";
  if (valor <= cortes.medio_max) return "medio";
  return "alto";
}

function proyectarKpisExternos(kpis: KpiOperativoInput[]): {
  promedioPct: number | null;
  detalle: KpiProyectadoDetalle[];
} {
  if (kpis.length === 0) return { promedioPct: null, detalle: [] };

  const detalle: KpiProyectadoDetalle[] = [];
  let sumW = 0;
  let sumP = 0;

  for (const kpi of kpis) {
    const raw = isFiniteNumber(kpi.porcentaje_cumplimiento) && kpi.porcentaje_cumplimiento >= 0
      ? round2(kpi.porcentaje_cumplimiento)
      : 0;
    const normInput = isFiniteNumber(kpi.porcentaje_normalizado)
      ? clampPct(kpi.porcentaje_normalizado)
      : null;

    let proyectado: number;
    let fueTopado = false;
    if (normInput !== null) {
      proyectado = normInput;
    } else {
      fueTopado = raw > 100;
      proyectado = clampPct(raw);
    }

    const peso = isFiniteNumber(kpi.peso) && kpi.peso > 0 ? kpi.peso : 1;
    sumW += peso;
    sumP += proyectado * peso;

    detalle.push({
      codigo_kpi: kpi.codigo_kpi,
      nombre_kpi: kpi.nombre_kpi,
      porcentaje_cumplimiento_raw: raw,
      porcentaje_normalizado_input: normInput,
      porcentaje_proyectado_eje: proyectado,
      fue_topado_en_100: fueTopado,
    });
  }

  return {
    promedioPct: sumW > 0 ? clampPct(sumP / sumW) : null,
    detalle,
  };
}

/**
 * Calcula un eje ('eje_x' | 'eje_y') respetando estrictamente la matriz del
 * programa, el tratamiento de EVA-002, los KPIs operativos opcionales en Eje X
 * y la política explícita de datos faltantes (cero renormalización silenciosa).
 */
export function calcularEje(
  eje: "eje_x" | "eje_y",
  inputs: {
    evaluados: Record<string, PuntajeInstrumentoEvaluado>;
    kpis_operativos?: KpiOperativoInput[];
  },
  config: NineBoxConfiguracionMotor,
  instrumentosConfig: NineBoxConfigInstrumentoMotor[],
): ResultadoCalculoEje {
  const formula = config.formula_escala ?? "normalizado";
  const politica = config.politica_datos_faltantes ?? "no_ubicar";
  const pesosMapa = eje === "eje_x" ? config.pesos_eje_x : config.pesos_eje_y;
  const cortes = eje === "eje_x" ? config.cortes_eje_x : config.cortes_eje_y;

  const banderas: string[] = [];
  const faltantes: string[] = [];
  const excluidos: string[] = [];
  const usados: ResultadoCalculoEje["componentes_usados"] = [];

  interface Esperado {
    clave: string;
    rol: string;
    peso: number;
    obligatorio: boolean;
    usaComplementoFavorable: boolean;
    esKpiExterno: boolean;
  }
  const esperados: Esperado[] = [];

  for (const cfgInst of instrumentosConfig) {
    const codigo = cfgInst.codigo.toUpperCase();
    const rol = cfgInst.rol_en_modelo;

    if (rol === "excluido" || rol === "solo_brechas_pdi") {
      excluidos.push(codigo);
      continue;
    }

    const esComplementoEva002 =
      eje === "eje_y" &&
      rol === "alerta_riesgo" &&
      config.tratamiento_eva002 === "complemento_en_potencial";

    if (rol !== eje && !esComplementoEva002) {
      continue;
    }

    const pesoRaw = isFiniteNumber(cfgInst.peso)
      ? cfgInst.peso
      : pesosMapa && isFiniteNumber(pesosMapa[codigo])
        ? pesosMapa[codigo]
        : null;

    if (pesoRaw === null || pesoRaw <= 0) {
      faltantes.push(`PESO:${codigo}`);
      continue;
    }

    esperados.push({
      clave: codigo,
      rol,
      peso: pesoRaw,
      obligatorio: Boolean(cfgInst.obligatorio_para_ubicar),
      usaComplementoFavorable: esComplementoEva002,
      esKpiExterno: false,
    });
  }

  // En Eje X, evaluar KPIs operativos externos opcionales
  const kpisInput = inputs.kpis_operativos ?? [];
  const pesoKpiConfig =
    eje === "eje_x" &&
    pesosMapa &&
    isFiniteNumber(pesosMapa[CLAVE_KPI_EXTERNOS_EJE_X])
      ? (pesosMapa[CLAVE_KPI_EXTERNOS_EJE_X] as number)
      : null;

  const proyeccionKpis =
    eje === "eje_x"
      ? proyectarKpisExternos(kpisInput)
      : { promedioPct: null, detalle: [] };
  const kpisDetalle: KpiProyectadoDetalle[] = proyeccionKpis.detalle;

  if (eje === "eje_x") {
    for (const det of kpisDetalle) {
      if (det.fue_topado_en_100) {
        banderas.push(
          `KPI ${det.codigo_kpi} con sobrecumplimiento ${det.porcentaje_cumplimiento_raw}% proyectado a 100% en Eje X.`,
        );
      }
    }

    const eva006Present =
      inputs.evaluados["EVA-006"]?.puntaje_aplicado_pct !== null &&
      inputs.evaluados["EVA-006"]?.puntaje_aplicado_pct !== undefined;

    if (pesoKpiConfig !== null && pesoKpiConfig > 0) {
      if (proyeccionKpis.promedioPct !== null) {
        esperados.push({
          clave: CLAVE_KPI_EXTERNOS_EJE_X,
          rol: "eje_x",
          peso: pesoKpiConfig,
          obligatorio: false,
          usaComplementoFavorable: false,
          esKpiExterno: true,
        });
      } else if (eva006Present) {
        banderas.push("Basado solo en EVA-006 (sin KPIs externos)");
      }
    } else if (kpisInput.length === 0 && eva006Present) {
      banderas.push("Basado solo en EVA-006 (sin KPIs externos)");
    }
  }

  let pesoTotalEsperado = 0;
  let pesoPresente = 0;
  let sumaPonderada = 0;
  let faltaObligatorio = false;

  for (const esp of esperados) {
    pesoTotalEsperado += esp.peso;

    let puntaje: number | null = null;
    if (esp.esKpiExterno) {
      puntaje = proyeccionKpis.promedioPct;
    } else {
      const ev = inputs.evaluados[esp.clave];
      if (!ev) {
        puntaje = null;
      } else if (ev.es_lectura_riesgo || esp.usaComplementoFavorable) {
        // En complemento_en_potencial se usa ÚNICAMENTE barreras_favorable_pct (nunca riesgo_barreras_pct).
        puntaje = ev.dato_riesgo_faltante ? null : ev.barreras_favorable_pct;
      } else {
        puntaje = ev.puntaje_aplicado_pct;
      }
    }

    if (puntaje === null) {
      faltantes.push(esp.clave);
      if (esp.obligatorio) faltaObligatorio = true;
      continue;
    }

    pesoPresente += esp.peso;
    sumaPonderada += puntaje * esp.peso;
    usados.push({
      clave: esp.clave,
      rol: esp.rol,
      puntaje_pct: puntaje,
      peso: esp.peso,
      usa_complemento_favorable: esp.usaComplementoFavorable,
    });
  }

  const confianzaPct =
    pesoTotalEsperado > 0 ? clampPct((pesoPresente / pesoTotalEsperado) * 100) : 0;

  // Sin ningún dato utilizable
  if (usados.length === 0 || pesoPresente <= 0) {
    return {
      eje,
      valor_pct: null,
      nivel: null,
      estado_completitud: "sin_datos",
      confianza_evidencia_pct: 0,
      faltantes,
      banderas,
      renormalizado_explicito: false,
      componentes_usados: [],
      componentes_excluidos: excluidos,
      kpis_detalle: kpisDetalle,
    };
  }

  const estaCompleto = faltantes.length === 0 && !faltaObligatorio;
  if (estaCompleto) {
    const valor = clampPct(sumaPonderada / pesoPresente);
    return {
      eje,
      valor_pct: valor,
      nivel: clasificarNivelEje(valor, cortes),
      estado_completitud: "completo",
      confianza_evidencia_pct: 100,
      faltantes: [],
      banderas,
      renormalizado_explicito: false,
      componentes_usados: usados,
      componentes_excluidos: excluidos,
      kpis_detalle: kpisDetalle,
    };
  }

  // Hay datos faltantes: aplicar política explícita (nunca silenciosa)
  if (politica === "no_ubicar") {
    banderas.push(
      `Eje ${eje} no ubicado por política 'no_ubicar'; faltantes: ${faltantes.join(", ")}.`,
    );
    return {
      eje,
      valor_pct: null,
      nivel: null,
      estado_completitud: "incompleto",
      confianza_evidencia_pct: confianzaPct,
      faltantes,
      banderas,
      renormalizado_explicito: false,
      componentes_usados: usados,
      componentes_excluidos: excluidos,
      kpis_detalle: kpisDetalle,
    };
  }

  if (politica === "renormalizar_si_minimo") {
    const minimo = isFiniteNumber(config.min_completitud_eje_pct)
      ? config.min_completitud_eje_pct
      : 100;
    if (faltaObligatorio || confianzaPct < minimo) {
      banderas.push(
        `Eje ${eje} no alcanzó completitud mínima (${confianzaPct}% < ${minimo}%) o falta obligatorio.`,
      );
      return {
        eje,
        valor_pct: null,
        nivel: null,
        estado_completitud: "incompleto",
        confianza_evidencia_pct: confianzaPct,
        faltantes,
        banderas,
        renormalizado_explicito: false,
        componentes_usados: usados,
        componentes_excluidos: excluidos,
        kpis_detalle: kpisDetalle,
      };
    }

    const valor = clampPct(sumaPonderada / pesoPresente);
    banderas.push(
      `Eje ${eje} renormalizado explícitamente (${confianzaPct}% >= ${minimo}%, fórmula ${formula}). Faltantes: ${faltantes.join(", ")}.`,
    );
    return {
      eje,
      valor_pct: valor,
      nivel: clasificarNivelEje(valor, cortes),
      estado_completitud: "incompleto",
      confianza_evidencia_pct: confianzaPct,
      faltantes,
      banderas,
      renormalizado_explicito: true,
      componentes_usados: usados,
      componentes_excluidos: excluidos,
      kpis_detalle: kpisDetalle,
    };
  }

  // politica === "ubicar_con_bandera"
  const valor = clampPct(sumaPonderada / pesoPresente);
  banderas.push(
    `Eje ${eje} ubicado con evidencia incompleta (${confianzaPct}%, política 'ubicar_con_bandera'). Faltantes: ${faltantes.join(", ")}.`,
  );
  return {
    eje,
    valor_pct: valor,
    nivel: clasificarNivelEje(valor, cortes),
    estado_completitud: "incompleto",
    confianza_evidencia_pct: confianzaPct,
    faltantes,
    banderas,
    renormalizado_explicito: true,
    componentes_usados: usados,
    componentes_excluidos: excluidos,
    kpis_detalle: kpisDetalle,
  };
}

/**
 * Evalúa Readiness de forma estrictamente desacoplada de Potencial.
 * Nunca trata un instrumento requerido faltante como aprobado.
 */
export function evaluarReadiness(
  contexto: ContextoReadiness,
  reglasReadiness: ReglasReadinessConfig | null,
): ResultadoReadiness {
  if (reglasReadiness === null) {
    return {
      readiness: "pendiente_definicion",
      bloqueado_por_alerta: false,
      bloqueado_por_faltantes: false,
      bloqueado_por_riesgo: false,
      motivos: ["Reglas de Readiness pendientes de definición por D&A."],
    };
  }

  const motivos: string[] = [];
  const alertasCriticas = contexto.alertas_criticas_codigos;
  const bloquearPorAlertas =
    reglasReadiness.alertas_criticas_bloquean_ready_now !== false;

  if (bloquearPorAlertas && alertasCriticas.length > 0) {
    const fallback: Readiness =
      reglasReadiness.readiness_si_alerta_critica ?? "not_ready";
    motivos.push(
      `Alerta crítica activa en: ${alertasCriticas.join(", ")} (bloquea Ready Now).`,
    );
    return {
      readiness: fallback,
      bloqueado_por_alerta: true,
      bloqueado_por_faltantes: false,
      bloqueado_por_riesgo: false,
      motivos,
    };
  }

  let bloqueadoPorFaltantes = false;
  let bloqueadoPorRiesgo = false;
  let cumpleRequisitosExtra = true;

  // Instrumentos obligatorios explícitos: si faltan, bloquea ready_now (nunca pasa como true).
  for (const codigo of reglasReadiness.instrumentos_requeridos_ready_now ?? []) {
    const val = contexto.puntajes_por_codigo[codigo.toUpperCase()];
    if (!isFiniteNumber(val)) {
      bloqueadoPorFaltantes = true;
      cumpleRequisitosExtra = false;
      motivos.push(`Falta instrumento requerido para Ready Now: ${codigo}.`);
    }
  }

  // Mínimos por instrumento (ej. EVA-005 >= 75): si falta, falla explícitamente.
  for (const [codigo, minReq] of Object.entries(
    reglasReadiness.min_por_instrumento_ready_now ?? {},
  )) {
    const val = contexto.puntajes_por_codigo[codigo.toUpperCase()];
    if (!isFiniteNumber(val)) {
      bloqueadoPorFaltantes = true;
      cumpleRequisitosExtra = false;
      motivos.push(
        `Falta puntaje en ${codigo} (mínimo ${minReq}% requerido para Ready Now).`,
      );
    } else if (val < minReq) {
      cumpleRequisitosExtra = false;
      motivos.push(`${codigo} (${val}%) por debajo del mínimo (${minReq}%).`);
    }
  }

  // Control explícito de riesgo EVA-002 (especialmente en modificador_riesgo)
  if (reglasReadiness.exigir_eva002_para_ready_now) {
    if (!isFiniteNumber(contexto.riesgo_barreras_pct)) {
      bloqueadoPorFaltantes = true;
      cumpleRequisitosExtra = false;
      motivos.push("Falta EVA-002 (riesgo de barreras) requerido para Ready Now.");
    }
  }

  if (
    isFiniteNumber(reglasReadiness.max_riesgo_barreras_ready_now) &&
    isFiniteNumber(contexto.riesgo_barreras_pct) &&
    contexto.riesgo_barreras_pct > reglasReadiness.max_riesgo_barreras_ready_now
  ) {
    bloqueadoPorRiesgo = true;
    cumpleRequisitosExtra = false;
    motivos.push(
      `Riesgo de barreras EVA-002 (${contexto.riesgo_barreras_pct}%) excede el tope (${reglasReadiness.max_riesgo_barreras_ready_now}%).`,
    );
  }

  const pot = contexto.potencial_pct;
  const des = contexto.desempeno_pct;
  if (!isFiniteNumber(pot) || !isFiniteNumber(des)) {
    bloqueadoPorFaltantes = true;
    motivos.push("Potencial o Desempeño insuficientes para evaluar Readiness.");
    return {
      readiness: "not_ready",
      bloqueado_por_alerta: false,
      bloqueado_por_faltantes: bloqueadoPorFaltantes,
      bloqueado_por_riesgo: bloqueadoPorRiesgo,
      motivos,
    };
  }

  const rn = reglasReadiness.ready_now;
  if (cumpleRequisitosExtra && pot >= rn.potencial_min && des >= rn.desempeno_min) {
    return {
      readiness: "ready_now",
      bloqueado_por_alerta: false,
      bloqueado_por_faltantes: false,
      bloqueado_por_riesgo: false,
      motivos: ["Cumple umbrales de Potencial, Desempeño y requisitos habilitantes."],
    };
  }

  const rs = reglasReadiness.ready_soon;
  if (rs && pot >= rs.potencial_min && des >= rs.desempeno_min) {
    return {
      readiness: "ready_soon",
      bloqueado_por_alerta: false,
      bloqueado_por_faltantes: bloqueadoPorFaltantes,
      bloqueado_por_riesgo: bloqueadoPorRiesgo,
      motivos:
        motivos.length > 0
          ? motivos
          : ["Cumple banda Ready Soon; requiere cierre de brechas o requisitos."],
    };
  }

  const rl = reglasReadiness.ready_later;
  if (rl && pot >= rl.potencial_min && des >= rl.desempeno_min) {
    return {
      readiness: "ready_later",
      bloqueado_por_alerta: false,
      bloqueado_por_faltantes: bloqueadoPorFaltantes,
      bloqueado_por_riesgo: bloqueadoPorRiesgo,
      motivos:
        motivos.length > 0
          ? motivos
          : ["Cumple banda Ready Later; requiere desarrollo sostenido."],
    };
  }

  return {
    readiness: "not_ready",
    bloqueado_por_alerta: false,
    bloqueado_por_faltantes: bloqueadoPorFaltantes,
    bloqueado_por_riesgo: bloqueadoPorRiesgo,
    motivos:
      motivos.length > 0
        ? motivos
        : ["No alcanza umbrales mínimos de preparación."],
  };
}

function validarCortes(cortes: CortesEjeConfig | null): boolean {
  if (!cortes) return false;
  if (!isFiniteNumber(cortes.bajo_max) || !isFiniteNumber(cortes.medio_max)) {
    return false;
  }
  return cortes.bajo_max >= 0 && cortes.bajo_max < cortes.medio_max && cortes.medio_max < 100;
}

function tienePesosConfigurados(
  eje: "eje_x" | "eje_y",
  config: NineBoxConfiguracionMotor,
  instrumentosConfig: NineBoxConfigInstrumentoMotor[],
): boolean {
  const mapa = eje === "eje_x" ? config.pesos_eje_x : config.pesos_eje_y;
  for (const cfgInst of instrumentosConfig) {
    const rol = cfgInst.rol_en_modelo;
    const aplica =
      rol === eje ||
      (eje === "eje_y" &&
        rol === "alerta_riesgo" &&
        config.tratamiento_eva002 === "complemento_en_potencial");
    if (!aplica) continue;

    const codigo = cfgInst.codigo.toUpperCase();
    const w = isFiniteNumber(cfgInst.peso)
      ? cfgInst.peso
      : mapa && isFiniteNumber(mapa[codigo])
        ? mapa[codigo]
        : null;
    if (w !== null && w > 0) return true;
  }
  return false;
}

function detectarRazonesPendientes(
  config: NineBoxConfiguracionMotor,
  instrumentosConfig: NineBoxConfigInstrumentoMotor[],
  simulacion: boolean,
): string[] {
  const razones: string[] = [];

  if (!simulacion && config.estado_definicion !== "validado") {
    razones.push(
      `La configuración v${config.version} está en estado '${config.estado_definicion}' (se requiere 'validado' o modo simulación).`,
    );
  }
  if (!config.formula_escala) {
    razones.push("Falta definir formula_escala ('normalizado' | 'bruto').");
  }
  if (!config.politica_datos_faltantes) {
    razones.push("Falta definir politica_datos_faltantes.");
  }
  const usaEva002 = instrumentosConfig.some(
    (ic) => ic.codigo.toUpperCase() === "EVA-002" && ic.rol_en_modelo !== "excluido",
  );
  if (usaEva002 && !config.tratamiento_eva002) {
    razones.push("Falta definir tratamiento_eva002.");
  }
  if (!tienePesosConfigurados("eje_x", config, instrumentosConfig)) {
    razones.push("Faltan pesos positivos configurados para Eje X.");
  }
  if (!tienePesosConfigurados("eje_y", config, instrumentosConfig)) {
    razones.push("Faltan pesos positivos configurados para Eje Y.");
  }
  if (!validarCortes(config.cortes_eje_x)) {
    razones.push("Faltan cortes válidos para Eje X (bajo_max < medio_max).");
  }
  if (!validarCortes(config.cortes_eje_y)) {
    razones.push("Faltan cortes válidos para Eje Y (bajo_max < medio_max).");
  }

  return razones;
}

/**
 * Orquestador puro principal: genera el resultado completo listo para mapear
 * a public.nine_box_snapshots. Si la configuración no está validada (y no es
 * simulación) o faltan parámetros, devuelve 'pendiente_definicion' sin inventar datos.
 */
export function calcularNineBoxParticipante(
  input: CalcularNineBoxInput,
): ResultadoNineBoxParticipante {
  const esSimulacion = Boolean(input.simulacion);
  const razonesPendientes = detectarRazonesPendientes(
    input.config,
    input.instrumentos_config,
    esSimulacion,
  );

  if (razonesPendientes.length > 0) {
    return {
      programa_id: input.programa_id,
      ciclo_id: input.ciclo_id ?? null,
      configuracion_id: input.config.id,
      colaborador_id: input.colaborador_id,
      postulacion_id: input.postulacion_id ?? null,
      estado_calculo: "pendiente_definicion",
      es_simulacion: esSimulacion,
      razones_pendientes: razonesPendientes,
      desempeno_pct: null,
      potencial_pct: null,
      riesgo_barreras_pct: null,
      barreras_favorable_pct: null,
      cuadrante_calculado: null,
      cuadrante_etiqueta: null,
      readiness_calculado: "pendiente_definicion",
      estado_completitud: "sin_datos",
      confianza_evidencia_pct: 0,
      faltantes: [],
      banderas: [],
      eje_x: null,
      eje_y: null,
      readiness_detalle: {
        readiness: "pendiente_definicion",
        bloqueado_por_alerta: false,
        bloqueado_por_faltantes: false,
        bloqueado_por_riesgo: false,
        motivos: razonesPendientes,
      },
      detalle_por_instrumento: {},
      detalle_por_competencia: {},
      brechas_competencias: [],
      control_eva001: null,
    };
  }

  const formula = input.config.formula_escala as FormulaEscalaNineBox;
  const incluirControlEva001 = Boolean(input.config.incluir_control_eva001);

  // Construir mapa de instrumentos permitidos por el programa
  const rolesPorCodigo = new Map<string, NineBoxConfigInstrumentoMotor>();
  for (const ic of input.instrumentos_config) {
    rolesPorCodigo.set(ic.codigo.toUpperCase(), ic);
  }

  const detalleInstrumentos: Record<string, PuntajeInstrumentoEvaluado> = {};
  const puntajesPorCodigo: Record<string, number | null> = {};
  const alertasCriticasCodigos: string[] = [];
  const banderas: string[] = [];
  let riesgoBarrerasPct: number | null = null;
  let barrerasFavorablePct: number | null = null;
  let controlEva001: ControlEvaluadoResumen | null = null;

  for (const res of input.resultados) {
    if (res.estado && res.estado !== "completada") continue;
    const codigo = res.codigo.toUpperCase();
    const cfgInst = rolesPorCodigo.get(codigo);
    // Ignorar estrictamente instrumentos excluidos por el programa (ej. EVA-007 en Counter -> Encargado)
    if (cfgInst && cfgInst.rol_en_modelo === "excluido") {
      banderas.push(`Instrumento ${codigo} excluido por la configuración del programa.`);
      continue;
    }

    const evaluado = obtenerPuntajeInstrumento(res, formula, {
      incluirControlEva001,
    });
    detalleInstrumentos[codigo] = evaluado;
    banderas.push(...evaluado.banderas);

    if (codigo === "EVA-001" && evaluado.control_resumen.tiene_control) {
      controlEva001 = evaluado.control_resumen;
    }

    if (evaluado.es_lectura_riesgo) {
      riesgoBarrerasPct = evaluado.riesgo_barreras_pct;
      barrerasFavorablePct = evaluado.barreras_favorable_pct;
      puntajesPorCodigo[codigo] = evaluado.barreras_favorable_pct;
    } else {
      puntajesPorCodigo[codigo] = evaluado.puntaje_aplicado_pct;
    }

    if (evaluado.tiene_alerta_critica) {
      alertasCriticasCodigos.push(codigo);
    }
  }

  const ejeX = calcularEje(
    "eje_x",
    {
      evaluados: detalleInstrumentos,
      kpis_operativos: input.kpis_operativos,
    },
    input.config,
    input.instrumentos_config,
  );
  const ejeY = calcularEje(
    "eje_y",
    { evaluados: detalleInstrumentos },
    input.config,
    input.instrumentos_config,
  );

  banderas.push(...ejeX.banderas, ...ejeY.banderas);

  const faltantes = Array.from(new Set([...ejeX.faltantes, ...ejeY.faltantes]));

  let estadoCompletitud: ResultadoNineBoxParticipante["estado_completitud"];
  if (
    ejeX.estado_completitud === "sin_datos" &&
    ejeY.estado_completitud === "sin_datos"
  ) {
    estadoCompletitud = "sin_datos";
  } else if (
    ejeX.estado_completitud === "completo" &&
    ejeY.estado_completitud === "completo"
  ) {
    estadoCompletitud = "completo";
  } else {
    estadoCompletitud = "incompleto";
  }

  const confianzaGlobal = round2(
    (ejeX.confianza_evidencia_pct + ejeY.confianza_evidencia_pct) / 2,
  );

  const cuadranteDef =
    ejeX.nivel !== null && ejeY.nivel !== null
      ? CUADRANTES_POR_EJES[ejeY.nivel][ejeX.nivel]
      : null;

  // Filtrar resultados no excluidos para mapeo a competencias maestras y brechas
  const resultadosParaBrechas = input.resultados.filter((r) => {
    const cfgInst = rolesPorCodigo.get(r.codigo.toUpperCase());
    return !cfgInst || cfgInst.rol_en_modelo !== "excluido";
  });

  const agrupacion = agruparPorCompetenciaMaestra(
    resultadosParaBrechas,
    input.mapeos_competencias ?? [],
    formula,
    {
      competencias: input.competencias_maestras,
      incluirControlEva001,
    },
  );

  const brechas = calcularBrechasContraPerfil(
    agrupacion.porCompetencia,
    input.perfil_objetivo ?? [],
    input.config.reglas_brecha,
  );

  const readinessDetalle = evaluarReadiness(
    {
      potencial_pct: ejeY.valor_pct,
      desempeno_pct: ejeX.valor_pct,
      riesgo_barreras_pct: riesgoBarrerasPct,
      puntajes_por_codigo: puntajesPorCodigo,
      alertas_criticas_codigos: alertasCriticasCodigos,
      tratamiento_eva002: input.config.tratamiento_eva002,
    },
    input.config.reglas_readiness,
  );

  const estadoCalculo: ResultadoNineBoxParticipante["estado_calculo"] =
    estadoCompletitud === "sin_datos"
      ? "sin_datos"
      : cuadranteDef === null
        ? "incompleto"
        : "calculado";

  return {
    programa_id: input.programa_id,
    ciclo_id: input.ciclo_id ?? null,
    configuracion_id: input.config.id,
    colaborador_id: input.colaborador_id,
    postulacion_id: input.postulacion_id ?? null,
    estado_calculo: estadoCalculo,
    es_simulacion: esSimulacion,
    razones_pendientes: [],
    desempeno_pct: ejeX.valor_pct,
    potencial_pct: ejeY.valor_pct,
    riesgo_barreras_pct: riesgoBarrerasPct,
    barreras_favorable_pct: barrerasFavorablePct,
    cuadrante_calculado: cuadranteDef?.codigo ?? null,
    cuadrante_etiqueta: cuadranteDef?.etiqueta ?? null,
    readiness_calculado: readinessDetalle.readiness,
    estado_completitud: estadoCompletitud,
    confianza_evidencia_pct: confianzaGlobal,
    faltantes,
    banderas,
    eje_x: ejeX,
    eje_y: ejeY,
    readiness_detalle: readinessDetalle,
    detalle_por_instrumento: detalleInstrumentos,
    detalle_por_competencia: agrupacion.porCompetencia,
    brechas_competencias: brechas,
    control_eva001: controlEva001,
  };
}

function deltaNullable(
  anterior: number | null | undefined,
  actual: number | null | undefined,
): number | null {
  if (!isFiniteNumber(anterior) || !isFiniteNumber(actual)) return null;
  return round2(actual - anterior);
}

/**
 * Compara dos snapshots históricos (Ciclo 1 → Ciclo 2) devolviendo deltas
 * exactos y cambios de cuadrante y Readiness.
 */
export function compararSnapshots(
  anterior: SnapshotComparable,
  actual: SnapshotComparable,
): ComparativaSnapshots {
  const deltaDes = deltaNullable(anterior.desempeno_pct, actual.desempeno_pct);
  const deltaPot = deltaNullable(anterior.potencial_pct, actual.potencial_pct);
  const deltaRiesgo = deltaNullable(
    anterior.riesgo_barreras_pct,
    actual.riesgo_barreras_pct,
  );
  const deltaConfianza = deltaNullable(
    anterior.confianza_evidencia_pct,
    actual.confianza_evidencia_pct,
  );

  const cuadAnt = anterior.cuadrante_ajustado ?? anterior.cuadrante_calculado;
  const cuadAct = actual.cuadrante_ajustado ?? actual.cuadrante_calculado;
  const readAnt = anterior.readiness_ajustado ?? anterior.readiness_calculado;
  const readAct = actual.readiness_ajustado ?? actual.readiness_calculado;

  let direccion: ComparativaSnapshots["direccion_progreso"] = "no_comparable";
  const deltasEjes = [deltaDes, deltaPot].filter(isFiniteNumber);
  if (deltasEjes.length > 0) {
    const suma = round2(deltasEjes.reduce((acc, d) => acc + d, 0));
    if (suma > 0) direccion = "mejora";
    else if (suma < 0) direccion = "retroceso";
    else direccion = "estable";
  }

  return {
    ciclo_anterior_id: anterior.ciclo_id,
    ciclo_actual_id: actual.ciclo_id,
    delta_desempeno_pct: deltaDes,
    delta_potencial_pct: deltaPot,
    delta_riesgo_barreras_pct: deltaRiesgo,
    delta_confianza_evidencia_pct: deltaConfianza,
    cuadrante_anterior: cuadAnt,
    cuadrante_actual: cuadAct,
    cambio_cuadrante: cuadAnt !== cuadAct,
    readiness_anterior: readAnt,
    readiness_actual: readAct,
    cambio_readiness: readAnt !== readAct,
    direccion_progreso: direccion,
  };
}
