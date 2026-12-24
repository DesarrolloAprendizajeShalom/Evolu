"use server";

import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import {
  normalizarDimension,
  normalizarDireccionItem,
  normalizarEstadoItem,
  normalizarTextoClave,
} from "@/lib/evaluaciones/dimensions";
import type {
  ParsedAlternativaRow,
  ParsedPreguntaRow,
} from "@/lib/evaluaciones/excel-import";
import type {
  FinalidadInstrumento,
  RolUsuario,
  TipoInstrumento,
} from "@/lib/supabase/database.types";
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
    return {
      ok: true,
      message: "Ruta eliminada correctamente.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo eliminar la ruta.",
    };
  }
}

function revalidateEvalRoutes() {
  revalidatePath("/rutas-evaluaciones");
  revalidatePath("/evaluaciones");
  revalidatePath("/postulaciones");
  revalidatePath("/mis-evaluaciones");
  revalidatePath("/oportunidades");
}

export async function crearInstrumentoAction(input: {
  codigo: string;
  nombre: string;
  tipo: TipoInstrumento;
  responsableRol: "postulante" | "evaluador" | "desarrollador";
  finalidad: FinalidadInstrumento;
  duracionMinutos?: number | null;
  diasRespuestaDefault: number;
  alertaCriticaUmbral?: number | null;
  esLecturaRiesgo?: boolean;
  esExterna?: boolean;
  descripcion?: string;
}): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin", "desarrollador"]);
    const codigo = input.codigo.trim().toUpperCase();
    const nombre = input.nombre.trim();

    if (!/^EVA-\d{3,}$/.test(codigo)) {
      return {
        ok: false,
        error: "El código debe seguir el formato EVA-XXX (ej. EVA-008).",
      };
    }
    if (!nombre) {
      return { ok: false, error: "Ingresa el nombre de la evaluación." };
    }

    const supabase = await createClient();
    const { data: maxOrden } = await supabase
      .from("evaluaciones_instrumentos")
      .select("orden_base")
      .order("orden_base", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrden = Number(maxOrden?.orden_base ?? 7) + 1;

    const { error } = await supabase.from("evaluaciones_instrumentos").insert({
      codigo,
      nombre,
      tipo: input.tipo,
      responsable_rol: input.responsableRol,
      finalidad: input.finalidad,
      duracion_minutos:
        input.duracionMinutos && input.duracionMinutos > 0
          ? Math.round(input.duracionMinutos)
          : null,
      dias_respuesta_default: Math.max(
        1,
        Math.round(input.diasRespuestaDefault || 7),
      ),
      alerta_critica_umbral:
        input.alertaCriticaUmbral === null ||
        input.alertaCriticaUmbral === undefined ||
        Number.isNaN(Number(input.alertaCriticaUmbral))
          ? null
          : Number(input.alertaCriticaUmbral),
      es_lectura_riesgo: Boolean(input.esLecturaRiesgo),
      es_externa: Boolean(input.esExterna),
      descripcion: input.descripcion?.trim() || null,
      orden_base: nextOrden,
      activo: true,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidateEvalRoutes();
    return {
      ok: true,
      message: `Evaluación ${codigo} · "${nombre}" creada correctamente.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo crear la evaluación.",
    };
  }
}

export async function guardarEvaluacionPuestoAction(input: {
  id?: string | null;
  puestoObjetivo: string;
  instrumentoId: string;
  responsableRol: "postulante" | "evaluador" | "desarrollador";
  orden: number;
  diasParaResponder: number;
  obligatoria: boolean;
  activa: boolean;
  esExterna?: boolean;
  notasFlujo?: string;
}): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin", "desarrollador"]);
    const puestoObjetivo = input.puestoObjetivo.trim();
    if (!puestoObjetivo) {
      return { ok: false, error: "Ingresa el puesto objetivo." };
    }
    if (!input.instrumentoId) {
      return { ok: false, error: "Selecciona una evaluación." };
    }

    const payload = {
      puesto_objetivo: puestoObjetivo,
      instrumento_id: input.instrumentoId,
      responsable_rol: input.responsableRol,
      orden: Math.max(1, Math.round(input.orden || 1)),
      dias_para_responder: Math.max(
        1,
        Math.round(input.diasParaResponder || 7),
      ),
      obligatoria: Boolean(input.obligatoria),
      activa: Boolean(input.activa),
      es_externa: Boolean(input.esExterna),
      notas_flujo: input.notasFlujo?.trim() || null,
    };

    const supabase = await createClient();

    if (input.id) {
      const { error } = await supabase
        .from("evaluaciones_puesto_config")
        .update(payload)
        .eq("id", input.id);
      if (error) return { ok: false, error: error.message };
    } else {
      const puestoNorm = normalizarTextoClave(puestoObjetivo);
      const { data: existing } = await supabase
        .from("evaluaciones_puesto_config")
        .select("id")
        .eq("puesto_objetivo_norm", puestoNorm)
        .eq("instrumento_id", input.instrumentoId)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from("evaluaciones_puesto_config")
          .update(payload)
          .eq("id", existing.id);
        if (error) return { ok: false, error: error.message };
      } else {
        const { error } = await supabase
          .from("evaluaciones_puesto_config")
          .insert(payload);
        if (error) return { ok: false, error: error.message };
      }
    }

    revalidateEvalRoutes();
    return {
      ok: true,
      message: `Configuración guardada para "${puestoObjetivo}".`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo guardar la configuración del puesto.",
    };
  }
}

export async function eliminarEvaluacionPuestoAction(
  id: string,
): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin"]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("evaluaciones_puesto_config")
      .delete()
      .eq("id", id);

    if (error) return { ok: false, error: error.message };
    revalidateEvalRoutes();
    return { ok: true, message: "Evaluación removida de la matriz del puesto." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo eliminar la configuración.",
    };
  }
}

export async function guardarPreguntaYAlternativasAction(input: {
  id?: string | null;
  idPregunta: string;
  idEvaluacion: string;
  orden: number | null;
  dimension: string;
  subdimension: string;
  pregunta: string;
  tipoRespuesta: string;
  direccionItem: "DIRECTA" | "INVERSA" | "N/A";
  esCritica: boolean;
  esControl: boolean;
  estado: "ACTIVA" | "INACTIVA";
  alternativas: Array<{
    id?: string | null;
    idAlternativa: string;
    orden: number;
    alternativa: string;
    puntaje: number;
    estado: "ACTIVA" | "INACTIVA";
  }>;
}): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin", "desarrollador"]);
    const idPregunta = input.idPregunta.trim();
    const idEvaluacion = input.idEvaluacion.trim().toUpperCase();
    const preguntaTexto = input.pregunta.replace(/\r\n/g, "\n").trim();

    if (!idPregunta || !idEvaluacion || !preguntaTexto) {
      return {
        ok: false,
        error: "Completa ID_PREGUNTA, evaluación y enunciado.",
      };
    }

    const supabase = await createClient();
    const { data: inst } = await supabase
      .from("evaluaciones_instrumentos")
      .select("id")
      .eq("codigo", idEvaluacion)
      .maybeSingle();

    if (!inst) {
      return {
        ok: false,
        error: `No existe el instrumento "${idEvaluacion}". Créalo primero.`,
      };
    }

    const pregPayload = {
      id_pregunta: idPregunta,
      instrumento_id: inst.id,
      id_evaluacion: idEvaluacion,
      orden: input.orden,
      dimension: input.dimension.trim() || null,
      dimension_normalizada: normalizarDimension(input.dimension),
      subdimension: input.subdimension.trim() || null,
      pregunta: preguntaTexto,
      tipo_respuesta: input.tipoRespuesta.trim() || "seleccion_unica",
      direccion_item: normalizarDireccionItem(input.direccionItem),
      es_critica: Boolean(input.esCritica),
      es_control: Boolean(input.esControl),
      estado: normalizarEstadoItem(input.estado),
    };

    const { data: upsertedPreg, error: pregErr } = await supabase
      .from("evaluaciones_preguntas")
      .upsert(pregPayload, { onConflict: "id_pregunta" })
      .select("id")
      .single();

    if (pregErr || !upsertedPreg) {
      return {
        ok: false,
        error: pregErr?.message ?? "No se pudo guardar la pregunta.",
      };
    }

    // Upsert de alternativas respetando literalmente el valor de PUNTAJE
    const altsClean = input.alternativas
      .map((a, idx) => ({
        id_alternativa:
          a.idAlternativa.trim() || `${idPregunta}-ALT-${idx + 1}`,
        pregunta_id: upsertedPreg.id,
        id_pregunta: idPregunta,
        orden: Number.isFinite(Number(a.orden)) ? Math.round(Number(a.orden)) : idx + 1,
        alternativa: a.alternativa.trim(),
        puntaje: Number(a.puntaje),
        estado: normalizarEstadoItem(a.estado),
      }))
      .filter((a) => a.alternativa.length > 0 && Number.isFinite(a.puntaje));

    if (altsClean.length > 0) {
      const { error: altErr } = await supabase
        .from("evaluaciones_alternativas")
        .upsert(altsClean, { onConflict: "id_alternativa" });

      if (altErr) {
        return { ok: false, error: altErr.message };
      }
    }

    revalidateEvalRoutes();
    return {
      ok: true,
      message: `Pregunta ${idPregunta} y ${altsClean.length} alternativa(s) guardadas.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "No se pudo guardar la pregunta.",
    };
  }
}

export async function toggleEstadoPreguntaAction(
  id: string,
  nextEstado: "ACTIVA" | "INACTIVA",
): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin", "desarrollador"]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("evaluaciones_preguntas")
      .update({ estado: nextEstado })
      .eq("id", id);

    if (error) return { ok: false, error: error.message };
    revalidateEvalRoutes();
    return { ok: true, message: `Pregunta marcada como ${nextEstado}.` };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo cambiar el estado de la pregunta.",
    };
  }
}

export interface ImportarBancoResult extends RutaActionResult {
  resumen?: {
    insertadas: number;
    actualizadas: number;
    alternativasInsertadas: number;
    alternativasActualizadas: number;
    huerfanasOmitidas: number;
    inactivasOmitidas: number;
  };
}

export async function importarBancoExcelAction(input: {
  archivoNombre: string;
  preguntas: ParsedPreguntaRow[];
  alternativas: ParsedAlternativaRow[];
  huerfanasOmitidas: number;
  inactivasOmitidas: number;
  advertencias: string[];
}): Promise<ImportarBancoResult> {
  try {
    const sysUser = await requireStaff(["admin", "desarrollador"]);
    const supabase = await createClient();

    if (input.preguntas.length === 0) {
      return {
        ok: false,
        error: "No hay preguntas activas para importar.",
      };
    }

    // 1. Verificar que existan todos los códigos de instrumento (auto-crear si falta EVA-008+)
    const { data: instRows } = await supabase
      .from("evaluaciones_instrumentos")
      .select("id, codigo");
    const instMap = new Map<string, string>();
    for (const row of instRows ?? []) {
      instMap.set(String(row.codigo).toUpperCase(), String(row.id));
    }

    const missingCodes = Array.from(
      new Set(input.preguntas.map((p) => p.id_evaluacion.toUpperCase())),
    ).filter((code) => !instMap.has(code));

    if (missingCodes.length > 0) {
      return {
        ok: false,
        error: `Los siguientes instrumentos no existen aún en el banco: ${missingCodes.join(", ")}. Créalos con '+ Nueva evaluación' antes de importar.`,
      };
    }

    // 2. Detectar existentes para reportar insertadas vs actualizadas
    const pregIds = input.preguntas.map((p) => p.id_pregunta);
    const existingPregSet = new Set<string>();
    for (let i = 0; i < pregIds.length; i += 200) {
      const chunk = pregIds.slice(i, i + 200);
      const { data: found } = await supabase
        .from("evaluaciones_preguntas")
        .select("id_pregunta")
        .in("id_pregunta", chunk);
      for (const r of found ?? []) {
        existingPregSet.add(String(r.id_pregunta));
      }
    }

    const preguntasPayload = input.preguntas.map((p) => ({
      id_pregunta: p.id_pregunta,
      instrumento_id: instMap.get(p.id_evaluacion.toUpperCase())!,
      id_evaluacion: p.id_evaluacion.toUpperCase(),
      orden: p.orden,
      dimension: p.dimension,
      dimension_normalizada: p.dimension_normalizada,
      subdimension: p.subdimension,
      pregunta: p.pregunta,
      tipo_respuesta: p.tipo_respuesta,
      es_critica: p.es_critica,
      es_control: p.es_control,
      estado: "ACTIVA",
      direccion_item: p.direccion_item,
    }));

    const pregUuidMap = new Map<string, string>();
    for (let i = 0; i < preguntasPayload.length; i += 100) {
      const chunk = preguntasPayload.slice(i, i + 100);
      const { data: saved, error } = await supabase
        .from("evaluaciones_preguntas")
        .upsert(chunk, { onConflict: "id_pregunta" })
        .select("id, id_pregunta");

      if (error) {
        return {
          ok: false,
          error: `Error al importar preguntas (lote ${Math.floor(i / 100) + 1}): ${error.message}`,
        };
      }
      for (const row of saved ?? []) {
        pregUuidMap.set(String(row.id_pregunta), String(row.id));
      }
    }

    let pregInsertadas = 0;
    let pregActualizadas = 0;
    for (const p of input.preguntas) {
      if (existingPregSet.has(p.id_pregunta)) {
        pregActualizadas += 1;
      } else {
        pregInsertadas += 1;
      }
    }

    // 3. Upsert de alternativas vinculadas (siempre DESPUÉS de preguntas, puntaje LITERAL)
    const validAlts = input.alternativas.filter((a) =>
      pregUuidMap.has(a.id_pregunta),
    );
    const altIds = validAlts.map((a) => a.id_alternativa);
    const existingAltSet = new Set<string>();
    for (let i = 0; i < altIds.length; i += 250) {
      const chunk = altIds.slice(i, i + 250);
      const { data: found } = await supabase
        .from("evaluaciones_alternativas")
        .select("id_alternativa")
        .in("id_alternativa", chunk);
      for (const r of found ?? []) {
        existingAltSet.add(String(r.id_alternativa));
      }
    }

    const altsPayload = validAlts.map((a) => ({
      id_alternativa: a.id_alternativa,
      pregunta_id: pregUuidMap.get(a.id_pregunta)!,
      id_pregunta: a.id_pregunta,
      orden: a.orden,
      alternativa: a.alternativa,
      puntaje: a.puntaje, // LITERAL
      estado: "ACTIVA",
    }));

    for (let i = 0; i < altsPayload.length; i += 200) {
      const chunk = altsPayload.slice(i, i + 200);
      const { error } = await supabase
        .from("evaluaciones_alternativas")
        .upsert(chunk, { onConflict: "id_alternativa" });

      if (error) {
        return {
          ok: false,
          error: `Error al importar alternativas (lote ${Math.floor(i / 200) + 1}): ${error.message}`,
        };
      }
    }

    let altInsertadas = 0;
    let altActualizadas = 0;
    for (const a of validAlts) {
      if (existingAltSet.has(a.id_alternativa)) {
        altActualizadas += 1;
      } else {
        altInsertadas += 1;
      }
    }

    const resumen = {
      insertadas: pregInsertadas,
      actualizadas: pregActualizadas,
      alternativasInsertadas: altInsertadas,
      alternativasActualizadas: altActualizadas,
      huerfanasOmitidas: input.huerfanasOmitidas,
      inactivasOmitidas: input.inactivasOmitidas,
    };

    await supabase.from("evaluaciones_import_logs").insert({
      usuario_id: sysUser.id,
      archivo_nombre: input.archivoNombre.slice(0, 200) || "banco.xlsx",
      insertadas: pregInsertadas,
      actualizadas: pregActualizadas,
      huerfanas_omitidas: input.huerfanasOmitidas,
      inactivas_omitidas: input.inactivasOmitidas,
      advertencias: input.advertencias,
      resumen,
    });

    revalidateEvalRoutes();
    return {
      ok: true,
      resumen,
      message: `Importación completada: ${pregInsertadas} preguntas nuevas, ${pregActualizadas} actualizadas, ${altInsertadas} alternativas nuevas, ${altActualizadas} actualizadas (${input.huerfanasOmitidas} huérfanas y ${input.inactivasOmitidas} inactivas omitidas).`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo completar la importación Excel.",
    };
  }
}

export async function guardarReglasCalificacionAction(input: {
  reglas: Record<string, unknown>;
  plazos?: Record<string, unknown>;
}): Promise<RutaActionResult> {
  try {
    await requireStaff(["admin"]);
    const supabase = await createClient();

    const { error: reglasErr } = await supabase
      .from("configuracion_modelo")
      .upsert(
        {
          clave: "reglas_calificacion",
          valor: input.reglas,
        },
        { onConflict: "clave" },
      );

    if (reglasErr) {
      return { ok: false, error: reglasErr.message };
    }

    if (input.plazos) {
      const { error: plazosErr } = await supabase
        .from("configuracion_modelo")
        .upsert(
          {
            clave: "plazos_y_alertas",
            valor: input.plazos,
          },
          { onConflict: "clave" },
        );
      if (plazosErr) {
        return { ok: false, error: plazosErr.message };
      }
    }

    // Sincronizar también el umbral crítico en evaluaciones_instrumentos para consistencia
    const alertasMap =
      input.reglas.alerta_critica_por_instrumento &&
      typeof input.reglas.alerta_critica_por_instrumento === "object"
        ? (input.reglas.alerta_critica_por_instrumento as Record<
            string,
            number | null
          >)
        : {};

    for (const [codigo, umbral] of Object.entries(alertasMap)) {
      await supabase
        .from("evaluaciones_instrumentos")
        .update({
          alerta_critica_umbral:
            umbral === null || umbral === undefined || Number.isNaN(Number(umbral))
              ? null
              : Number(umbral),
        })
        .eq("codigo", codigo);
    }

    revalidateEvalRoutes();
    return {
      ok: true,
      message: "Condiciones de calificación y plazos guardados correctamente.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Solo el Administrador puede actualizar las condiciones globales de calificación.",
    };
  }
}
