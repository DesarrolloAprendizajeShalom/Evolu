"use server";

import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import type { RolUsuario } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type RutaActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

async function requireStaff(allowedRoles: RolUsuario[]) {
  const access = await checkModuleAccess(allowedRoles);
  if (!access.allowed || !access.systemUser) {
    throw new Error(
      "Acceso denegado. No tienes permisos para modificar rutas de carrera.",
    );
  }
  return access.systemUser;
}

export async function saveRutasLoteAction(input: {
  puestoDestino: string;
  puestosOrigen: string[];
  antiguedadMinMeses: number;
  edadMin: number;
  edadMax: number;
  requiereSinMemoGrave: boolean;
  requiereSinMemoLeve6m: boolean;
}): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin", "desarrollador"]);

    const puestoDestino = input.puestoDestino.trim();
    if (!puestoDestino) {
      return {
        ok: false,
        error: "Selecciona o escribe el puesto destino de la ruta.",
      };
    }

    const origenesUnicos = Array.from(
      new Set(input.puestosOrigen.map((p) => p.trim()).filter(Boolean)),
    );

    if (origenesUnicos.length === 0) {
      return {
        ok: false,
        error: "Selecciona al menos un puesto origen habilitado para postular.",
      };
    }

    const antiguedad = Math.max(0, Math.round(input.antiguedadMinMeses || 0));
    const edadMin = Math.max(18, Math.round(input.edadMin || 18));
    const edadMax = Math.max(edadMin, Math.round(input.edadMax || 65));

    const payload = origenesUnicos.map((origen) => ({
      puesto_origen: origen,
      puesto_destino: puestoDestino,
      antiguedad_min_meses: antiguedad,
      edad_min: edadMin,
      edad_max: edadMax,
      requiere_sin_memo_grave: Boolean(input.requiereSinMemoGrave),
      requiere_sin_memo_leve_6m: Boolean(input.requiereSinMemoLeve6m),
      activa: true,
    }));

    const supabase = await createClient();
    const { error } = await supabase
      .from("rutas_carrera")
      .upsert(payload, { onConflict: "puesto_origen,puesto_destino" });

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/rutas-evaluaciones");
    revalidatePath("/oportunidades");

    return {
      ok: true,
      message: `Se habilitaron ${origenesUnicos.length} puesto(s) origen para postular a "${puestoDestino}".`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudieron guardar las rutas seleccionadas.",
    };
  }
}

export async function toggleRutaActivaAction(
  rutaId: string,
  nextActiva: boolean,
): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin", "desarrollador"]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("rutas_carrera")
      .update({ activa: nextActiva })
      .eq("id", rutaId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/rutas-evaluaciones");
    revalidatePath("/oportunidades");
    return {
      ok: true,
      message: nextActiva ? "Ruta activada." : "Ruta pausada.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo actualizar la ruta.",
    };
  }
}

export async function updateRutaCriteriosAction(
  rutaId: string,
  input: {
    antiguedadMinMeses: number;
    edadMin: number;
    edadMax: number;
    requiereSinMemoGrave: boolean;
    requiereSinMemoLeve6m: boolean;
  },
): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin", "desarrollador"]);
    const antiguedad = Math.max(0, Math.round(input.antiguedadMinMeses || 0));
    const edadMin = Math.max(18, Math.round(input.edadMin || 18));
    const edadMax = Math.max(edadMin, Math.round(input.edadMax || 65));

    const supabase = await createClient();
    const { error } = await supabase
      .from("rutas_carrera")
      .update({
        antiguedad_min_meses: antiguedad,
        edad_min: edadMin,
        edad_max: edadMax,
        requiere_sin_memo_grave: Boolean(input.requiereSinMemoGrave),
        requiere_sin_memo_leve_6m: Boolean(input.requiereSinMemoLeve6m),
      })
      .eq("id", rutaId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/rutas-evaluaciones");
    revalidatePath("/oportunidades");
    return { ok: true, message: "Criterios de ruta actualizados." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudieron actualizar los criterios.",
    };
  }
}

export async function deleteRutaAction(
  rutaId: string,
): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin"]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("rutas_carrera")
      .delete()
      .eq("id", rutaId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/rutas-evaluaciones");
    revalidatePath("/oportunidades");
    return { ok: true, message: "Ruta eliminada correctamente." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo eliminar la ruta.",
    };
  }
}
