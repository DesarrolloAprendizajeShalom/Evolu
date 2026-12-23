import type { OportunidadConRuta } from "@/lib/supabase/database.types";

/**
 * Normaliza un nombre de puesto eliminando tildes, puntuación y diferencias
 * de mayúsculas/espacios para detectar denominaciones equivalentes.
 */
export function normalizePuesto(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

export function splitAreaSede(areaSede: string): { area: string; sede: string } {
  const parts = areaSede.split("/").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return { area: "", sede: "" };
  if (parts.length === 1) return { area: parts[0], sede: "" };
  return { area: parts[0], sede: parts.slice(1).join(" / ") };
}

export function formatDateDDMMYYYY(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export type EvaluacionRutaOportunidad =
  | { tipo: "ok"; mensaje: null }
  | { tipo: "equivalente"; mensaje: string }
  | { tipo: "advertencia"; mensaje: string };

export function evaluarRutaOportunidad(
  op: OportunidadConRuta,
): EvaluacionRutaOportunidad {
  if (!op.ruta_id || !op.ruta) {
    return {
      tipo: "advertencia",
      mensaje: "Sin ruta de carrera vinculada",
    };
  }

  if (!op.ruta.activa) {
    return {
      tipo: "advertencia",
      mensaje: `La ruta "${op.ruta.puesto_origen} → ${op.ruta.puesto_destino}" está inactiva`,
    };
  }

  const objExact = op.puesto_objetivo.trim();
  const destExact = op.ruta.puesto_destino.trim();
  const objNorm = normalizePuesto(objExact);
  const destNorm = normalizePuesto(destExact);

  if (objNorm !== destNorm) {
    return {
      tipo: "advertencia",
      mensaje: `Puesto objetivo "${objExact}" no coincide con destino "${destExact}"`,
    };
  }

  if (objExact !== destExact) {
    return {
      tipo: "equivalente",
      mensaje: `Denominación equivalente a "${destExact}"`,
    };
  }

  return { tipo: "ok", mensaje: null };
}
