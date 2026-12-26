"use server";

import { revalidatePath } from "next/cache";
import { getCurrentSystemProfile } from "@/lib/auth";
import { parseReglasCalificacion } from "@/lib/evaluaciones/config";
import {
  consolidarResultadoPostulacion,
  recalcularAvancePostulacion,
} from "@/lib/evaluaciones/consolidacion";
import {
  calcularPuntajeEvaluacion,
  type ScoringPregunta,
} from "@/lib/evaluaciones/scoring";
import {
  buildSubmitEvalResponseForRole,
  construirResumenScoring,
} from "@/lib/evaluaciones/types";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  EvaluacionAlternativa,
  EvaluacionInstrumento,
  EvaluacionPregunta,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type EvalExecutionActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
  puntajeAplicado?: number;
};

export interface RespuestaSubmitInput {
  preguntaId: string;
  idPregunta: string;
  alternativaId: string;
  idAlternativa: string;
  notasEvidencia?: string;
}

function revalidateExecutionRoutes(asignacionId?: string) {
  revalidatePath("/mis-evaluaciones");
  revalidatePath("/evaluaciones");
  if (asignacionId) {
    revalidatePath(`/evaluaciones/${asignacionId}`);
  }
  revalidatePath("/postulaciones");
  revalidatePath("/talento");
  revalidatePath("/nine-box");
  revalidatePath("/dashboard-postulaciones");
  revalidatePath("/");
}

export async function iniciarEvaluacionAction(
  asignacionId: string,
): Promise<{ ok: boolean; iniciadoAt?: string; error?: string }> {
  try {
    const profile = await getCurrentSystemProfile();
    const sysUser = profile?.systemUser;
    if (!sysUser || !sysUser.activo) {
      return { ok: false, error: "Sesión no válida." };
    }

    const supabase = await createClient();
    const { data: asig, error: fetchErr } = await supabase
      .from("evaluaciones_asignaciones")
      .select("id, estado, respuestas_detalle")
      .eq("id", asignacionId)
      .maybeSingle();

    if (fetchErr || !asig) {
      return { ok: false, error: "Evaluación no encontrada o sin acceso." };
    }

    const detalle = (asig.respuestas_detalle ?? {}) as Record<string, unknown>;
    if (typeof detalle.iniciado_at === "string" && detalle.iniciado_at) {
      return { ok: true, iniciadoAt: detalle.iniciado_at };
    }

    const nowIso = new Date().toISOString();
    const adminClient = createAdminClient();
    const { error } = await adminClient
      .from("evaluaciones_asignaciones")
      .update({
        respuestas_detalle: {
          ...detalle,
          iniciado_at: nowIso,
        },
      })
      .eq("id", asignacionId)
      .neq("estado", "completada");

    if (error) {
      return { ok: false, error: error.message };
    }

    return { ok: true, iniciadoAt: nowIso };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo iniciar el intento.",
    };
  }
}

export async function enviarEvaluacionAction(input: {
  asignacionId: string;
  respuestas: RespuestaSubmitInput[];
  notasGenerales?: string;
}): Promise<EvalExecutionActionResult> {
  try {
    const profile = await getCurrentSystemProfile();
    const sysUser = profile?.systemUser;
    if (!sysUser || !sysUser.activo) {
      return { ok: false, error: "Sesión no válida." };
    }

    const supabase = await createClient();

    // 1. Obtener asignación respetando RLS por rol y agencia
    const { data: asig, error: asigErr } = await supabase
      .from("evaluaciones_asignaciones")
      .select(
        `
        id,
        postulacion_id,
        colaborador_id,
        instrumento_id,
        responsable_rol,
        estado,
        respuestas_detalle,
        instrumento:evaluaciones_instrumentos (*)
      `,
      )
      .eq("id", input.asignacionId)
      .maybeSingle();

    if (asigErr || !asig) {
      return {
        ok: false,
        error: "Asignación no encontrada o no tienes permisos para responderla.",
      };
    }

    if (asig.estado === "completada") {
      return {
        ok: false,
        error: "Esta evaluación ya fue completada previamente.",
      };
    }

    const instRaw = Array.isArray(asig.instrumento)
      ? asig.instrumento[0]
      : asig.instrumento;
    const instrumento = instRaw as EvaluacionInstrumento | null;
    if (!instrumento) {
      return { ok: false, error: "Instrumento asociado no encontrado." };
    }

    const rolRequerido = asig.responsable_rol ?? instrumento.responsable_rol;
    if (
      sysUser.rol !== "admin" &&
      sysUser.rol !== "desarrollador" &&
      sysUser.rol !== rolRequerido
    ) {
      return {
        ok: false,
        error: "Tu perfil no está habilitado para responder este instrumento.",
      };
    }

    // 2. Cargar preguntas y alternativas activas desde BD vía adminClient (tras validar pertenencia por RLS arriba;
    //    nunca confiar en puntajes del cliente ni exponer puntaje directo a postulante/evaluador vía PostgREST).
    const adminClient = createAdminClient();
    const [{ data: pregRaw }, { data: rulesRow }] = await Promise.all([
      adminClient
        .from("evaluaciones_preguntas")
        .select("*")
        .eq("instrumento_id", instrumento.id)
        .eq("estado", "ACTIVA")
        .order("orden", { ascending: true, nullsFirst: false })
        .order("id_pregunta", { ascending: true }),
      adminClient
        .from("configuracion_modelo")
        .select("valor")
        .eq("clave", "reglas_calificacion")
        .maybeSingle(),
    ]);

    const preguntasDb = (pregRaw as EvaluacionPregunta[] | null) ?? [];
    if (preguntasDb.length === 0) {
      return {
        ok: false,
        error:
          "Este instrumento aún no tiene preguntas activas cargadas en el banco.",
      };
    }

    const pregIds = preguntasDb.map((p) => p.id);
    const { data: altRaw } = await adminClient
      .from("evaluaciones_alternativas")
      .select("*")
      .in("pregunta_id", pregIds)
      .eq("estado", "ACTIVA")
      .order("orden", { ascending: true });

    const pregIdSet = new Set(pregIds);
    const altsByPregUuid = new Map<string, EvaluacionAlternativa[]>();
    for (const alt of (altRaw as EvaluacionAlternativa[] | null) ?? []) {
      if (!pregIdSet.has(alt.pregunta_id)) continue;
      const list = altsByPregUuid.get(alt.pregunta_id) ?? [];
      list.push({ ...alt, puntaje: Number(alt.puntaje) });
      altsByPregUuid.set(alt.pregunta_id, list);
    }

    const scoringPreguntas: ScoringPregunta[] = preguntasDb.map((p) => ({
      idPregunta: p.id_pregunta,
      idEvaluacion: p.id_evaluacion,
      orden: p.orden,
      dimension: p.dimension,
      dimensionNormalizada: p.dimension_normalizada,
      subdimension: p.subdimension,
      pregunta: p.pregunta,
      esCritica: p.es_critica,
      esControl: p.es_control,
      estado: p.estado,
      direccionItem: p.direccion_item,
      alternativas: (altsByPregUuid.get(p.id) ?? []).map((a) => ({
        idAlternativa: a.id_alternativa,
        idPregunta: a.id_pregunta,
        orden: a.orden,
        alternativa: a.alternativa,
        puntaje: Number(a.puntaje),
        estado: a.estado,
      })),
    }));

    const reglas = parseReglasCalificacion(rulesRow?.valor);

    // 3. Ejecutar motor puro scoring.ts con puntajes LITERALES
    const result = calcularPuntajeEvaluacion({
      instrumento: {
        codigo: instrumento.codigo,
        nombre: instrumento.nombre,
        esLecturaRiesgo:
          Boolean(instrumento.es_lectura_riesgo) ||
          instrumento.codigo === "EVA-002",
        alertaCriticaUmbral: instrumento.alerta_critica_umbral ?? null,
      },
      preguntas: scoringPreguntas,
      respuestas: input.respuestas.map((r) => ({
        idPregunta: r.idPregunta,
        idAlternativa: r.idAlternativa,
        notasEvidencia: r.notasEvidencia,
      })),
      config: {
        formula: reglas.formula,
        incluirControl: reglas.incluir_control_eva001,
        semaforoNormal: {
          verdeMin: reglas.semaforo_normal.verde_min,
          ambarMin: reglas.semaforo_normal.ambar_min,
        },
        semaforoRiesgo: {
          verdeMax: reglas.semaforo_riesgo_eva002.verde_max,
          ambarMax: reglas.semaforo_riesgo_eva002.ambar_max,
        },
        alertaCriticaPorInstrumento: reglas.alerta_critica_por_instrumento,
      },
    });

    if (result.itemsFaltantes.length > 0) {
      return {
        ok: false,
        error: `Faltan ${result.itemsFaltantes.length} pregunta(s) por responder antes de enviar (${result.itemsFaltantes
          .slice(0, 5)
          .join(", ")}${result.itemsFaltantes.length > 5 ? "..." : ""}).`,
      };
    }

    const nowIso = new Date().toISOString();
    const pregUuidByCode = new Map(preguntasDb.map((p) => [p.id_pregunta, p.id]));
    const altUuidByCode = new Map<string, string>();
    for (const list of altsByPregUuid.values()) {
      for (const a of list) {
        altUuidByCode.set(a.id_alternativa, a.id);
      }
    }

    // 4. Persistir respuestas por ítem en evaluaciones_respuestas
    const respuestasRows = result.detallesPorItem
      .map((det) => {
        const preguntaUuid = pregUuidByCode.get(det.idPregunta);
        const alternativaUuid = altUuidByCode.get(det.idAlternativa);
        if (!preguntaUuid || !alternativaUuid) return null;
        return {
          asignacion_id: asig.id,
          pregunta_id: preguntaUuid,
          alternativa_id: alternativaUuid,
          puntaje_literal: det.puntajeLiteral,
          notas_evidencia: det.notasEvidencia,
          es_alerta_critica: det.esAlertaCritica,
          respondido_at: nowIso,
        };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    if (respuestasRows.length > 0) {
      const { error: respErr } = await adminClient
        .from("evaluaciones_respuestas")
        .upsert(respuestasRows, {
          onConflict: "asignacion_id,pregunta_id",
        });
      if (respErr) {
        return { ok: false, error: respErr.message };
      }
    }

    // 5. Actualizar asignación con resultados duales y resumen completo (solo alerta si excedió duración)
    const detallePrev = (asig.respuestas_detalle ?? {}) as Record<string, unknown>;
    const duracionMin =
      instrumento.duracion_minutos && instrumento.duracion_minutos > 0
        ? instrumento.duracion_minutos
        : null;
    const iniciadoAtMs =
      typeof detallePrev.iniciado_at === "string"
        ? new Date(detallePrev.iniciado_at).getTime()
        : Number.NaN;
    const excesoSegundos =
      duracionMin && Number.isFinite(iniciadoAtMs)
        ? Math.max(
            0,
            Math.floor((Date.now() - iniciadoAtMs) / 1000) - duracionMin * 60,
          )
        : 0;

    const { data: updatedAsig, error: updErr } = await adminClient
      .from("evaluaciones_asignaciones")
      .update({
        estado: "completada",
        puntaje_porcentaje: result.porcentajeAplicado,
        puntaje_bruto_obtenido: result.puntajeObtenido,
        min_posible: result.minPosible,
        max_posible: result.maxPosible,
        puntaje_bruto_pct: result.porcentajeBruto,
        puntaje_normalizado_pct: result.porcentajeNormalizado,
        puntaje_riesgo_pct: result.porcentajeRiesgo,
        puntaje_favorable_pct: result.porcentajeFavorable,
        tiene_alerta_critica: result.tieneAlertaCritica,
        resumen_scoring: construirResumenScoring(result),
        notas_evidencia: input.notasGenerales?.trim() || null,
        respuestas_detalle: {
          ...detallePrev,
          completado_por_rol: sysUser.rol,
          completado_at: nowIso,
          items_respondidos: respuestasRows.length,
          ...(duracionMin
            ? {
                tiempo_excedido: excesoSegundos > 0,
                exceso_segundos: excesoSegundos,
              }
            : {}),
        },
        completado_at: nowIso,
      })
      .eq("id", asig.id)
      .neq("estado", "completada")
      .select("id")
      .maybeSingle();

    if (updErr) {
      return { ok: false, error: updErr.message };
    }
    if (!updatedAsig) {
      return {
        ok: false,
        error: "Esta evaluación ya fue completada previamente.",
      };
    }

    // 6. Recalcular avance de expediente y consolidación legacy independientemente del rol que envíe
    if (asig.postulacion_id) {
      await recalcularAvancePostulacion(adminClient, asig.postulacion_id);
      await consolidarResultadoPostulacion(adminClient, asig.postulacion_id);
    }

    revalidateExecutionRoutes(asig.id);

    return buildSubmitEvalResponseForRole({
      rol: sysUser.rol,
      instrumentoCodigo: instrumento.codigo,
      porcentajeAplicado: result.porcentajeAplicado,
    });
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo guardar la evaluación.",
    };
  }
}

export async function recalcularConsolidacionAction(
  postulacionId: string,
): Promise<EvalExecutionActionResult> {
  try {
    const profile = await getCurrentSystemProfile();
    const sysUser = profile?.systemUser;
    if (
      !sysUser ||
      !sysUser.activo ||
      (sysUser.rol !== "admin" && sysUser.rol !== "desarrollador")
    ) {
      return { ok: false, error: "Acceso denegado." };
    }
    const supabase = await createClient();
    await recalcularAvancePostulacion(supabase, postulacionId);
    const res = await consolidarResultadoPostulacion(supabase, postulacionId);
    revalidateExecutionRoutes();
    return {
      ok: res.ok,
      message: res.ok
        ? "Consolidación Nine Box / Readiness / Brecha recalculada."
        : res.message,
      error: res.ok ? undefined : res.message,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al recalcular.",
    };
  }
}
