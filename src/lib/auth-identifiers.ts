export const INTERNAL_EMAIL_DOMAIN = "shalomcontrol.com";

/**
 * Normaliza un número de documento (DNI, CE o Pasaporte) eliminando espacios
 * y preservando intactos los ceros a la izquierda (ej. CE "001234567").
 */
export function normalizeDni(value: string): string {
  return value.replace(/\s+/g, "").trim().toUpperCase();
}

/**
 * Acepta DNI de 8 dígitos, Carnet de Extranjería con ceros iniciales (00...)
 * o Pasaporte alfanumérico de 6 a 20 caracteres.
 */
export function isValidDni(dni: string): boolean {
  return /^[A-Za-z0-9]{6,20}$/.test(dni);
}

export const isValidDocument = isValidDni;

export function dniToInternalEmail(dni: string): string {
  return `${normalizeDni(dni).toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`;
}

export function resolveLoginEmail(identifier: string): string {
  const clean = identifier.trim().toLowerCase();
  if (clean.includes("@")) {
    return clean;
  }
  return `${normalizeDni(clean).toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`;
}
