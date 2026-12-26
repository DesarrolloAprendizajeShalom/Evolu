"use server";

import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import { CUADRANTES_POR_CODIGO } from "@/lib/nine-box/constants";
import type { CodigoCuadranteNineBox } from "@/lib/nine-box/types";
import type { Readiness } from "@/lib/supabase/database.types";
import {
  getFichaTalentoData,
  type FichaTalentoLoadResult,
} from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/server";

export interface TalentoActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

const VALID_READINESS = new Set<Readiness>([
  "ready_now",
  "ready_soon",
  "ready_later",
  "not_ready",
]);

/**
 * Carga segura de la Ficha de Talento individual desde el Drawer de Nine Box.
 * Aplica el mismo RBAC estricto en servidor que /talento/[colaboradorId].
 */
export async function obtenerFichaTalentoAction(
  colaboradorId: string,
): Promise<FichaTalentoLoadResult> {
  return getFichaTalentoData(colaboradorId);
}

/**
 * Ajuste manual auditado de un snapshot en nine_box_snapshots.
 * Permitido únicamente para 'admin' y 'desarrollador'; rechaza si el ciclo está 'cerrado'.
 */
export async function ajustarSnapshotAction(input: {
  snapshotId: string;
  cuadranteAjustado: string | null;
  readinessAjustado: Readiness | null;
  justificacionAjuste: string;
}): Promise<TalentoActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed || !access.systemUser || !access.rol) {
      return {
        ok: false,
        error:
          "Solo Administrador y Equipo D&A pueden ajustar manualmente un snapshot Nine Box.",
      };
    }

    const justificacion = input.justificacionAjuste.trim();
    if (justificacion.length < 10) {
      return {
        ok: false,
        error:
          "La justificación del ajuste es obligatoria (mínimo 10 caracteres).",
      };
    }

    if (
      input.cuadranteAjustado !== null &&
      input.cuadranteAjustado !== "" &&
      !(input.cuadranteAjustado in CUADRANTES_POR_CODIGO)
    ) {
      return { ok: false, error: "Cuadrante Nine Box no válido." };
    }

    if (
      input.readinessAjustado !== null &&
      !VALID_READINESS.has(input.readinessAjustado)
    ) {
      return { ok: false, error: "Readiness no válido." };
    }

    const cuadranteVal =
      input.cuadranteAjustado && input.cuadranteAjustado in CUADRANTES_POR_CODIGO
        ? (input.cuadranteAjustado as CodigoCuadranteNineBox)
        : null;

    if (cuadranteVal === null && input.readinessAjustado === null) {
      return {
        ok: false,
        error: "Selecciona al menos un cuadrante o Readiness ajustado.",
      };
    }

    const supabase = await createClient();
    const { data: snap, error: sErr } = await supabase
      .from("nine_box_snapshots")
      .select(
        "id, colaborador_id, postulacion_id, es_vigente, cuadrante_calculado, cuadrante_ajustado, readiness_calculado, readiness_ajustado, ciclo:evaluacion_ciclos (estado)",
      )
      .eq("id", input.snapshotId)
      .single();

    if (sErr || !snap) {
      return { ok: false, error: "Snapshot no encontrado." };
    }

    const cicloObj = Array.isArray(snap.ciclo) ? snap.ciclo[0] : snap.ciclo;
    if (cicloObj?.estado === "cerrado") {
      return {
        ok: false,
        error:
          "No se puede ajustar un snapshot perteneciente a un ciclo cerrado. Crea un nuevo ciclo para recalibrar.",
      };
    }

    const nowIso = new Date().toISOString();
    const { error: updErr } = await supabase
      .from("nine_box_snapshots")
      .update({
        cuadrante_ajustado: cuadranteVal,
        readiness_ajustado: input.readinessAjustado,
        justificacion_ajuste: justificacion,
        ajustado_por: access.systemUser.id,
        ajustado_at: nowIso,
      })
      .eq("id", snap.id);

    if (updErr) {
      return { ok: false, error: updErr.message };
    }

    let notaSincronizacion = "";
    if (snap.es_vigente) {
      const { data: rt } = await supabase
        .from("resultados_talento")
        .select("id, cuadrante_nine_box, readiness")
        .or(
          snap.postulacion_id
            ? `snapshot_vigente_id.eq.${snap.id},postulacion_id.eq.${snap.postulacion_id}`
            : `snapshot_vigente_id.eq.${snap.id}`,
        )
        .limit(1)
        .maybeSingle();

      if (rt) {
        if (access.rol === "admin") {
          const etiquetaCuad = cuadranteVal
            ? CUADRANTES_POR_CODIGO[cuadranteVal].etiqueta
            : rt.cuadrante_nine_box;
          const readinessFinal = input.readinessAjustado ?? rt.readiness;

          const { error: rtErr } = await supabase
            .from("resultados_talento")
            .update({
              snapshot_vigente_id: snap.id,
              cuadrante_nine_box: etiquetaCuad,
              readiness: readinessFinal,
              ajustado_manual: true,
              justificacion_ajuste: justificacion,
            })
            .eq("id", rt.id);

          if (!rtErr) {
            await supabase.from("resultados_talento_auditoria").insert({
              resultado_id: rt.id,
              usuario_id: access.systemUser.id,
              cambios: {
                snapshot_id: snap.id,
                antes: {
                  cuadrante_nine_box: rt.cuadrante_nine_box,
                  readiness: rt.readiness,
                },
                despues: {
                  cuadrante_nine_box: etiquetaCuad,
                  readiness: readinessFinal,
                },
              },
              justificacion,
            });
          } else {
            notaSincronizacion = ` (Proyección legacy no sincronizada: ${rtErr.message})`;
          }
        } else {
          notaSincronizacion =
            " (Nota: sincronizar el ajuste manual en resultados_talento/auditoría legacy requiere rol admin.)";
        }
      }
    }

    revalidatePath("/nine-box");
    revalidatePath("/talento");
    revalidatePath(`/talento/${snap.colaborador_id}`);
    revalidatePath("/desarrollo");

    return {
      ok: true,
      message: `Ajuste manual guardado en snapshot con trazabilidad.${notaSincronizacion}`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo ajustar el snapshot.",
    };
  }
}
