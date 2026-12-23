"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import type { EstadoOportunidad } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type OportunidadActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

const VALID_ESTADOS = new Set<EstadoOportunidad>([
  "borrador",
  "abierta",
  "cerrada",
]);

function generateCodigoVacante(): string {
  return `VAC-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export interface GuardarOportunidadInput {
  id?: string | null;
  titulo: string;
  puestoObjetivo: string;
  rutaId?: string | null;
  cupos: number;
  area: string;
  agenciaSede: string;
  ubicacionCobertura?: string;
  fechaInicio: string;
  fechaFin: string;
  estado: EstadoOportunidad;
  responsableConvocatoria?: string;
  descripcionGeneral: string;
  objetivoProposito: string;
  funcionesPrincipales: string;
  perfilExperiencia: string;
  jornadaTurno?: string;
  beneficiosDesarrollo?: string;
}

export async function guardarOportunidadAction(
  input: GuardarOportunidadInput,
): Promise<OportunidadActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) {
      return {
        ok: false,
        error: "No tienes permisos para gestionar oportunidades internas.",
      };
    }

    const titulo = input.titulo.trim();
    const puestoObjetivo = input.puestoObjetivo.trim();
    const area = input.area.trim();
    const agenciaSede = input.agenciaSede.trim();
    const areaSede = [area, agenciaSede].filter(Boolean).join(" / ") || "Nacional";
    const fechaInicio = input.fechaInicio.trim();
    const fechaFin = input.fechaFin.trim();
    const cupos = Math.max(1, Math.round(Number(input.cupos) || 1));
    const estado = VALID_ESTADOS.has(input.estado) ? input.estado : "borrador";
    const rutaId = input.rutaId?.trim() || null;

    const descripcionGeneral = input.descripcionGeneral.trim();
    const objetivoProposito = input.objetivoProposito.trim();
    const funcionesPrincipales = input.funcionesPrincipales.trim();
    const perfilExperiencia = input.perfilExperiencia.trim();

    if (!titulo || !puestoObjetivo || !fechaInicio || !fechaFin) {
      return {
        ok: false,
        error:
          "Completa título, puesto objetivo, fecha de apertura y fecha de cierre.",
      };
    }

    if (fechaFin < fechaInicio) {
      return {
        ok: false,
        error: "La fecha de cierre no puede ser anterior a la fecha de apertura.",
      };
    }

    if (
      !descripcionGeneral ||
      !objetivoProposito ||
      !funcionesPrincipales ||
      !perfilExperiencia
    ) {
      return {
        ok: false,
        error:
          "Completa todos los campos obligatorios de la Ficha pública para el colaborador.",
      };
    }

    const payload = {
      titulo,
      puesto_objetivo: puestoObjetivo,
      ruta_id: rutaId,
      cupos,
      area_sede: areaSede,
      ubicacion_cobertura: input.ubicacionCobertura?.trim() || null,
      responsable_convocatoria: input.responsableConvocatoria?.trim() || null,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      estado,
      descripcion_general: descripcionGeneral,
      objetivo_proposito: objetivoProposito,
      funciones_principales: funcionesPrincipales,
      perfil_experiencia: perfilExperiencia,
      jornada_turno: input.jornadaTurno?.trim() || null,
      beneficios_desarrollo: input.beneficiosDesarrollo?.trim() || null,
    };

    const supabase = await createClient();

    if (input.id) {
      const { error } = await supabase
        .from("oportunidades_internas")
        .update(payload)
        .eq("id", input.id);

      if (error) {
        return { ok: false, error: error.message };
      }

      revalidatePath("/oportunidades");
      revalidatePath("/postulaciones");
      return {
        ok: true,
        message: `Oportunidad "${titulo}" actualizada correctamente.`,
      };
    }

    const codigoVacante = generateCodigoVacante();
    const { error } = await supabase.from("oportunidades_internas").insert({
      codigo_vacante: codigoVacante,
      ...payload,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/oportunidades");
    revalidatePath("/postulaciones");
    return {
      ok: true,
      message: `Oportunidad "${titulo}" (${codigoVacante}) creada correctamente.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo guardar la oportunidad.",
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

    if (!VALID_ESTADOS.has(nextEstado)) {
      return { ok: false, error: "Estado no válido." };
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
    revalidatePath("/postulaciones");
    return {
      ok: true,
      message: `Estado actualizado a ${nextEstado.toUpperCase()}.`,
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
