import type {
  EvaluacionAsignacion,
  EvaluacionInstrumento,
  EvaluacionPuestoConfig,
  PostulacionDetalle,
} from "@/lib/supabase/database.types";
import { normalizarTextoClave } from "@/lib/evaluaciones/dimensions";

export function maskDni(dni?: string | null): string {
  const clean = (dni ?? "").trim();
  if (!clean) return "••••----";
  if (clean.length <= 4) return `••••${clean}`;
  return `••••${clean.slice(-4)}`;
}

export function getPuestoObjetivo(row: PostulacionDetalle): string {
  if (row.oportunidad?.puesto_objetivo) {
    return row.oportunidad.puesto_objetivo;
  }
  const detail = row.detalle_validacion_auto as Record<string, unknown> | null;
  if (detail && typeof detail.puesto_objetivo === "string") {
    return detail.puesto_objetivo;
  }
  return "Sin puesto objetivo";
}

export function getAgenciaNombre(row: PostulacionDetalle): string {
  return (
    row.agencia_snapshot ??
    row.colaborador?.agencia_sede ??
    "Sin agencia"
  );
}

export function getMesKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function formatMesLabel(mesKey: string): string {
  const [y, m] = mesKey.split("-");
  if (!y || !m) return mesKey;
  return `${m}/${y}`;
}

export function formatDateShortEs(isoDate?: string | null): string {
  if (!isoDate) return "—";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatDateTimeEs(isoDate?: string | null): string {
  if (!isoDate) return "—";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getDiasTranscurridos(
  isoDate: string,
  referenceNowMs: number,
): number {
  const createdMs = new Date(isoDate).getTime();
  if (Number.isNaN(createdMs)) return 0;
  return Math.max(0, Math.floor((referenceNowMs - createdMs) / 86400000));
}

export function findExpedienteActivoMismoPuesto(
  solicitud: PostulacionDetalle,
  todas: PostulacionDetalle[],
): PostulacionDetalle | null {
  const targetNorm = getPuestoObjetivo(solicitud).trim().toUpperCase();
  if (!targetNorm || targetNorm === "SIN PUESTO OBJETIVO") return null;

  return (
    todas.find((other) => {
      if (other.id === solicitud.id) return false;
      if (other.colaborador_id !== solicitud.colaborador_id) return false;
      if (other.estado !== "aprobada") return false;
      if (
        other.estado_expediente === "anulada" ||
        other.estado_expediente === "promovida" ||
        other.etapa_actual === "anulada"
      ) {
        return false;
      }
      return getPuestoObjetivo(other).trim().toUpperCase() === targetNorm;
    }) ?? null
  );
}

export interface EvalSummary {
  totalObligatorias: number;
  asignadas: number;
  sinAsignar: number;
  completadas: number;
  pendientes: number;
  vencidas: number;
}

export function computeEvalSummary(
  postulacionId: string,
  asignaciones: EvaluacionAsignacion[],
  instrumentos: EvaluacionInstrumento[],
  puestoObjetivo?: string,
  puestoConfigs?: EvaluacionPuestoConfig[],
): EvalSummary {
  let matrixCount = 0;
  if (puestoObjetivo && puestoConfigs && puestoConfigs.length > 0) {
    const pNorm = normalizarTextoClave(puestoObjetivo);
    matrixCount = puestoConfigs.filter(
      (c) => c.activa && c.obligatoria && c.puesto_objetivo_norm === pNorm,
    ).length;
  }
  const fallbackTotal = instrumentos.filter((i) => i.activo).length;
  const mine = asignaciones.filter((a) => a.postulacion_id === postulacionId);
  const totalObligatorias =
    matrixCount > 0
      ? matrixCount
      : mine.length > 0
        ? mine.length
        : Math.max(1, fallbackTotal);
  const completadas = mine.filter((a) => a.estado === "completada").length;
  const pendientes = mine.filter((a) => a.estado === "pendiente").length;
  const vencidas = mine.filter((a) => a.estado === "vencida").length;
  const asignadas = mine.length;
  const sinAsignar = Math.max(0, totalObligatorias - asignadas);

  return {
    totalObligatorias,
    asignadas,
    sinAsignar,
    completadas,
    pendientes,
    vencidas,
  };
}

export interface CriterioItem {
  clave: "antiguedad" | "puesto" | "edad" | "memorandum_grave" | "memorandum_leve_6m";
  label: string;
  cumple: boolean | null;
  detalle: string;
}

export function extractCriteriosAuto(row: PostulacionDetalle): CriterioItem[] {
  const raw = (row.detalle_validacion_auto ?? {}) as Record<string, unknown>;
  const colab = row.colaborador;

  const boolOrNull = (key: string): boolean | null => {
    const val = raw[key];
    if (typeof val === "boolean") return val;
    if (val && typeof val === "object" && "cumple" in val) {
      const c = (val as { cumple?: unknown }).cumple;
      return typeof c === "boolean" ? c : null;
    }
    return null;
  };

  const strDetail = (key: string, fallback: string): string => {
    const val = raw[key];
    if (typeof val === "string") return val;
    if (val && typeof val === "object" && "detalle" in val) {
      const d = (val as { detalle?: unknown }).detalle;
      if (typeof d === "string") return d;
    }
    return fallback;
  };

  return [
    {
      clave: "antiguedad",
      label: "Antigüedad",
      cumple: boolOrNull("antiguedad") ?? (colab?.fecha_ingreso ? row.cumple_criterios_auto : null),
      detalle: strDetail(
        "antiguedad",
        colab?.fecha_ingreso
          ? `Ingreso ERP: ${colab.fecha_ingreso}`
          : "Sin fecha de ingreso",
      ),
    },
    {
      clave: "puesto",
      label: "Puesto origen",
      cumple: boolOrNull("puesto") ?? row.cumple_criterios_auto,
      detalle: strDetail(
        "puesto",
        `${colab?.puesto_actual ?? "N/D"} → ${getPuestoObjetivo(row)}`,
      ),
    },
    {
      clave: "edad",
      label: "Edad",
      cumple:
        boolOrNull("edad") ??
        (colab?.edad !== null && colab?.edad !== undefined
          ? row.cumple_criterios_auto
          : null),
      detalle: strDetail(
        "edad",
        colab?.edad !== null && colab?.edad !== undefined
          ? `${colab.edad} años`
          : "Edad no registrada",
      ),
    },
    {
      clave: "memorandum_grave",
      label: "Sin memorándum grave",
      cumple:
        boolOrNull("memorandum_grave") ??
        (colab ? !colab.tiene_memo_grave : null),
      detalle: strDetail(
        "memorandum_grave",
        colab?.tiene_memo_grave ? "Registra memo grave vigente" : "Sin registros",
      ),
    },
    {
      clave: "memorandum_leve_6m",
      label: "Sin memo leve (6m)",
      cumple:
        boolOrNull("memorandum_leve_6m") ??
        (colab ? !colab.tiene_memo_leve_6m : null),
      detalle: strDetail(
        "memorandum_leve_6m",
        colab?.tiene_memo_leve_6m
          ? "Registra memo leve en últimos 6 meses"
          : "Sin registros recientes",
      ),
    },
  ];
}
