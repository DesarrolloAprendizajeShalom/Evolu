"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { checkModuleAccess, getCurrentSystemProfile } from "@/lib/auth";
import { normalizarTextoClave } from "@/lib/evaluaciones/dimensions";
import {
  evaluarCriteriosElegibilidad,
  resolverEncargadoParaColaborador,
} from "@/lib/evaluaciones/programacion";
import type {
  EstadoOportunidad,
  PadronColaborador,
  RutaCarrera,
} from "@/lib/supabase/database.types";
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

export async function postularOportunidadAction(input: {
  oportunidadId: string;
  respuestasFiltro?: Array<{ pregunta: string; respuesta: string }>;
}): Promise<OportunidadActionResult> {
  try {
    const profile = await getCurrentSystemProfile();
    const sysUser = profile?.systemUser;
    if (!sysUser || !sysUser.activo) {
      return {
        ok: false,
        error: "Debes contar con una cuenta activa para postular.",
      };
    }

    const supabase = await createClient();

    // 1. Verificar interruptor global de recepción del Portal Colaborador
    const { data: portalCfg } = await supabase
      .from("configuracion_modelo")
      .select("valor")
      .eq("clave", "portal_colaborador_recepcion")
      .maybeSingle();

    const habilitado = Boolean(
      (portalCfg?.valor as { habilitado?: boolean } | null)?.habilitado,
    );
    if (!habilitado) {
      return {
        ok: false,
        error:
          "La recepción de postulaciones del Portal Colaborador se encuentra pausada.",
      };
    }

    // 2. Ubicar colaborador en el padrón ERP
    const { data: colabByUser } = await supabase
      .from("padron_colaboradores")
      .select("*")
      .eq("usuario_id", sysUser.id)
      .maybeSingle();
    let colaborador = (colabByUser as PadronColaborador | null) ?? null;

    if (!colaborador && sysUser.dni) {
      const { data: colabByDni } = await supabase
        .from("padron_colaboradores")
        .select("*")
        .eq("dni", sysUser.dni)
        .maybeSingle();
      colaborador = (colabByDni as PadronColaborador | null) ?? null;
    }

    if (!colaborador) {
      return {
        ok: false,
        error:
          "Tu perfil no está vinculado al padrón de RR. HH. Comunícate con Desarrollo y Aprendizaje.",
      };
    }

    // 3. Verificar oportunidad abierta y vigente hoy (Lima)
    const { data: oportunidad } = await supabase
      .from("oportunidades_internas")
      .select("*")
      .eq("id", input.oportunidadId)
      .maybeSingle();

    if (!oportunidad || oportunidad.estado !== "abierta") {
      return {
        ok: false,
        error: "Esta convocatoria no se encuentra abierta para postulaciones.",
      };
    }

    const hoyLima = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Lima",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    if (
      hoyLima < String(oportunidad.fecha_inicio).slice(0, 10) ||
      hoyLima > String(oportunidad.fecha_fin).slice(0, 10)
    ) {
      return {
        ok: false,
        error: "Esta convocatoria se encuentra fuera de su fecha de vigencia.",
      };
    }

    // 4. Evitar postulación duplicada a la misma convocatoria
    const { data: existente } = await supabase
      .from("postulaciones")
      .select("id, codigo_solicitud")
      .eq("oportunidad_id", oportunidad.id)
      .eq("colaborador_id", colaborador.id)
      .maybeSingle();

    if (existente) {
      return {
        ok: false,
        error: `Ya registraste una solicitud (${existente.codigo_solicitud}) para esta convocatoria.`,
      };
    }

    // 5. Validar ruta compatible y calcular elegibilidad automática
    const { data: rutasRaw } = await supabase
      .from("rutas_carrera")
      .select("*")
      .eq("activa", true);
    const rutasActivas = (rutasRaw as RutaCarrera[] | null) ?? [];
    const miPuestoNorm = normalizarTextoClave(colaborador.puesto_actual);
    const opObjNorm = normalizarTextoClave(oportunidad.puesto_objetivo);

    const ruta =
      rutasActivas.find(
        (r) =>
          oportunidad.ruta_id &&
          r.id === oportunidad.ruta_id &&
          normalizarTextoClave(r.puesto_origen) === miPuestoNorm,
      ) ??
      rutasActivas.find(
        (r) =>
          normalizarTextoClave(r.puesto_origen) === miPuestoNorm &&
          normalizarTextoClave(r.puesto_destino) === opObjNorm,
      );

    if (!ruta) {
      return {
        ok: false,
        error:
          "Tu puesto actual no tiene una ruta de carrera activa hacia esta oportunidad.",
      };
    }

    const evalAuto = evaluarCriteriosElegibilidad(
      colaborador,
      ruta,
      oportunidad.puesto_objetivo,
    );

    const encargadoId = await resolverEncargadoParaColaborador(supabase, {
      encargadoId: colaborador.encargado_id,
      agenciaSede: colaborador.agencia_sede,
    });

    const codigoSolicitud = `SOL-${crypto
      .randomUUID()
      .replace(/-/g, "")
      .slice(0, 8)
      .toUpperCase()}`;

    const { error: insertErr } = await supabase.from("postulaciones").insert({
      codigo_solicitud: codigoSolicitud,
      oportunidad_id: oportunidad.id,
      colaborador_id: colaborador.id,
      agencia_snapshot: colaborador.agencia_sede,
      encargado_asignado_id: encargadoId,
      cumple_criterios_auto: evalAuto.cumpleCriteriosAuto,
      detalle_validacion_auto: evalAuto.detalle,
      respuestas_filtro: input.respuestasFiltro ?? [],
      estado: "pendiente_validacion",
      etapa_actual: "solicitud",
    });

    if (insertErr) {
      return { ok: false, error: insertErr.message };
    }

    revalidatePath("/oportunidades");
    revalidatePath("/postulaciones");
    revalidatePath("/dashboard-postulaciones");
    revalidatePath("/", "layout");

    return {
      ok: true,
      message: `¡Postulación enviada con éxito! Tu código de seguimiento es ${codigoSolicitud}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo enviar tu postulación.",
    };
  }
}
