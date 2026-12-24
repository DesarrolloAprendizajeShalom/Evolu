"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import { normalizeDni } from "@/lib/auth-identifiers";
import type {
  DecisionFinalPdi,
  EstadoAlertaPdi,
  EstadoPdi,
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

function revalidatePdiRoutes() {
  revalidatePath("/desarrollo");
  revalidatePath("/seguimiento");
  revalidatePath("/sucesion");
  revalidatePath("/postulaciones");
  revalidatePath("/");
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
