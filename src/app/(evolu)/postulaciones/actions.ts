"use server";

import { revalidatePath } from "next/cache";
import type {
  MotivoDescarte,
  RolUsuario,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type PostulacionActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

const VALID_MOTIVOS = new Set<MotivoDescarte>([
  "antiguedad",
  "puesto",
  "memorandum_grave",
  "memorandum_leve_6m",
  "edad",
  "formacion",
  "otro",
]);

export async function revisarPostulacionAction(
  _prevState: PostulacionActionResult,
  formData: FormData,
): Promise<PostulacionActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return { ok: false, error: "Sesión expirada. Inicia sesión nuevamente." };
    }

    const { data: sysUser } = await supabase
      .from("usuarios_sistema")
      .select("id, rol, activo")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    const rol = sysUser?.rol as RolUsuario | undefined;
    if (!sysUser?.activo || (rol !== "admin" && rol !== "desarrollador")) {
      return {
        ok: false,
        error:
          "Solo Administrador o Equipo de Desarrollo (D&A) puede aprobar o rechazar postulaciones.",
      };
    }

    const postulacionId = String(formData.get("postulacion_id") ?? "").trim();
    const decision = String(formData.get("decision") ?? "").trim();
    const motivo = String(formData.get("motivo_descarte") ?? "").trim();
    const observacion = String(formData.get("observacion_da") ?? "").trim();

    if (!postulacionId) {
      return { ok: false, error: "Solicitud no especificada." };
    }

    if (decision !== "aprobar" && decision !== "rechazar") {
      return { ok: false, error: "Acción de revisión no válida." };
    }

    if (decision === "rechazar" && !VALID_MOTIVOS.has(motivo as MotivoDescarte)) {
      return {
        ok: false,
        error: "Debes seleccionar un motivo de descarte estandarizado.",
      };
    }

    const { data: postulacion, error: fetchErr } = await supabase
      .from("postulaciones")
      .select("id, codigo_solicitud, colaborador_id, encargado_asignado_id")
      .eq("id", postulacionId)
      .single();

    if (fetchErr || !postulacion) {
      return { ok: false, error: "No se encontró la postulación." };
    }

    const nowIso = new Date().toISOString();
    const nextEstado = decision === "aprobar" ? "aprobada" : "rechazada";

    const { error: updateErr } = await supabase
      .from("postulaciones")
      .update({
        estado: nextEstado,
        motivo_descarte: decision === "rechazar" ? motivo : null,
        observacion_da: observacion || null,
        revisado_at: nowIso,
      })
      .eq("id", postulacionId);

    if (updateErr) {
      return { ok: false, error: updateErr.message };
    }

    // Al aprobar, habilitar automáticamente los instrumentos activos con ventana de 7 días
    if (decision === "aprobar") {
      const { data: instrumentos } = await supabase
        .from("evaluaciones_instrumentos")
        .select("id, codigo, responsable_rol")
        .eq("activo", true);

      if (instrumentos && instrumentos.length > 0) {
        const limiteIso = new Date(
          Date.now() + 7 * 24 * 60 * 60 * 1000,
        ).toISOString();

        const rowsToInsert = instrumentos.map((inst) => ({
          postulacion_id: postulacion.id,
          colaborador_id: postulacion.colaborador_id,
          instrumento_id: inst.id,
          evaluador_id:
            inst.codigo === "EVA-003"
              ? postulacion.encargado_asignado_id
              : null,
          estado: "pendiente",
          fecha_inicio_habilitacion: nowIso,
          fecha_limite: limiteIso,
        }));

        await supabase.from("evaluaciones_asignaciones").upsert(rowsToInsert, {
          onConflict: "postulacion_id,instrumento_id",
          ignoreDuplicates: true,
        });
      }
    }

    revalidatePath("/postulaciones");
    revalidatePath("/dashboard-postulaciones");
    revalidatePath("/evaluaciones");
    revalidatePath("/", "layout");

    return {
      ok: true,
      message:
        decision === "aprobar"
          ? `Solicitud ${postulacion.codigo_solicitud} aprobada. Se habilitaron las evaluaciones (plazo 7 días).`
          : `Solicitud ${postulacion.codigo_solicitud} rechazada y registrada en el historial.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo procesar la revisión.",
    };
  }
}
