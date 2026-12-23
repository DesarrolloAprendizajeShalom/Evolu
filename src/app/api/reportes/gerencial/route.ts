import { NextResponse } from "next/server";
import { getCurrentSystemProfile } from "@/lib/auth";
import {
  MOTIVO_DESCARTE_LABELS,
  type MotivoDescarte,
} from "@/lib/supabase/database.types";
import {
  getOportunidadesConRutas,
  getPostulacionesDetalle,
} from "@/lib/supabase/queries";

function csvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET() {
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

  const [postulaciones, oportunidades] = await Promise.all([
    getPostulacionesDetalle(),
    getOportunidadesConRutas(),
  ]);

  const lines: string[] = [];
  lines.push(
    [
      "Codigo Solicitud",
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
        motivoLabel,
        row.observacion_da ?? "",
        row.created_at,
        row.revisado_at ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }

  // Resumen por oportunidad al final del reporte
  lines.push("");
  lines.push(
    [
      "RESUMEN POR OPORTUNIDAD",
      "Codigo Vacante",
      "Titulo",
      "Puesto Objetivo",
      "Area/Sede",
      "Estado",
      "Cupos",
      "Total Postulaciones",
    ]
      .map(csvCell)
      .join(","),
  );

  for (const op of oportunidades) {
    lines.push(
      [
        "CONVOCATORIA",
        op.codigo_vacante,
        op.titulo,
        op.puesto_objetivo,
        op.area_sede,
        op.estado,
        op.cupos,
        op.total_postulaciones ?? 0,
      ]
        .map(csvCell)
        .join(","),
    );
  }

  const csvBody = `\uFEFF${lines.join("\r\n")}`;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
  }).format(new Date());

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="evolu-reporte-gerencial-${today}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
