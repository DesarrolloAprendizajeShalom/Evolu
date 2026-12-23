"use server";

import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import type { EstadoOportunidad } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type OportunidadActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

export async function createOportunidadAction(input: {
  codigoVacante: string;
  titulo: string;
  puestoObjetivo: string;
  areaSede: string;
  fechaInicio: string;
  fechaFin: string;
  cupos: number;
}): Promise<OportunidadActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) {
      return {
        ok: false,
        error: "No tienes permisos para crear oportunidades internas.",
      };
    }

    const codigo = input.codigoVacante.trim().toUpperCase();
    const titulo = input.titulo.trim();
    const puestoObjetivo = input.puestoObjetivo.trim();
    const areaSede = input.areaSede.trim() || "Nacional";
    const fechaInicio = input.fechaInicio.trim();
    const fechaFin = input.fechaFin.trim();
    const cupos = Math.max(1, Math.round(input.cupos || 1));

    if (!codigo || !titulo || !puestoObjetivo || !fechaInicio || !fechaFin) {
      return {
        ok: false,
        error: "Completa código, título, puesto objetivo y fechas de vigencia.",
      };
    }

    if (fechaFin < fechaInicio) {
      return {
        ok: false,
        error: "La fecha de fin no puede ser menor a la fecha de inicio.",
      };
    }

    const supabase = await createClient();

    // Busca si existe al menos una ruta activa cuyo puesto_destino coincida (vínculo referencial)
    const { data: rutasActivas } = await supabase
      .from("rutas_carrera")
      .select("id, puesto_destino")
      .eq("activa", true);

    const objetivoNorm = puestoObjetivo.toUpperCase();
    const firstRuta = (rutasActivas ?? []).find(
      (r) => String(r.puesto_destino ?? "").trim().toUpperCase() === objetivoNorm,
    );

    const { error } = await supabase.from("oportunidades_internas").insert({
      codigo_vacante: codigo,
      titulo,
      puesto_objetivo: puestoObjetivo,
      area_sede: areaSede,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      cupos,
      estado: "abierta",
      ruta_id: firstRuta?.id ?? null,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/oportunidades");
    return {
      ok: true,
      message: `Oportunidad "${titulo}" (${codigo}) publicada correctamente.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo registrar la oportunidad.",
    };
  }
}

export async function toggleOportunidadEstadoAction(
  oportunidadId: string,
  nextEstado: EstadoOportunidad,
): Promise<OportunidadActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) {
      return { ok: false, error: "Acceso denegado." };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("oportunidades_internas")
      .update({ estado: nextEstado })
      .eq("id", oportunidadId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/oportunidades");
    return {
      ok: true,
      message:
        nextEstado === "abierta"
          ? "Convocatoria reabierta."
          : "Convocatoria cerrada.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo cambiar el estado de la convocatoria.",
    };
  }
}
