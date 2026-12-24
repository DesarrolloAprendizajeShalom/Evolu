"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import { normalizeDni } from "@/lib/auth-identifiers";
import type {
  CategoriaPdi702010,
  DecisionFinalPdi,
  EstadoAlertaPdi,
  EstadoPdi,
  EstadoPdiAccion,
  PlanDesarrolloAccionItem,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type DesarrolloActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

const VALID_ESTADOS = new Set<EstadoPdi>([
  "pendiente",
  "activo",
  "en_riesgo",
  "cerrado",
]);
const VALID_DECISIONES = new Set<DecisionFinalPdi>([
  "en_proceso",
  "promovido",
  "banco_sucesion",
  "no_promovido",
  "cerrado",
]);
const VALID_ALERTAS = new Set<EstadoAlertaPdi>([
  "en_ruta",
  "en_riesgo",
  "atrasado",
  "cerrado",
]);

function normalizeAcciones(
  items?: Array<{
    id?: string;
    titulo: string;
    responsable?: string;
    fecha_meta?: string;
    completada?: boolean;
  }>,
): PlanDesarrolloAccionItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((a) => ({
      id: a.id?.trim() || crypto.randomUUID().slice(0, 8),
      titulo: String(a.titulo ?? "").trim(),
      responsable: a.responsable?.trim() || "",
      fecha_meta: a.fecha_meta?.trim() || "",
      completada: Boolean(a.completada),
    }))
    .filter((a) => a.titulo.length > 0);
}

function calcAvanceAcciones(
  a70: PlanDesarrolloAccionItem[],
  a20: PlanDesarrolloAccionItem[],
  a10: PlanDesarrolloAccionItem[],
): number | null {
  const all = [...a70, ...a20, ...a10];
  if (all.length === 0) return null;
  const done = all.filter((x) => x.completada).length;
  return Math.round((done / all.length) * 100);
}

function revalidatePdiRoutes(colaboradorId?: string) {
  revalidatePath("/desarrollo");
  revalidatePath("/seguimiento");
  revalidatePath("/sucesion");
  revalidatePath("/postulaciones");
  revalidatePath("/nine-box");
  revalidatePath("/talento");
  if (colaboradorId) {
    revalidatePath(`/talento/${colaboradorId}`);
  }
  revalidatePath("/");
}

const VALID_CAT_70_20_10 = new Set<CategoriaPdi702010>(["70", "20", "10"]);
const VALID_ESTADO_ACCION = new Set<EstadoPdiAccion>([
  "pendiente",
  "en_curso",
  "completada",
  "en_riesgo",
  "cancelada",
]);

async function recalcularAvanceDesdeAccionesEstructuradas(
  supabase: Awaited<ReturnType<typeof createClient>>,
  planId: string,
): Promise<string | undefined> {
  const [{ data: acciones }, { data: plan }] = await Promise.all([
    supabase
      .from("pdi_acciones")
      .select("estado_accion")
      .eq("plan_id", planId),
    supabase
      .from("planes_desarrollo")
      .select("colaborador_id")
      .eq("id", planId)
      .maybeSingle(),
  ]);

  const activas = (acciones ?? []).filter(
    (a) => a.estado_accion !== "cancelada",
  );
  if (activas.length > 0) {
    const done = activas.filter((a) => a.estado_accion === "completada").length;
    const pct = Math.round((done / activas.length) * 100);
    await supabase
      .from("planes_desarrollo")
      .update({ avance_pct: pct })
      .eq("id", planId);
  }
  return plan?.colaborador_id ? String(plan.colaborador_id) : undefined;
}

export async function crearPdiAccionAction(input: {
  planId?: string;
  colaboradorId?: string;
  snapshotOrigenId?: string | null;
  competenciaId?: string | null;
  brechaDetectada: string;
  categoria702010: CategoriaPdi702010;
  objetivoDesarrollo: string;
  accionConcreta: string;
  responsableMentor: string;
  responsableId?: string | null;
  fechaInicio: string;
  fechaObjetivo: string;
  indicadorCumplimiento: string;
  evidenciaAvance?: string | null;
  requiereReevaluacion?: boolean;
}): Promise<DesarrolloActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) {
      return {
        ok: false,
        error: "Solo Administrador y Equipo D&A pueden crear acciones PDI.",
      };
    }

    if (!VALID_CAT_70_20_10.has(input.categoria702010)) {
      return { ok: false, error: "Categoría 70/20/10 no válida." };
    }
    const brecha = input.brechaDetectada.trim();
    const objetivo = input.objetivoDesarrollo.trim();
    const accion = input.accionConcreta.trim();
    const mentor = input.responsableMentor.trim();
    const indicador = input.indicadorCumplimiento.trim();
    if (!brecha || !objetivo || !accion || !mentor || !indicador) {
      return {
        ok: false,
        error:
          "Completa brecha, objetivo, acción concreta, responsable/mentor e indicador de cumplimiento.",
      };
    }
    if (!input.fechaInicio || !input.fechaObjetivo) {
      return {
        ok: false,
        error: "Las fechas de inicio y objetivo son obligatorias.",
      };
    }
    if (input.fechaObjetivo < input.fechaInicio) {
      return {
        ok: false,
        error: "La fecha objetivo no puede ser anterior a la fecha de inicio.",
      };
    }

    const supabase = await createClient();
    let planId = input.planId?.trim() || "";
    let colaboradorId = input.colaboradorId?.trim() || "";

    if (!planId) {
      if (!colaboradorId) {
        return {
          ok: false,
          error: "Selecciona un plan existente o un colaborador.",
        };
      }
      const { data: existingPlan } = await supabase
        .from("planes_desarrollo")
        .select("id")
        .eq("colaborador_id", colaboradorId)
        .in("estado", ["pendiente", "activo", "en_riesgo"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingPlan) {
        planId = existingPlan.id;
      } else {
        const { data: newPlan, error: npErr } = await supabase
          .from("planes_desarrollo")
          .insert({
            colaborador_id: colaboradorId,
            brecha_objetivo: brecha,
            estado: "activo",
            avance_pct: 0,
            fecha_inicio: input.fechaInicio,
            fecha_fin: input.fechaObjetivo,
            decision_final: "en_proceso",
          })
          .select("id")
          .single();
        if (npErr || !newPlan) {
          return {
            ok: false,
            error: npErr?.message ?? "No se pudo crear el plan PDI contenedor.",
          };
        }
        planId = newPlan.id;
      }
    }

    const { error: insErr } = await supabase.from("pdi_acciones").insert({
      plan_id: planId,
      snapshot_origen_id: input.snapshotOrigenId || null,
      competencia_id: input.competenciaId || null,
      brecha_detectada: brecha,
      categoria_70_20_10: input.categoria702010,
      objetivo_desarrollo: objetivo,
      accion_concreta: accion,
      responsable_mentor: mentor,
      responsable_id: input.responsableId || null,
      fecha_inicio: input.fechaInicio,
      fecha_objetivo: input.fechaObjetivo,
      indicador_cumplimiento: indicador,
      evidencia_avance: input.evidenciaAvance?.trim() || null,
      estado_accion: "pendiente",
      requiere_reevaluacion: input.requiereReevaluacion ?? true,
    });

    if (insErr) return { ok: false, error: insErr.message };

    const ownerColab = await recalcularAvanceDesdeAccionesEstructuradas(
      supabase,
      planId,
    );
    colaboradorId = ownerColab ?? colaboradorId;

    revalidatePdiRoutes(colaboradorId || undefined);
    return { ok: true, message: "Acción PDI registrada correctamente." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo crear la acción PDI.",
    };
  }
}

export async function editarPdiAccionAction(input: {
  id: string;
  competenciaId?: string | null;
  brechaDetectada: string;
  categoria702010: CategoriaPdi702010;
  objetivoDesarrollo: string;
  accionConcreta: string;
  responsableMentor: string;
  responsableId?: string | null;
  fechaInicio: string;
  fechaObjetivo: string;
  indicadorCumplimiento: string;
  evidenciaAvance?: string | null;
  estadoAccion: EstadoPdiAccion;
  requiereReevaluacion: boolean;
}): Promise<DesarrolloActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) return { ok: false, error: "Acceso denegado." };

    if (!VALID_CAT_70_20_10.has(input.categoria702010)) {
      return { ok: false, error: "Categoría 70/20/10 no válida." };
    }
    if (!VALID_ESTADO_ACCION.has(input.estadoAccion)) {
      return { ok: false, error: "Estado de acción no válido." };
    }
    if (input.fechaObjetivo < input.fechaInicio) {
      return {
        ok: false,
        error: "La fecha objetivo no puede ser anterior a la fecha de inicio.",
      };
    }
    const brecha = input.brechaDetectada.trim();
    const objetivo = input.objetivoDesarrollo.trim();
    const accion = input.accionConcreta.trim();
    const mentor = input.responsableMentor.trim();
    const indicador = input.indicadorCumplimiento.trim();
    if (!brecha || !objetivo || !accion || !mentor || !indicador) {
      return { ok: false, error: "Todos los campos obligatorios deben estar completos." };
    }

    const supabase = await createClient();
    const { data: updated, error } = await supabase
      .from("pdi_acciones")
      .update({
        competencia_id: input.competenciaId || null,
        brecha_detectada: brecha,
        categoria_70_20_10: input.categoria702010,
        objetivo_desarrollo: objetivo,
        accion_concreta: accion,
        responsable_mentor: mentor,
        responsable_id: input.responsableId || null,
        fecha_inicio: input.fechaInicio,
        fecha_objetivo: input.fechaObjetivo,
        indicador_cumplimiento: indicador,
        evidencia_avance: input.evidenciaAvance?.trim() || null,
        estado_accion: input.estadoAccion,
        requiere_reevaluacion: Boolean(input.requiereReevaluacion),
      })
      .eq("id", input.id)
      .select("plan_id")
      .single();

    if (error || !updated) {
      return { ok: false, error: error?.message ?? "Acción PDI no encontrada." };
    }

    const colabId = await recalcularAvanceDesdeAccionesEstructuradas(
      supabase,
      updated.plan_id,
    );
    revalidatePdiRoutes(colabId);
    return { ok: true, message: "Acción PDI actualizada." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo actualizar la acción PDI.",
    };
  }
}

export async function cambiarEstadoPdiAccionAction(input: {
  id: string;
  estadoAccion: EstadoPdiAccion;
  evidenciaAvance?: string | null;
}): Promise<DesarrolloActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) return { ok: false, error: "Acceso denegado." };
    if (!VALID_ESTADO_ACCION.has(input.estadoAccion)) {
      return { ok: false, error: "Estado de acción no válido." };
    }

    const supabase = await createClient();
    const patch: Record<string, unknown> = {
      estado_accion: input.estadoAccion,
    };
    if (input.evidenciaAvance !== undefined) {
      patch.evidencia_avance = input.evidenciaAvance?.trim() || null;
    }

    const { data: updated, error } = await supabase
      .from("pdi_acciones")
      .update(patch)
      .eq("id", input.id)
      .select("plan_id")
      .single();

    if (error || !updated) {
      return { ok: false, error: error?.message ?? "Acción PDI no encontrada." };
    }

    const colabId = await recalcularAvanceDesdeAccionesEstructuradas(
      supabase,
      updated.plan_id,
    );
    revalidatePdiRoutes(colabId);
    return { ok: true, message: "Estado de acción PDI actualizado." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Error al cambiar el estado.",
    };
  }
}

export async function eliminarPdiAccionAction(
  id: string,
): Promise<DesarrolloActionResult> {
  try {
    const access = await checkModuleAccess(["admin"]);
    if (!access.allowed) {
      return {
        ok: false,
        error: "Solo el Administrador puede eliminar acciones PDI.",
      };
    }

    const supabase = await createClient();
    const { data: row } = await supabase
      .from("pdi_acciones")
      .select("plan_id")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase.from("pdi_acciones").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };

    const colabId = row?.plan_id
      ? await recalcularAvanceDesdeAccionesEstructuradas(supabase, row.plan_id)
      : undefined;
    revalidatePdiRoutes(colabId);
    return { ok: true, message: "Acción PDI eliminada." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo eliminar la acción.",
    };
  }
}

export async function crearPdiAction(input: {
  dni?: string;
  colaboradorId?: string;
  postulacionId?: string | null;
  resultadoTalentoId?: string | null;
  brechaObjetivo: string;
  fechaInicio?: string;
  fechaFin?: string;
  reevaluacionFecha?: string;
  acciones70: PlanDesarrolloAccionItem[];
  acciones20: PlanDesarrolloAccionItem[];
  acciones10: PlanDesarrolloAccionItem[];
  observaciones?: string;
}): Promise<DesarrolloActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) {
      return { ok: false, error: "Acceso denegado." };
    }

    const supabase = await createClient();
    let colaboradorId = input.colaboradorId?.trim() || "";

    if (!colaboradorId && input.dni) {
      const dni = normalizeDni(input.dni);
      const { data: colab } = await supabase
        .from("padron_colaboradores")
        .select("id")
        .eq("dni", dni)
        .maybeSingle();
      if (!colab) {
        return {
          ok: false,
          error: `No se encontró un colaborador con documento ${dni} en el padrón.`,
        };
      }
      colaboradorId = colab.id;
    }

    if (!colaboradorId) {
      return {
        ok: false,
        error: "Selecciona un colaborador o ingresa su DNI/CE.",
      };
    }

    const a70 = normalizeAcciones(input.acciones70);
    const a20 = normalizeAcciones(input.acciones20);
    const a10 = normalizeAcciones(input.acciones10);
    const avanceAuto = calcAvanceAcciones(a70, a20, a10) ?? 0;

    const { error } = await supabase.from("planes_desarrollo").insert({
      colaborador_id: colaboradorId,
      postulacion_id: input.postulacionId || null,
      resultado_talento_id: input.resultadoTalentoId || null,
      brecha_objetivo: input.brechaObjetivo.trim() || null,
      acciones_70: a70,
      acciones_20: a20,
      acciones_10: a10,
      estado: "activo",
      avance_pct: avanceAuto,
      fecha_inicio: input.fechaInicio || null,
      fecha_fin: input.fechaFin || null,
      reevaluacion_fecha: input.reevaluacionFecha || null,
      decision_final: "en_proceso",
      observaciones: input.observaciones?.trim() || null,
    });

    if (error) return { ok: false, error: error.message };

    if (input.postulacionId) {
      await supabase
        .from("postulaciones")
        .update({
          etapa_actual: "desarrollo",
          estado_expediente: "en_desarrollo",
        })
        .eq("id", input.postulacionId);
    }

    revalidatePdiRoutes();
    return {
      ok: true,
      message: "Plan de Desarrollo 70/20/10 creado correctamente.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear el PDI.",
    };
  }
}

export async function actualizarPdiAction(input: {
  id: string;
  estado: EstadoPdi;
  avancePctManual?: number;
  brechaObjetivo?: string;
  acciones70: PlanDesarrolloAccionItem[];
  acciones20: PlanDesarrolloAccionItem[];
  acciones10: PlanDesarrolloAccionItem[];
  reevaluacionFecha?: string;
  decisionFinal?: DecisionFinalPdi | "";
  observaciones?: string;
}): Promise<DesarrolloActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) return { ok: false, error: "Acceso denegado." };

    const a70 = normalizeAcciones(input.acciones70);
    const a20 = normalizeAcciones(input.acciones20);
    const a10 = normalizeAcciones(input.acciones10);
    const avanceCalc = calcAvanceAcciones(a70, a20, a10);
    const avanceFinal = Math.max(
      0,
      Math.min(100, avanceCalc ?? Math.round(input.avancePctManual ?? 0)),
    );
    const estado = VALID_ESTADOS.has(input.estado) ? input.estado : "activo";
    const decision =
      input.decisionFinal && VALID_DECISIONES.has(input.decisionFinal)
        ? input.decisionFinal
        : null;

    const supabase = await createClient();
    const { data: plan, error } = await supabase
      .from("planes_desarrollo")
      .update({
        estado,
        avance_pct: avanceFinal,
        brecha_objetivo: input.brechaObjetivo?.trim() || null,
        acciones_70: a70,
        acciones_20: a20,
        acciones_10: a10,
        reevaluacion_fecha: input.reevaluacionFecha || null,
        decision_final: decision,
        observaciones: input.observaciones?.trim() || null,
      })
      .eq("id", input.id)
      .select("postulacion_id")
      .single();

    if (error) return { ok: false, error: error.message };

    if (plan?.postulacion_id && decision === "promovido") {
      await supabase
        .from("postulaciones")
        .update({ etapa_actual: "promovida", estado_expediente: "promovida" })
        .eq("id", plan.postulacion_id);
    }

    revalidatePdiRoutes();
    return {
      ok: true,
      message: `PDI actualizado (${avanceFinal}% de avance).`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo actualizar el PDI.",
    };
  }
}

export async function agregarSeguimientoPdiAction(input: {
  planId: string;
  fecha: string;
  avancePct: number;
  notas: string;
  estadoAlerta: EstadoAlertaPdi;
}): Promise<DesarrolloActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed || !access.systemUser) {
      return { ok: false, error: "Acceso denegado." };
    }

    const notas = input.notas.trim();
    if (!notas) {
      return { ok: false, error: "Ingresa las notas del seguimiento." };
    }

    const avancePct = Math.max(0, Math.min(100, Math.round(input.avancePct)));
    const estadoAlerta = VALID_ALERTAS.has(input.estadoAlerta)
      ? input.estadoAlerta
      : "en_ruta";

    const supabase = await createClient();
    const { error } = await supabase.from("pdi_seguimientos").insert({
      plan_id: input.planId,
      fecha: input.fecha || new Date().toISOString().slice(0, 10),
      responsable_id: access.systemUser.id,
      avance_pct: avancePct,
      notas,
      estado_alerta: estadoAlerta,
    });

    if (error) return { ok: false, error: error.message };

    await supabase
      .from("planes_desarrollo")
      .update({
        avance_pct: avancePct,
        ...(estadoAlerta === "en_riesgo" || estadoAlerta === "atrasado"
          ? { estado: "en_riesgo" }
          : estadoAlerta === "cerrado"
            ? { estado: "cerrado" }
            : {}),
      })
      .eq("id", input.planId);

    revalidatePdiRoutes();
    return { ok: true, message: "Seguimiento registrado en el PDI." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo registrar el seguimiento.",
    };
  }
}
