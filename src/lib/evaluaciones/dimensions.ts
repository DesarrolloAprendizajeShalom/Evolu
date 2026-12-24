/**
 * Normaliza etiquetas de dimensiones y puestos para filtros y claves únicas,
 * conservando siempre el texto original en base de datos para visualización.
 */
export function normalizarTextoClave(value: string | null | undefined): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

export function normalizarDimension(
  dimension: string | null | undefined,
): string | null {
  const cleaned = normalizarTextoClave(dimension);
  return cleaned.length > 0 ? cleaned : null;
}

export function normalizarDireccionItem(
  value: string | null | undefined,
): "DIRECTA" | "INVERSA" | "N/A" {
  const norm = normalizarTextoClave(value);
  if (norm === "DIRECTA") return "DIRECTA";
  if (norm === "INVERSA") return "INVERSA";
  return "N/A";
}

export function normalizarEstadoItem(
  value: string | null | undefined,
): "ACTIVA" | "INACTIVA" {
  const norm = normalizarTextoClave(value);
  if (norm === "INACTIVA" || norm === "INACTIVO" || norm === "NO") {
    return "INACTIVA";
  }
  return "ACTIVA";
}

export function parseFlagSiNo(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  const norm = normalizarTextoClave(String(value ?? ""));
  return norm === "SI" || norm === "TRUE" || norm === "1" || norm === "X";
}
