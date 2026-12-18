export const INTERNAL_EMAIL_DOMAIN = "shalomcontrol.com";

export function normalizeDni(value: string): string {
  return value.replace(/\s+/g, "").trim();
}

export function isValidDni(dni: string): boolean {
  return /^[0-9]{8}$/.test(dni);
}

export function dniToInternalEmail(dni: string): string {
  return `${normalizeDni(dni)}@${INTERNAL_EMAIL_DOMAIN}`;
}

export function resolveLoginEmail(identifier: string): string {
  const clean = identifier.trim().toLowerCase();
  if (clean.includes("@")) {
    return clean;
  }
  return `${normalizeDni(clean)}@${INTERNAL_EMAIL_DOMAIN}`;
}
