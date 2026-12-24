import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentSystemProfile } from "@/lib/auth";
import {
  MOTIVO_DESCARTE_LABELS,
  type MotivoDescarte,
} from "@/lib/supabase/database.types";
import {
  getBandejaAsignacionesParaRol,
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
  const formato = (sp.get("formato") ?? "xlsx").trim().toLowerCase();

  const [postRaw, oportunidades, asigRaw, resultadosRaw] = await Promise.all([
    getPostulacionesDetalle(),
    getOportunidadesConRutas(),
    getBandejaAsignacionesParaRol(sysUser.rol),
    getResultadosTalento(),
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
