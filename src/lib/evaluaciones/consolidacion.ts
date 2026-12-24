import type { SupabaseClient } from "@supabase/supabase-js";
import {
  parseCortesNineBox,
  parsePesosEvaluaciones,
  parseUmbralesBrecha,
  parseUmbralesReadiness,
} from "./config";
import { normalizarTextoClave } from "./dimensions";
import { consolidarTalento } from "./scoring";

/**
 * Recalcula el avance porcentual y prioridad de una postulación a partir de
 * las evaluaciones asignadas y de la matriz del puesto destino.
 */
export async function recalcularAvancePostulacion(
  supabase: SupabaseClient,
  postulacionId: string,
): Promise<void> {
  const { data: post } = await supabase
    .from("postulaciones")
    .select(
      "id, etapa_actual, estado_expediente, es_historico_sin_convocatoria, detalle_validacion_auto, oportunidad:oportunidades_internas (puesto_objetivo)",
    )
    .eq("id", postulacionId)
    .maybeSingle();

  if (
    !post ||
    post.estado_expediente === "anulada" ||
    post.etapa_actual === "anulada"
  ) {
    return;
  }

  const opObj = Array.isArray(post.oportunidad)
    ? post.oportunidad[0]
    : post.oportunidad;
  const puestoObjetivo = String(
    opObj?.puesto_objetivo ??
      (post.detalle_validacion_auto as Record<string, unknown>)
        ?.puesto_objetivo ??
      "",
  ).trim();
  const pNorm = normalizarTextoClave(puestoObjetivo);

  const [{ data: asigs }, { data: cfgs }, { data: insts }] = await Promise.all([
    supabase
      .from("evaluaciones_asignaciones")
      .select("estado")
      .eq("postulacion_id", postulacionId),
    pNorm
      ? supabase
          .from("evaluaciones_puesto_config")
          .select("id")
          .eq("puesto_objetivo_norm", pNorm)
          .eq("activa", true)
          .eq("obligatoria", true)
      : Promise.resolve({ data: [] }),
    supabase.from("evaluaciones_instrumentos").select("id").eq("activo", true),
  ]);

  const rows = asigs ?? [];
  const totalOblig = Math.max(
    1,
    (cfgs?.length ?? 0) > 0
      ? cfgs!.length
      : rows.length > 0
        ? rows.length
        : (insts?.length ?? 1),
  );
  const completadas = rows.filter((a) => a.estado === "completada").length;
  const vencidas = rows.filter((a) => a.estado === "vencida").length;
  const avance = Math.min(100, Math.round((completadas / totalOblig) * 100));

  let prioridad: string | null = null;
  if (vencidas > 0) {
    prioridad = "Vencida";
  } else if (post.es_historico_sin_convocatoria) {
    prioridad = "Histórico sin convocatoria";
  } else if (rows.length < totalOblig) {
    prioridad = "Atención";
  }

  const nextEtapa =
    avance === 100 && post.etapa_actual === "evaluaciones"
      ? "validacion_talento"
      : post.etapa_actual;

  await supabase
    .from("postulaciones")
    .update({
      avance_pct: avance,
      prioridad,
      etapa_actual: nextEtapa,
    })
    .eq("id", postulacionId);
}

/**
 * @deprecated Será reemplazada en Etapa 3/4 por la persistencia versionada en
 * public.nine_box_snapshots calculada con src/lib/nine-box/engine.ts. Se conserva
 * temporalmente para mantener compatibilidad con los callers actuales de UI sin
 * sobrescribir resultados pertenecientes a ciclos cerrados.
 *
 * Consolida los puntajes completados de un expediente en public.resultados_talento
 * usando exclusivamente los pesos y cortes de public.configuracion_modelo.
 * Respeta ajustado_manual = true para no sobrescribir calibraciones del comité.
 */
export async function consolidarResultadoPostulacion(
  supabase: SupabaseClient,
  postulacionId: string,
): Promise<{ ok: boolean; updated: boolean; message?: string }> {
  const { data: post } = await supabase
    .from("postulaciones")
    .select(
      "id, colaborador_id, detalle_validacion_auto, oportunidad:oportunidades_internas (puesto_objetivo)",
    )
    .eq("id", postulacionId)
    .maybeSingle();

  if (!post) {
    return { ok: false, updated: false, message: "Expediente no encontrado." };
  }

  const opObj = Array.isArray(post.oportunidad)
    ? post.oportunidad[0]
    : post.oportunidad;
  const puestoObjetivo =
    String(
      opObj?.puesto_objetivo ??
        (post.detalle_validacion_auto as Record<string, unknown>)
          ?.puesto_objetivo ??
        "Sin puesto objetivo",
    ).trim() || "Sin puesto objetivo";

  const [{ data: asigsRaw }, { data: cfgRows }, { data: existing }] =
    await Promise.all([
      supabase
        .from("evaluaciones_asignaciones")
        .select(
          "estado, puntaje_porcentaje, puntaje_riesgo_pct, instrumento:evaluaciones_instrumentos (codigo, es_lectura_riesgo)",
        )
        .eq("postulacion_id", postulacionId)
        .eq("estado", "completada"),
      supabase
        .from("configuracion_modelo")
        .select("clave, valor")
        .in("clave", [
          "pesos_evaluaciones",
          "cortes_nine_box",
          "umbrales_readiness",
          "umbrales_brecha",
        ]),
      supabase
        .from("resultados_talento")
        .select("id, ajustado_manual, ciclo_id")
        .eq("postulacion_id", postulacionId)
        .maybeSingle(),
    ]);

  // No sobrescribir proyecciones ligadas a un ciclo cerrado (preserva trazabilidad histórica)
  if (existing?.ciclo_id) {
    const { data: ciclo } = await supabase
      .from("evaluacion_ciclos")
      .select("estado")
      .eq("id", existing.ciclo_id)
      .maybeSingle();
    if (ciclo?.estado === "cerrado") {
      return {
        ok: true,
        updated: false,
        message:
          "El resultado pertenece a un ciclo cerrado; no se sobrescribe el registro histórico.",
      };
    }
  }

  const puntajesPorCodigo: Record<string, number | null> = {};
  const advertencias: string[] = [];
  let riesgoBarrerasPct: number | null = null;
  let riesgoBarrerasDatoFaltante = false;

  for (const row of asigsRaw ?? []) {
    const inst = Array.isArray(row.instrumento)
      ? row.instrumento[0]
      : row.instrumento;
    const codigo = String(inst?.codigo ?? "").toUpperCase();
    if (!codigo) continue;

    if (inst?.es_lectura_riesgo) {
      // Sin fallback silencioso a puntaje_porcentaje: si falta puntaje_riesgo_pct se marca explícitamente.
      if (
        row.puntaje_riesgo_pct !== null &&
        row.puntaje_riesgo_pct !== undefined &&
        Number.isFinite(Number(row.puntaje_riesgo_pct))
      ) {
        riesgoBarrerasPct = Number(row.puntaje_riesgo_pct);
      } else {
        riesgoBarrerasPct = null;
        riesgoBarrerasDatoFaltante = true;
        advertencias.push(
          `Asignación completada de ${codigo} sin puntaje_riesgo_pct válido; se omite fallback silencioso a puntaje_porcentaje.`,
        );
      }
    } else if (
      row.puntaje_porcentaje !== null &&
      row.puntaje_porcentaje !== undefined
    ) {
      puntajesPorCodigo[codigo] = Number(row.puntaje_porcentaje);
    }
  }

  const cfgMap = new Map<string, unknown>();
  for (const c of cfgRows ?? []) {
    cfgMap.set(String(c.clave), c.valor);
  }

  const consol = consolidarTalento({
    puntajesPorCodigo,
    riesgoBarrerasPct,
    pesos: parsePesosEvaluaciones(cfgMap.get("pesos_evaluaciones")),
    cortesNineBox: parseCortesNineBox(cfgMap.get("cortes_nine_box")),
    umbralesReadiness: parseUmbralesReadiness(cfgMap.get("umbrales_readiness")),
    umbralesBrecha: parseUmbralesBrecha(cfgMap.get("umbrales_brecha")),
  });

  if (
    consol.potencialPct === null &&
    consol.desempenoPct === null &&
    consol.riesgoBarrerasPct === null &&
    !riesgoBarrerasDatoFaltante
  ) {
    return {
      ok: true,
      updated: false,
      message: "Sin evaluaciones completadas suficientes para consolidar.",
    };
  }

  const detalleConsolidacion = {
    puntajes_por_codigo: puntajesPorCodigo,
    riesgo_barreras_pct: riesgoBarrerasPct,
    riesgo_barreras_dato_faltante: riesgoBarrerasDatoFaltante,
    advertencias,
    actualizado_at: new Date().toISOString(),
  };

  if (existing) {
    const updatePayload = existing.ajustado_manual
      ? {
          potencial_pct: consol.potencialPct,
          desempeno_pct: consol.desempenoPct,
          riesgo_barreras_pct: consol.riesgoBarrerasPct,
          cuadrante_auto: consol.cuadranteNineBox,
          readiness_auto: consol.readiness,
          brecha_auto: consol.brecha,
          detalle_consolidacion: detalleConsolidacion,
        }
      : {
          puesto_objetivo: puestoObjetivo,
          potencial_pct: consol.potencialPct,
          desempeno_pct: consol.desempenoPct,
          riesgo_barreras_pct: consol.riesgoBarrerasPct,
          cuadrante_nine_box: consol.cuadranteNineBox,
          cuadrante_auto: consol.cuadranteNineBox,
          readiness: consol.readiness,
          readiness_auto: consol.readiness,
          brecha: consol.brecha,
          brecha_auto: consol.brecha,
          detalle_consolidacion: detalleConsolidacion,
        };

    const { error } = await supabase
      .from("resultados_talento")
      .update(updatePayload)
      .eq("id", existing.id);
    if (error) return { ok: false, updated: false, message: error.message };
    return { ok: true, updated: true };
  }

  const { error } = await supabase.from("resultados_talento").insert({
    colaborador_id: post.colaborador_id,
    postulacion_id: post.id,
    puesto_objetivo: puestoObjetivo,
    potencial_pct: consol.potencialPct,
    desempeno_pct: consol.desempenoPct,
    riesgo_barreras_pct: consol.riesgoBarrerasPct,
    cuadrante_nine_box: consol.cuadranteNineBox,
    cuadrante_auto: consol.cuadranteNineBox,
    readiness: consol.readiness,
    readiness_auto: consol.readiness,
    brecha: consol.brecha,
    brecha_auto: consol.brecha,
    ajustado_manual: false,
    detalle_consolidacion: detalleConsolidacion,
  });

  if (error) return { ok: false, updated: false, message: error.message };
  return { ok: true, updated: true };
}
