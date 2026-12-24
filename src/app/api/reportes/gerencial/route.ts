import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentSystemProfile } from "@/lib/auth";
import {
  MOTIVO_DESCARTE_LABELS,
  type MotivoDescarte,
} from "@/lib/supabase/database.types";
import {
  CUADRANTES_NINE_BOX,
  ESTADO_COMPLETITUD_LABELS,
  READINESS_LABELS,
} from "@/lib/nine-box/constants";
import { compararSnapshots } from "@/lib/nine-box/engine";
import {
  getBandejaAsignacionesParaRol,
  getNineBoxWorkspaceData,
  getOportunidadesConRutas,
  getPostulacionesDetalle,
  getResultadosTalento,
} from "@/lib/supabase/queries";

function csvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function safeExcelText(value: unknown): string {
  const raw = String(value ?? "");
  return /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
}

export async function GET(request: NextRequest) {
  const profile = await getCurrentSystemProfile();
  const sysUser = profile?.systemUser;

  if (
    !sysUser ||
    !sysUser.activo ||
    (sysUser.rol !== "admin" && sysUser.rol !== "desarrollador")
  ) {
    return NextResponse.json(
      { error: "No autorizado para exportar el Reporte Gerencial." },
      { status: 403 },
    );
  }

  const sp = request.nextUrl.searchParams;
  const filtroConv = (sp.get("convocatoria") ?? "").trim().toUpperCase();
  const filtroAgencia = (sp.get("agencia") ?? "").trim().toLowerCase();
  const filtroPuesto = (sp.get("puesto") ?? "").trim().toLowerCase();
  const filtroEstado = (sp.get("estado") ?? "").trim().toLowerCase();
  const filtroProgramaId = (sp.get("programaId") ?? "").trim();
  const filtroCicloBaseId = (sp.get("cicloBaseId") ?? "").trim();
  const filtroCicloActualId = (sp.get("cicloActualId") ?? "").trim();
  const formato = (sp.get("formato") ?? "xlsx").trim().toLowerCase();

  const [postRaw, oportunidades, asigRaw, resultadosRaw, nbWs] = await Promise.all([
    getPostulacionesDetalle(),
    getOportunidadesConRutas(),
    getBandejaAsignacionesParaRol(sysUser.rol),
    getResultadosTalento(),
    getNineBoxWorkspaceData(),
  ]);

  const postulaciones = postRaw.filter((p) => {
    if (
      filtroConv &&
      (p.oportunidad?.codigo_vacante ?? "").toUpperCase() !== filtroConv
    ) {
      return false;
    }
    const ag = (
      p.agencia_snapshot ??
      p.colaborador?.agencia_sede ??
      ""
    ).toLowerCase();
    if (filtroAgencia && !ag.includes(filtroAgencia)) return false;

    const puestoObj = (
      p.oportunidad?.puesto_objetivo ??
      String(
        (p.detalle_validacion_auto as Record<string, unknown>)
          ?.puesto_objetivo ?? "",
      )
    ).toLowerCase();
    if (filtroPuesto && !puestoObj.includes(filtroPuesto)) return false;

    if (filtroEstado && p.estado.toLowerCase() !== filtroEstado) return false;
    return true;
  });

  const postIdSet = new Set(postulaciones.map((p) => p.id));
  const asignaciones =
    filtroConv || filtroAgencia || filtroPuesto || filtroEstado
      ? asigRaw.filter((a) => a.postulacion_id && postIdSet.has(a.postulacion_id))
      : asigRaw;

  const resultados =
    filtroConv || filtroAgencia || filtroPuesto || filtroEstado
      ? resultadosRaw.filter((r) => {
          if (r.postulacion_id && postIdSet.has(r.postulacion_id)) return true;
          if (!filtroConv && !filtroEstado) {
            const ag = (r.colaborador?.agencia_sede ?? "").toLowerCase();
            const po = r.puesto_objetivo.toLowerCase();
            if (filtroAgencia && !ag.includes(filtroAgencia)) return false;
            if (filtroPuesto && !po.includes(filtroPuesto)) return false;
            return true;
          }
          return false;
        })
      : resultadosRaw;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
  }).format(new Date());

  // Fallback CSV
  if (formato === "csv") {
    const lines: string[] = [];
    lines.push(
      [
        "Codigo Solicitud",
        "Codigo Expediente",
        "Codigo Vacante",
        "Oportunidad",
        "Puesto Objetivo",
        "DNI",
        "Postulante",
        "Puesto Actual",
        "Agencia",
        "Encargado Asignado",
        "Elegibilidad Automatica",
        "Estado",
        "Etapa",
        "Avance %",
        "Motivo Descarte",
        "Observacion D&A",
        "Fecha Postulacion",
        "Fecha Revision",
      ]
        .map(csvCell)
        .join(","),
    );

    for (const row of postulaciones) {
      const motivoLabel = row.motivo_descarte
        ? (MOTIVO_DESCARTE_LABELS[row.motivo_descarte as MotivoDescarte] ??
          row.motivo_descarte)
        : "";
      lines.push(
        [
          row.codigo_solicitud,
          row.codigo_expediente ?? "",
          row.oportunidad?.codigo_vacante ?? "",
          row.oportunidad?.titulo ?? "",
          row.oportunidad?.puesto_objetivo ?? "",
          row.colaborador?.dni ?? "",
          row.colaborador?.nombres_apellidos ?? "",
          row.colaborador?.puesto_actual ?? "",
          row.agencia_snapshot ?? row.colaborador?.agencia_sede ?? "",
          row.encargado?.nombre_completo ?? "",
          row.cumple_criterios_auto ? "Cumple criterios" : "No cumple",
          row.estado.toUpperCase(),
          row.etapa_actual,
          row.avance_pct ?? 0,
          motivoLabel,
          row.observacion_da ?? "",
          row.created_at,
          row.revisado_at ?? "",
        ]
          .map(csvCell)
          .join(","),
      );
    }

    return new NextResponse(`\uFEFF${lines.join("\r\n")}`, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="evolu-reporte-gerencial-${today}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  // Exportación ejecutiva Excel (.xlsx) multi-hoja
  const wb = XLSX.utils.book_new();

  // Hoja 1: Resumen Ejecutivo
  const nineBoxDist = new Map<string, number>();
  for (const r of resultados) {
    const k = r.cuadrante_nine_box ?? "Sin calibrar";
    nineBoxDist.set(k, (nineBoxDist.get(k) ?? 0) + 1);
  }
  const resumenRows: Array<Record<string, string | number>> = [
    { Indicador: "Fecha de corte", Valor: today },
    { Indicador: "Convocatorias registradas", Valor: oportunidades.length },
    {
      Indicador: "Convocatorias abiertas",
      Valor: oportunidades.filter((o) => o.estado === "abierta").length,
    },
    { Indicador: "Postulaciones filtradas", Valor: postulaciones.length },
    {
      Indicador: "Solicitudes pendientes D&A",
      Valor: postulaciones.filter((p) => p.estado === "pendiente_validacion")
        .length,
    },
    {
      Indicador: "Expedientes aprobados",
      Valor: postulaciones.filter((p) => p.estado === "aprobada").length,
    },
    {
      Indicador: "Solicitudes rechazadas",
      Valor: postulaciones.filter((p) => p.estado === "rechazada").length,
    },
    {
      Indicador: "Evaluaciones completadas",
      Valor: asignaciones.filter((a) => a.estado === "completada").length,
    },
    {
      Indicador: "Evaluaciones pendientes",
      Valor: asignaciones.filter((a) => a.estado === "pendiente").length,
    },
    {
      Indicador: "Evaluaciones vencidas",
      Valor: asignaciones.filter((a) => a.estado === "vencida").length,
    },
    {
      Indicador: "Evaluaciones con alerta crítica",
      Valor: asignaciones.filter((a) => a.tiene_alerta_critica).length,
    },
    {
      Indicador: "Brechas críticas (Nine Box)",
      Valor: resultados.filter((r) => r.brecha === "critica").length,
    },
    {
      Indicador: "Brechas moderadas (Nine Box)",
      Valor: resultados.filter((r) => r.brecha === "moderada").length,
    },
    {
      Indicador: "Ready Now",
      Valor: resultados.filter((r) => r.readiness === "ready_now").length,
    },
    ...Array.from(nineBoxDist.entries()).map(([cuad, count]) => ({
      Indicador: `Nine Box · ${cuad}`,
      Valor: count,
    })),
  ];
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(resumenRows),
    "Resumen Ejecutivo",
  );

  // Hoja 2: Postulaciones y Expedientes
  const postRows = postulaciones.map((row) => ({
    Solicitud: safeExcelText(row.codigo_solicitud),
    Expediente: safeExcelText(row.codigo_expediente ?? ""),
    Vacante: safeExcelText(row.oportunidad?.codigo_vacante ?? "HISTÓRICO"),
    Convocatoria: safeExcelText(row.oportunidad?.titulo ?? ""),
    Puesto_Objetivo: safeExcelText(row.oportunidad?.puesto_objetivo ?? ""),
    DNI: safeExcelText(row.colaborador?.dni ?? ""),
    Colaborador: safeExcelText(row.colaborador?.nombres_apellidos ?? ""),
    Puesto_Actual: safeExcelText(row.colaborador?.puesto_actual ?? ""),
    Agencia: safeExcelText(
      row.agencia_snapshot ?? row.colaborador?.agencia_sede ?? "",
    ),
    Encargado: safeExcelText(row.encargado?.nombre_completo ?? ""),
    Elegible_Auto: row.cumple_criterios_auto ? "SI" : "NO",
    Estado: row.estado.toUpperCase(),
    Etapa: row.etapa_actual,
    Estado_Expediente: row.estado_expediente ?? "",
    Avance_Pct: Number(row.avance_pct ?? 0),
    Motivo_Descarte: safeExcelText(
      row.motivo_descarte
        ? (MOTIVO_DESCARTE_LABELS[row.motivo_descarte as MotivoDescarte] ??
            row.motivo_descarte)
        : "",
    ),
    Observacion_DA: safeExcelText(row.observacion_da ?? ""),
    Fecha_Solicitud: row.created_at,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(postRows),
    "Postulaciones",
  );

  // Hoja 3: Evaluaciones y Alertas
  const evalRows = asignaciones.map((a) => ({
    Instrumento: safeExcelText(a.instrumento?.codigo ?? ""),
    Nombre_Evaluacion: safeExcelText(a.instrumento?.nombre ?? ""),
    Colaborador: safeExcelText(a.colaborador?.nombres_apellidos ?? ""),
    Agencia: safeExcelText(
      a.postulacion?.agencia_snapshot ?? a.colaborador?.agencia_sede ?? "",
    ),
    Responsable: a.responsable_rol ?? a.instrumento?.responsable_rol ?? "",
    Estado: a.estado,
    Fecha_Limite: a.fecha_limite ?? "",
    Puntaje_Obtenido: a.puntaje_bruto_obtenido ?? "",
    Min_Posible: a.min_posible ?? "",
    Max_Posible: a.max_posible ?? "",
    Pct_Aplicado: a.puntaje_porcentaje ?? "",
    Pct_Bruto: a.puntaje_bruto_pct ?? "",
    Pct_Normalizado: a.puntaje_normalizado_pct ?? "",
    Pct_Riesgo_EVA002: a.puntaje_riesgo_pct ?? "",
    Pct_Favorable_EVA002: a.puntaje_favorable_pct ?? "",
    Alerta_Critica: a.tiene_alerta_critica ? "SI" : "NO",
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(evalRows),
    "Evaluaciones y Alertas",
  );

  // Hoja 4: Nine Box y Brechas
  const nbRows = resultados.map((r) => ({
    Colaborador: safeExcelText(r.colaborador?.nombres_apellidos ?? ""),
    DNI: safeExcelText(r.colaborador?.dni ?? ""),
    Agencia: safeExcelText(r.colaborador?.agencia_sede ?? ""),
    Puesto_Actual: safeExcelText(r.colaborador?.puesto_actual ?? ""),
    Puesto_Objetivo: safeExcelText(r.puesto_objetivo),
    Potencial_Pct: r.potencial_pct ?? "",
    Desempeno_Pct: r.desempeno_pct ?? "",
    Riesgo_Barreras_Pct: r.riesgo_barreras_pct ?? "",
    Cuadrante_Nine_Box: safeExcelText(r.cuadrante_nine_box ?? ""),
    Readiness: r.readiness ?? "",
    Brecha: r.brecha ?? "",
    Ajustado_Manual: r.ajustado_manual ? "SI" : "NO",
    Justificacion_Comite: safeExcelText(r.justificacion_ajuste ?? ""),
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(nbRows),
    "Nine Box y Brechas",
  );

  // Hoja 5: Nine Box Snapshots (etiquetas canónicas desde constants.ts)
  const labelCuadrante = (raw: string | null | undefined) => {
    if (!raw) return "";
    const found =
      CUADRANTES_NINE_BOX.find((c) => c.codigo === raw) ??
      CUADRANTES_NINE_BOX.find((c) => c.etiqueta.toLowerCase() === raw.toLowerCase());
    return found ? found.etiqueta : raw;
  };

  const allSnapshots = (nbWs?.snapshots ?? []).filter((s) => {
    if (filtroProgramaId && s.programa_id !== filtroProgramaId) return false;
    if (filtroAgencia) {
      const ag = (s.agencia_snapshot ?? s.colaborador?.agencia_sede ?? "").toLowerCase();
      if (!ag.includes(filtroAgencia)) return false;
    }
    return true;
  });

  const snapSheetRows =
    allSnapshots.length > 0
      ? allSnapshots.map((s) => ({
          Programa: safeExcelText(s.programa?.codigo ?? s.programa_id),
          Ciclo: safeExcelText(s.ciclo?.codigo ?? s.ciclo_id),
          Vigente: s.es_vigente ? "SI" : "NO",
          DNI: safeExcelText(s.colaborador?.dni ?? ""),
          Colaborador: safeExcelText(s.colaborador?.nombres_apellidos ?? ""),
          Agencia: safeExcelText(s.agencia_snapshot ?? s.colaborador?.agencia_sede ?? ""),
          Desempeno_Pct: s.desempeno_pct ?? "",
          Potencial_Pct: s.potencial_pct ?? "",
          Riesgo_Barreras_Pct: s.riesgo_barreras_pct ?? "",
          Barreras_Favorable_Pct: s.barreras_favorable_pct ?? "",
          Cuadrante_Calculado: safeExcelText(labelCuadrante(s.cuadrante_calculado)),
          Cuadrante_Ajustado: safeExcelText(labelCuadrante(s.cuadrante_ajustado)),
          Readiness_Calculado: s.readiness_calculado
            ? READINESS_LABELS[s.readiness_calculado]
            : "",
          Readiness_Ajustado: s.readiness_ajustado
            ? READINESS_LABELS[s.readiness_ajustado]
            : "",
          Estado_Completitud: ESTADO_COMPLETITUD_LABELS[s.estado_completitud],
          Confianza_Evidencia_Pct: s.confianza_evidencia_pct ?? "",
          Justificacion_Ajuste: safeExcelText(s.justificacion_ajuste ?? ""),
        }))
      : [
          {
            Programa: "",
            Ciclo: "",
            Vigente: "",
            DNI: "",
            Colaborador: "",
            Agencia: "",
            Desempeno_Pct: "",
            Potencial_Pct: "",
            Riesgo_Barreras_Pct: "",
            Barreras_Favorable_Pct: "",
            Cuadrante_Calculado: "",
            Cuadrante_Ajustado: "",
            Readiness_Calculado: "",
            Readiness_Ajustado: "",
            Estado_Completitud: "",
            Confianza_Evidencia_Pct: "",
            Justificacion_Ajuste: "",
          },
        ];

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(snapSheetRows),
    "Nine Box Snapshots",
  );

  // Hoja 6: Comparativa Ciclos (usa compararSnapshots del motor puro)
  let cBaseId = filtroCicloBaseId;
  let cActualId = filtroCicloActualId;
  if (!cBaseId || !cActualId) {
    const ciclosConSnaps = Array.from(
      new Set(allSnapshots.map((s) => s.ciclo_id)),
    );
    const orderedCiclos = (nbWs?.ciclos ?? []).filter(
      (c) =>
        (!filtroProgramaId || c.programa_id === filtroProgramaId) &&
        ciclosConSnaps.includes(c.id),
    );
    if (!cActualId && orderedCiclos[0]) cActualId = orderedCiclos[0].id;
    if (!cBaseId && orderedCiclos[1]) cBaseId = orderedCiclos[1].id;
  }

  const baseMap = new Map(
    allSnapshots
      .filter((s) => s.ciclo_id === cBaseId)
      .map((s) => [s.colaborador_id, s]),
  );
  const compSheetRows =
    cBaseId && cActualId
      ? allSnapshots
          .filter((s) => s.ciclo_id === cActualId)
          .map((actual) => {
            const anterior = baseMap.get(actual.colaborador_id) ?? null;
            const cmp = anterior ? compararSnapshots(anterior, actual) : null;
            return {
              Programa: safeExcelText(actual.programa?.codigo ?? ""),
              Ciclo_Base: safeExcelText(anterior?.ciclo?.codigo ?? ""),
              Ciclo_Actual: safeExcelText(actual.ciclo?.codigo ?? ""),
              DNI: safeExcelText(actual.colaborador?.dni ?? ""),
              Colaborador: safeExcelText(actual.colaborador?.nombres_apellidos ?? ""),
              Agencia: safeExcelText(
                actual.agencia_snapshot ?? actual.colaborador?.agencia_sede ?? "",
              ),
              Delta_Desempeno_Pct: cmp?.delta_desempeno_pct ?? "",
              Delta_Potencial_Pct: cmp?.delta_potencial_pct ?? "",
              Delta_Riesgo_EVA002_Pct: cmp?.delta_riesgo_barreras_pct ?? "",
              Delta_Confianza_Pct: cmp?.delta_confianza_evidencia_pct ?? "",
              Cuadrante_Anterior: safeExcelText(
                labelCuadrante(cmp?.cuadrante_anterior),
              ),
              Cuadrante_Actual: safeExcelText(
                labelCuadrante(actual.cuadrante_ajustado ?? actual.cuadrante_calculado),
              ),
              Cambio_Cuadrante: cmp ? (cmp.cambio_cuadrante ? "SI" : "NO") : "NUEVO",
              Readiness_Anterior: cmp?.readiness_anterior
                ? READINESS_LABELS[cmp.readiness_anterior]
                : "",
              Readiness_Actual: (actual.readiness_ajustado ?? actual.readiness_calculado)
                ? READINESS_LABELS[
                    (actual.readiness_ajustado ?? actual.readiness_calculado)!
                  ]
                : "",
              Cambio_Readiness: cmp ? (cmp.cambio_readiness ? "SI" : "NO") : "NUEVO",
              Direccion_Progreso: cmp?.direccion_progreso ?? "no_comparable",
            };
          })
      : [];

  const compFinalRows =
    compSheetRows.length > 0
      ? compSheetRows
      : [
          {
            Programa: "",
            Ciclo_Base: "",
            Ciclo_Actual: "",
            DNI: "",
            Colaborador: "",
            Agencia: "",
            Delta_Desempeno_Pct: "",
            Delta_Potencial_Pct: "",
            Delta_Riesgo_EVA002_Pct: "",
            Delta_Confianza_Pct: "",
            Cuadrante_Anterior: "",
            Cuadrante_Actual: "",
            Cambio_Cuadrante: "",
            Readiness_Anterior: "",
            Readiness_Actual: "",
            Cambio_Readiness: "",
            Direccion_Progreso: "",
          },
        ];

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(compFinalRows),
    "Comparativa Ciclos",
  );

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="evolu-reporte-gerencial-${today}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
