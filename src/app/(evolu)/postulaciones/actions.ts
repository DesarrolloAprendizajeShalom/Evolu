"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import { normalizeDni } from "@/lib/auth-identifiers";
import {
  asegurarEvaluadorParaAgencia,
  programarEvaluacionesDesdeMatriz,
  resolverEncargadoParaColaborador,
} from "@/lib/evaluaciones/programacion";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  EstadoExpediente,
  EtapaPostulacion,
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

const VALID_ETAPAS = new Set<EtapaPostulacion>([
  "solicitud",
  "evaluaciones",
  "validacion_talento",
  "desarrollo",
  "aprobada",
  "promovida",
  "anulada",
]);

const VALID_ESTADOS_EXPEDIENTE = new Set<EstadoExpediente>([
  "activa",
  "en_desarrollo",
  "aprobada",
  "promovida",
  "anulada",
]);

function generateCodigoExpediente(): string {
  return `POS-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

function generateCodigoSolicitud(): string {
  return `SOL-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

async function assertStaff(allowedRoles: RolUsuario[] = ["admin", "desarrollador"]) {
  const access = await checkModuleAccess(allowedRoles);
  if (!access.allowed || !access.systemUser) {
    throw new Error(
      "Acceso denegado. Solo Administrador o Equipo de Desarrollo (D&A) puede operar este módulo.",
    );
  }
  return access.systemUser;
}

function revalidatePostulacionesRoutes() {
  revalidatePath("/postulaciones");
  revalidatePath("/dashboard-postulaciones");
  revalidatePath("/evaluaciones");
  revalidatePath("/oportunidades");
  revalidatePath("/", "layout");
}

export async function revisarPostulacionAction(
  _prevState: PostulacionActionResult,
  formData: FormData,
): Promise<PostulacionActionResult> {
  try {
    await assertStaff(["admin", "desarrollador"]);
    const supabase = await createClient();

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

    if (decision === "rechazar") {
      if (!VALID_MOTIVOS.has(motivo as MotivoDescarte)) {
        return {
          ok: false,
          error: "Debes seleccionar un motivo de descarte estandarizado.",
        };
      }
      if (!observacion) {
        return {
          ok: false,
          error:
            "Debes escribir una observación de D&A justificando el rechazo.",
        };
      }
    }

    const { data: postulacion, error: fetchErr } = await supabase
      .from("postulaciones")
      .select(
        `
        id,
        codigo_solicitud,
        codigo_expediente,
        oportunidad_id,
        colaborador_id,
        agencia_snapshot,
        encargado_asignado_id,
        detalle_validacion_auto,
        oportunidad:oportunidades_internas (puesto_objetivo),
        colaborador:padron_colaboradores (dni, encargado_id, agencia_sede)
      `,
      )
      .eq("id", postulacionId)
      .single();

    if (fetchErr || !postulacion) {
      return { ok: false, error: "No se encontró la postulación." };
    }

    const oportunidadData = Array.isArray(postulacion.oportunidad)
      ? postulacion.oportunidad[0]
      : postulacion.oportunidad;
    const colaboradorData = Array.isArray(postulacion.colaborador)
      ? postulacion.colaborador[0]
      : postulacion.colaborador;
    const targetPuesto = String(
      oportunidadData?.puesto_objetivo ??
        (postulacion.detalle_validacion_auto as Record<string, unknown>)
          ?.puesto_objetivo ??
        "",
    ).trim();

    if (decision === "aprobar") {
      const targetPuestoUpper = targetPuesto.toUpperCase();

      if (targetPuestoUpper) {
        const { data: existentes } = await supabase
          .from("postulaciones")
          .select(
            "id, codigo_expediente, estado_expediente, detalle_validacion_auto, oportunidad:oportunidades_internas (puesto_objetivo)",
          )
          .eq("colaborador_id", postulacion.colaborador_id)
          .eq("estado", "aprobada")
          .neq("id", postulacion.id);

        const duplicado = (existentes ?? []).find((other) => {
          if (
            other.estado_expediente === "anulada" ||
            other.estado_expediente === "promovida"
          ) {
            return false;
          }
          const otherOp = Array.isArray(other.oportunidad)
            ? other.oportunidad[0]
            : other.oportunidad;
          const otherPuesto = String(
            otherOp?.puesto_objetivo ??
              (other.detalle_validacion_auto as Record<string, unknown>)
                ?.puesto_objetivo ??
              "",
          )
            .trim()
            .toUpperCase();
          return otherPuesto === targetPuestoUpper;
        });

        if (duplicado) {
          return {
            ok: false,
            error: `El colaborador ya cuenta con el expediente vigente ${
              duplicado.codigo_expediente ?? duplicado.id.slice(0, 8)
            } para el puesto "${targetPuesto}". Anula o cierra ese expediente antes de aprobar uno nuevo.`,
          };
        }
      }
    }

    const nowIso = new Date().toISOString();
    const codigoExpediente =
      decision === "aprobar"
        ? postulacion.codigo_expediente || generateCodigoExpediente()
        : postulacion.codigo_expediente;

    const agenciaSnapshot =
      postulacion.agencia_snapshot ?? colaboradorData?.agencia_sede ?? null;

    let encargadoId: string | null =
      postulacion.encargado_asignado_id ?? colaboradorData?.encargado_id ?? null;
    let evaluadorInfo = "";
    let debeRevalidarUsuarios = false;

    if (decision === "aprobar") {
      const adminClient = createAdminClient();
      const prov = await asegurarEvaluadorParaAgencia(adminClient, {
        encargadoId,
        agenciaSede: agenciaSnapshot,
        postulanteDni: (colaboradorData?.dni as string | null) ?? null,
      });
      encargadoId = prov.encargadoId;
      evaluadorInfo = prov.mensaje;
      debeRevalidarUsuarios =
        prov.estado === "creado" || prov.estado === "promovido";
    }

    const updatePayload =
      decision === "aprobar"
        ? {
            estado: "aprobada",
            codigo_expediente: codigoExpediente,
            agencia_snapshot: agenciaSnapshot,
            encargado_asignado_id: encargadoId,
            etapa_actual: "evaluaciones",
            estado_expediente: "activa",
            motivo_descarte: null,
            observacion_da: observacion || null,
            revisado_at: nowIso,
          }
        : {
            estado: "rechazada",
            etapa_actual: "anulada",
            estado_expediente: null,
            motivo_descarte: motivo,
            observacion_da: observacion,
            revisado_at: nowIso,
          };

    const { error: updateErr } = await supabase
      .from("postulaciones")
      .update(updatePayload)
      .eq("id", postulacionId);

    if (updateErr) {
      return { ok: false, error: updateErr.message };
    }

    let programadasInfo = "";
    if (decision === "aprobar") {
      const prog = await programarEvaluacionesDesdeMatriz(supabase, {
        postulacionId: postulacion.id,
        colaboradorId: postulacion.colaborador_id,
        encargadoId,
        puestoObjetivo: targetPuesto,
        nowIso,
      });
      programadasInfo = ` ${prog.insertadas} evaluación(es) programada(s) desde ${
        prog.fuente === "matriz"
          ? "la matriz del puesto destino"
          : "el catálogo base activo"
      }.`;
    }

    revalidatePostulacionesRoutes();
    revalidatePath("/mis-evaluaciones");
    if (debeRevalidarUsuarios) {
      revalidatePath("/usuarios");
    }

    return {
      ok: true,
      message:
        decision === "aprobar"
          ? `Solicitud ${postulacion.codigo_solicitud} aprobada (${codigoExpediente}).${programadasInfo}${evaluadorInfo}`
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

export async function togglePortalRecepcionAction(
  habilitado: boolean,
): Promise<PostulacionActionResult> {
  try {
    await assertStaff(["admin", "desarrollador"]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("configuracion_modelo")
      .update({ valor: { habilitado } })
      .eq("clave", "portal_colaborador_recepcion");

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePostulacionesRoutes();
    return {
      ok: true,
      message: habilitado
        ? "Recepción del Portal Colaborador habilitada."
        : "Recepción del Portal Colaborador pausada.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el estado de recepción del portal.",
    };
  }
}

export async function crearPostulacionManualAction(input: {
  dni: string;
  oportunidadId: string;
  esHistorico: boolean;
  puestoObjetivoHistorico?: string;
  observacionDa?: string;
  habilitarEvaluaciones: boolean;
}): Promise<PostulacionActionResult> {
  try {
    await assertStaff(["admin", "desarrollador"]);
    const supabase = await createClient();

    const dni = normalizeDni(input.dni);
    if (!dni) {
      return { ok: false, error: "Ingresa el DNI o CE del colaborador." };
    }

    const { data: colaborador, error: colabErr } = await supabase
      .from("padron_colaboradores")
      .select("id, dni, nombres_apellidos, agencia_sede, encargado_id")
      .eq("dni", dni)
      .maybeSingle();

    if (colabErr || !colaborador) {
      return {
        ok: false,
        error: `No se encontró un colaborador con documento ${dni} en el padrón RR. HH.`,
      };
    }

    if (!input.esHistorico && !input.oportunidadId) {
      return {
        ok: false,
        error:
          "Selecciona una convocatoria abierta o marca 'Histórico sin convocatoria'.",
      };
    }

    let puestoObjetivo = input.puestoObjetivoHistorico?.trim() || "";
    if (!input.esHistorico && input.oportunidadId) {
      const { data: op } = await supabase
        .from("oportunidades_internas")
        .select("id, puesto_objetivo")
        .eq("id", input.oportunidadId)
        .maybeSingle();

      if (!op) {
        return { ok: false, error: "Convocatoria seleccionada no válida." };
      }
      puestoObjetivo = op.puesto_objetivo;
    }

    const adminClient = createAdminClient();
    const provManual = await asegurarEvaluadorParaAgencia(adminClient, {
      encargadoId: colaborador.encargado_id,
      agenciaSede: colaborador.agencia_sede,
      postulanteDni: colaborador.dni,
    });
    const encargadoId = provManual.encargadoId;
    if (provManual.estado === "creado" || provManual.estado === "promovido") {
      revalidatePath("/usuarios");
    }

    const nowIso = new Date().toISOString();
    const codigoSolicitud = generateCodigoSolicitud();
    const codigoExpediente = generateCodigoExpediente();

    const { data: created, error: insertErr } = await supabase
      .from("postulaciones")
      .insert({
        codigo_solicitud: codigoSolicitud,
        codigo_expediente: codigoExpediente,
        oportunidad_id: input.esHistorico ? null : input.oportunidadId,
        colaborador_id: colaborador.id,
        agencia_snapshot: colaborador.agencia_sede,
        encargado_asignado_id: encargadoId,
        cumple_criterios_auto: true,
        detalle_validacion_auto: {
          origen: "alta_manual_da",
          ...(puestoObjetivo ? { puesto_objetivo: puestoObjetivo } : {}),
        },
        estado: "aprobada",
        etapa_actual: "evaluaciones",
        estado_expediente: "activa",
        es_historico_sin_convocatoria: input.esHistorico,
        avance_pct: 0,
        prioridad: input.esHistorico ? "Histórico sin convocatoria" : null,
        observacion_da: input.observacionDa?.trim() || null,
        revisado_at: nowIso,
      })
      .select("id")
      .single();

    if (insertErr || !created) {
      return {
        ok: false,
        error:
          insertErr?.message ?? "No se pudo registrar el nuevo expediente.",
      };
    }

    let msgExtra = "";
    if (input.habilitarEvaluaciones) {
      const prog = await programarEvaluacionesDesdeMatriz(supabase, {
        postulacionId: created.id,
        colaboradorId: colaborador.id,
        encargadoId,
        puestoObjetivo,
        nowIso,
      });
      msgExtra = ` Se programaron ${prog.insertadas} evaluación(es).`;
    }

    revalidatePostulacionesRoutes();
    revalidatePath("/mis-evaluaciones");
    return {
      ok: true,
      message: `Expediente ${codigoExpediente} creado para ${colaborador.nombres_apellidos}.${msgExtra}${provManual.mensaje}`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo crear la postulación.",
    };
  }
}

export async function sincronizarExpedientesAction(): Promise<PostulacionActionResult> {
  try {
    await assertStaff(["admin", "desarrollador"]);
    const supabase = await createClient();

    const nowIso = new Date().toISOString();
    // 1. Marcar como vencidas las asignaciones pendientes cuyo plazo ya venció
    await supabase
      .from("evaluaciones_asignaciones")
      .update({ estado: "vencida" })
      .eq("estado", "pendiente")
      .lt("fecha_limite", nowIso);

    // 2. Recalcular avance_pct y prioridad usando la matriz del puesto destino
    const [
      { data: postulaciones },
      { data: asignaciones },
      { data: insts },
      { data: puestoCfgs },
    ] = await Promise.all([
      supabase
        .from("postulaciones")
        .select(
          "id, etapa_actual, estado_expediente, es_historico_sin_convocatoria, avance_pct, prioridad, detalle_validacion_auto, oportunidad:oportunidades_internas (puesto_objetivo)",
        )
        .eq("estado", "aprobada"),
      supabase
        .from("evaluaciones_asignaciones")
        .select("postulacion_id, estado"),
      supabase
        .from("evaluaciones_instrumentos")
        .select("id")
        .eq("activo", true),
      supabase
        .from("evaluaciones_puesto_config")
        .select("puesto_objetivo_norm")
        .eq("activa", true)
        .eq("obligatoria", true),
    ]);

    const fallbackTotal = Math.max(1, insts?.length ?? 6);
    const matrixCountByPuesto = new Map<string, number>();
    for (const c of puestoCfgs ?? []) {
      const k = String(c.puesto_objetivo_norm ?? "").trim().toUpperCase();
      if (k) matrixCountByPuesto.set(k, (matrixCountByPuesto.get(k) ?? 0) + 1);
    }

    const byPost = new Map<
      string,
      { total: number; completadas: number; vencidas: number }
    >();

    for (const a of asignaciones ?? []) {
      if (!a.postulacion_id) continue;
      const cur = byPost.get(a.postulacion_id) ?? {
        total: 0,
        completadas: 0,
        vencidas: 0,
      };
      cur.total += 1;
      if (a.estado === "completada") cur.completadas += 1;
      if (a.estado === "vencida") cur.vencidas += 1;
      byPost.set(a.postulacion_id, cur);
    }

    let updatedCount = 0;
    for (const p of postulaciones ?? []) {
      if (p.estado_expediente === "anulada" || p.etapa_actual === "anulada") {
        continue;
      }
      const opObj = Array.isArray(p.oportunidad)
        ? p.oportunidad[0]
        : p.oportunidad;
      const pNorm = String(
        opObj?.puesto_objetivo ??
          (p.detalle_validacion_auto as Record<string, unknown>)
            ?.puesto_objetivo ??
          "",
      )
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .toUpperCase();
      const totalInstrumentos = Math.max(
        1,
        matrixCountByPuesto.get(pNorm) ?? fallbackTotal,
      );

      const stat = byPost.get(p.id) ?? {
        total: 0,
        completadas: 0,
        vencidas: 0,
      };
      const nextAvance = Math.min(
        100,
        Math.round((stat.completadas / totalInstrumentos) * 100),
      );
      let nextPrioridad = p.prioridad;
      if (stat.vencidas > 0) {
        nextPrioridad = "Vencida";
      } else if (p.es_historico_sin_convocatoria) {
        nextPrioridad = "Histórico sin convocatoria";
      } else if (stat.total < totalInstrumentos) {
        nextPrioridad = "Atención";
      } else {
        nextPrioridad = null;
      }

      if (Number(p.avance_pct) !== nextAvance || p.prioridad !== nextPrioridad) {
        await supabase
          .from("postulaciones")
          .update({ avance_pct: nextAvance, prioridad: nextPrioridad })
          .eq("id", p.id);
        updatedCount += 1;
      }
    }

    revalidatePostulacionesRoutes();
    return {
      ok: true,
      message: `Sincronización completada. ${updatedCount} expediente(s) actualizados con el avance real de evaluaciones.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Error al sincronizar los expedientes.",
    };
  }
}

export async function gestionarExpedienteAction(input: {
  id: string;
  etapaActual: EtapaPostulacion;
  estadoExpediente: EstadoExpediente;
  prioridad: string;
  observacionDa: string;
  asignarFaltantes: boolean;
}): Promise<PostulacionActionResult> {
  try {
    await assertStaff(["admin", "desarrollador"]);
    const supabase = await createClient();

    if (
      !VALID_ETAPAS.has(input.etapaActual) ||
      !VALID_ESTADOS_EXPEDIENTE.has(input.estadoExpediente)
    ) {
      return { ok: false, error: "Etapa o estado de expediente no válido." };
    }

    const { data: postulacion } = await supabase
      .from("postulaciones")
      .select(
        "id, colaborador_id, agencia_snapshot, encargado_asignado_id, detalle_validacion_auto, oportunidad:oportunidades_internas (puesto_objetivo)",
      )
      .eq("id", input.id)
      .single();

    if (!postulacion) {
      return { ok: false, error: "Expediente no encontrado." };
    }

    const { error } = await supabase
      .from("postulaciones")
      .update({
        etapa_actual: input.etapaActual,
        estado_expediente: input.estadoExpediente,
        prioridad: input.prioridad.trim() || null,
        observacion_da: input.observacionDa.trim() || null,
      })
      .eq("id", input.id);

    if (error) {
      return { ok: false, error: error.message };
    }

    if (input.asignarFaltantes) {
      const opObj = Array.isArray(postulacion.oportunidad)
        ? postulacion.oportunidad[0]
        : postulacion.oportunidad;
      const puestoObjetivo = String(
        opObj?.puesto_objetivo ??
          (postulacion.detalle_validacion_auto as Record<string, unknown>)
            ?.puesto_objetivo ??
          "",
      ).trim();

      const encargadoId = await resolverEncargadoParaColaborador(supabase, {
        encargadoId: postulacion.encargado_asignado_id,
        agenciaSede: postulacion.agencia_snapshot,
      });

      await programarEvaluacionesDesdeMatriz(supabase, {
        postulacionId: postulacion.id,
        colaboradorId: postulacion.colaborador_id,
        encargadoId,
        puestoObjetivo,
      });
    }

    revalidatePostulacionesRoutes();
    revalidatePath("/mis-evaluaciones");
    return { ok: true, message: "Expediente actualizado correctamente." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el expediente.",
    };
  }
}

export async function actualizarFechaLimiteAsignacionAction(input: {
  asignacionId: string;
  fechaLimite: string;
}): Promise<PostulacionActionResult> {
  try {
    await assertStaff(["admin", "desarrollador"]);
    const dateStr = input.fechaLimite.trim();
    if (!dateStr) {
      return { ok: false, error: "Selecciona una fecha límite válida." };
    }
    const parsed = new Date(`${dateStr}T23:59:59-05:00`);
    if (Number.isNaN(parsed.getTime())) {
      return { ok: false, error: "Formato de fecha no válido." };
    }

    const supabase = await createClient();
    const { data: current } = await supabase
      .from("evaluaciones_asignaciones")
      .select("estado")
      .eq("id", input.asignacionId)
      .maybeSingle();

    const nextEstado =
      current?.estado === "vencida" && parsed.getTime() > Date.now()
        ? "pendiente"
        : current?.estado;

    const { error } = await supabase
      .from("evaluaciones_asignaciones")
      .update({
        fecha_limite: parsed.toISOString(),
        ...(nextEstado ? { estado: nextEstado } : {}),
      })
      .eq("id", input.asignacionId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePostulacionesRoutes();
    revalidatePath("/mis-evaluaciones");
    return { ok: true, message: "Plazo de evaluación actualizado." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo actualizar la fecha límite.",
    };
  }
}

export async function anularExpedienteAction(
  id: string,
): Promise<PostulacionActionResult> {
  try {
    await assertStaff(["admin", "desarrollador"]);
    const supabase = await createClient();

    const { error } = await supabase
      .from("postulaciones")
      .update({
        etapa_actual: "anulada",
        estado_expediente: "anulada",
      })
      .eq("id", id);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePostulacionesRoutes();
    return { ok: true, message: "Expediente anulado correctamente." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo anular el expediente.",
    };
  }
}

export async function eliminarExpedienteAction(
  id: string,
): Promise<PostulacionActionResult> {
  try {
    await assertStaff(["admin"]);
    const supabase = await createClient();

    const { error } = await supabase.from("postulaciones").delete().eq("id", id);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePostulacionesRoutes();
    return { ok: true, message: "Expediente eliminado definitivamente." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Solo el Administrador puede eliminar expedientes.",
    };
  }
}
