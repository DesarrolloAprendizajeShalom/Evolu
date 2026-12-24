"use server";

import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import { consolidarResultadoPostulacion } from "@/lib/evaluaciones/consolidacion";
import type {
  NivelBrecha,
  Readiness,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type NineBoxActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

const VALID_READINESS = new Set<Readiness>([
  "ready_now",
  "ready_soon",
  "ready_later",
  "not_ready",
]);
const VALID_BRECHA = new Set<NivelBrecha>([
  "sin_brecha",
  "moderada",
  "critica",
]);

function revalidateTalentRoutes() {
  revalidatePath("/nine-box");
  revalidatePath("/talento");
  revalidatePath("/sucesion");
  revalidatePath("/desarrollo");
  revalidatePath("/dashboard-postulaciones");
  revalidatePath("/");
}

export async function ajustarCalibracionAction(input: {
  resultadoId: string;
  cuadranteNineBox: string;
  readiness: Readiness;
  brecha: NivelBrecha;
  justificacion: string;
}): Promise<NineBoxActionResult> {
  try {
    const access = await checkModuleAccess(["admin"]);
    if (!access.allowed || !access.systemUser) {
      return {
        ok: false,
        error:
          "Solo el Administrador puede aplicar ajustes manuales de calibración Nine Box.",
      };
    }

    const justificacion = input.justificacion.trim();
    const cuadrante = input.cuadranteNineBox.trim();
    if (!cuadrante) {
      return { ok: false, error: "Selecciona un cuadrante Nine Box." };
    }
    if (!VALID_READINESS.has(input.readiness)) {
      return { ok: false, error: "Nivel de Readiness no válido." };
    }
    if (!VALID_BRECHA.has(input.brecha)) {
      return { ok: false, error: "Nivel de brecha no válido." };
    }
    if (justificacion.length < 10) {
      return {
        ok: false,
        error:
          "La justificación del comité es obligatoria (mínimo 10 caracteres).",
      };
    }

    const supabase = await createClient();
    const { data: prev, error: fetchErr } = await supabase
      .from("resultados_talento")
      .select("id, cuadrante_nine_box, readiness, brecha")
      .eq("id", input.resultadoId)
      .single();

    if (fetchErr || !prev) {
      return { ok: false, error: "Registro de talento no encontrado." };
    }

    const { error: updErr } = await supabase
      .from("resultados_talento")
      .update({
        cuadrante_nine_box: cuadrante,
        readiness: input.readiness,
        brecha: input.brecha,
        ajustado_manual: true,
        justificacion_ajuste: justificacion,
      })
      .eq("id", input.resultadoId);

    if (updErr) {
      return { ok: false, error: updErr.message };
    }

    await supabase.from("resultados_talento_auditoria").insert({
      resultado_id: input.resultadoId,
      usuario_id: access.systemUser.id,
      cambios: {
        antes: {
          cuadrante_nine_box: prev.cuadrante_nine_box,
          readiness: prev.readiness,
          brecha: prev.brecha,
        },
        despues: {
          cuadrante_nine_box: cuadrante,
          readiness: input.readiness,
          brecha: input.brecha,
        },
      },
      justificacion,
    });

    revalidateTalentRoutes();
    return {
      ok: true,
      message: "Ajuste manual guardado con trazabilidad en auditoría.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo guardar la calibración.",
    };
  }
}

export async function recalcularTodosResultadosAction(): Promise<NineBoxActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) {
      return { ok: false, error: "Acceso denegado." };
    }

    const supabase = await createClient();
    const { data: postulaciones } = await supabase
      .from("postulaciones")
      .select("id")
      .eq("estado", "aprobada");

    let actualizados = 0;
    for (const p of postulaciones ?? []) {
      const res = await consolidarResultadoPostulacion(supabase, p.id);
      if (res.ok && res.updated) actualizados += 1;
    }

    revalidateTalentRoutes();
    return {
      ok: true,
      message: `Consolidación ejecutada: ${actualizados} registro(s) actualizados desde evaluaciones completadas.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo recalcular la consolidación.",
    };
  }
}
