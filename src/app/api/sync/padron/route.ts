import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { normalizeDni } from "@/lib/auth-identifiers";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_ROWS_PER_BATCH = 1000;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RawSheetRecord = Record<string, unknown>;

interface NormalizedSyncRow {
  dni: string;
  nombres_apellidos: string;
  primer_nombre: string | null;
  segundo_nombre: string | null;
  apellido_paterno: string | null;
  apellido_materno: string | null;
  puesto_actual: string | null;
  agencia_sede: string | null;
  area: string | null;
  departamento: string | null;
  telefono: string | null;
  genero: string | null;
  tipo_relevo: string | null;
  fecha_nacimiento: string | null;
  fecha_ingreso: string | null;
  fecha_relevo: string | null;
  edad: string | null;
  remuneracion_mensual: string | null;
  status_erp: string;
}

function timingSafeSecretMatch(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function extractBearerSecret(req: NextRequest): string {
  const authHeader = req.headers.get("authorization") ?? "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  return (req.headers.get("x-sync-secret") ?? "").trim();
}

function pickField(
  row: RawSheetRecord,
  keys: string[],
): unknown {
  for (const key of keys) {
    if (key in row && row[key] !== undefined && row[key] !== null) {
      return row[key];
    }
  }
  return null;
}

function cleanText(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).replace(/\s+/g, " ").trim();
  return s.length > 0 ? s : null;
}

function normalizeDate(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;

  if (typeof val === "number" && Number.isFinite(val) && val > 1000 && val < 100000) {
    // Número de serie de fecha de Excel / Google Sheets (epoch 1899-12-30)
    const utcDays = Math.floor(val - 25569);
    const utcMs = utcDays * 86400 * 1000;
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
    return null;
  }

  const raw = String(val).trim();
  if (!raw) return null;

  // YYYY-MM-DD o YYYY-MM-DDTHH:mm...
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // DD/MM/YYYY o DD-MM-YYYY (formato estándar Perú/Latam en planillas)
  const dmyMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    const year = dmyMatch[3];
    if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  return null;
}

function normalizeEdad(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number.parseInt(String(val).replace(/[^\d]/g, ""), 10);
  if (Number.isFinite(n) && n >= 15 && n <= 95) {
    return String(n);
  }
  return null;
}

function normalizeSalary(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") {
    return Number.isFinite(val) && val >= 0 ? val.toFixed(2) : null;
  }

  let s = String(val).replace(/[^\d.,]/g, "").trim();
  if (!s) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    // Soporta tanto 1,850.50 (US/PE) como 1.850,50 (ES/Latam)
    s =
      lastComma > lastDot
        ? s.replace(/\./g, "").replace(",", ".")
        : s.replace(/,/g, "");
  } else if (lastComma !== -1) {
    const decimals = s.length - lastComma - 1;
    s = decimals === 1 || decimals === 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  }

  const num = Number.parseFloat(s);
  if (!Number.isFinite(num) || num < 0) return null;
  return num.toFixed(2);
}

function normalizeStatus(val: unknown): string {
  const s = String(val ?? "active")
    .trim()
    .toLowerCase()
    .replace(/\.+$/, "");

  if (s === "active" || s === "activo") return "active";
  if (s === "inactive" || s === "inactivo" || s === "cesado") return "inactive";
  if (s === "no reportado" || s === "no_reportado") return "no reportado";
  if (s === "no inicio laboral" || s === "no_inicio_laboral") {
    return "no inicio laboral";
  }
  return "no reportado";
}

function normalizeRow(row: RawSheetRecord): NormalizedSyncRow {
  const rawDni = pickField(row, [
    "dni",
    "Passport Number",
    "passport_number",
    "Documento",
    "DNI",
  ]);
  const dni = rawDni !== null ? normalizeDni(String(rawDni)) : "";

  const primerNombre = cleanText(
    pickField(row, ["primer_nombre", "First Name", "first_name"]),
  );
  const segundoNombre = cleanText(
    pickField(row, ["segundo_nombre", "Middle Name", "middle_name"]),
  );
  const apellidoPaterno = cleanText(
    pickField(row, ["apellido_paterno", "Apellido Paterno"]),
  );
  const apellidoMaterno = cleanText(
    pickField(row, ["apellido_materno", "Apellido Materno"]),
  );

  const nombreCompleto =
    cleanText(
      pickField(row, [
        "nombres_apellidos",
        "Nombre Completo",
        "nombre_completo",
      ]),
    ) ??
    ([apellidoPaterno, apellidoMaterno, primerNombre, segundoNombre]
      .filter(Boolean)
      .join(" ") ||
      "");

  return {
    dni,
    nombres_apellidos: nombreCompleto,
    primer_nombre: primerNombre,
    segundo_nombre: segundoNombre,
    apellido_paterno: apellidoPaterno,
    apellido_materno: apellidoMaterno,
    puesto_actual: cleanText(
      pickField(row, ["puesto_actual", "Designation", "designation", "Puesto"]),
    ),
    agencia_sede: cleanText(
      pickField(row, ["agencia_sede", "Branch", "branch", "Sede"]),
    ),
    area: cleanText(pickField(row, ["area", "Área", "Area"])),
    departamento: cleanText(
      pickField(row, ["departamento", "Department", "department"]),
    ),
    telefono: cleanText(
      pickField(row, ["telefono", "Mobile", "mobile", "Celular"]),
    ),
    genero: cleanText(pickField(row, ["genero", "Gender", "gender"])),
    tipo_relevo: cleanText(
      pickField(row, ["tipo_relevo", "Tipo de Relevo"]),
    ),
    fecha_nacimiento: normalizeDate(
      pickField(row, ["fecha_nacimiento", "Date of Birth", "date_of_birth"]),
    ),
    fecha_ingreso: normalizeDate(
      pickField(row, [
        "fecha_ingreso",
        "Fecha de Ingreso Real",
        "fecha_ingreso_real",
      ]),
    ),
    fecha_relevo: normalizeDate(
      pickField(row, ["fecha_relevo", "Fecha de Relevo"]),
    ),
    edad: normalizeEdad(
      pickField(row, ["edad", "Edad del Trabajador", "Edad"]),
    ),
    remuneracion_mensual: normalizeSalary(
      pickField(row, [
        "remuneracion_mensual",
        "Remuneracion Mensual",
        "Remuneración Mensual",
      ]),
    ),
    status_erp: normalizeStatus(
      pickField(row, ["status_erp", "Status", "status"]),
    ),
  };
}

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.SYNC_PADRON_SECRET?.trim() ?? "";
  if (expectedSecret.length < 24) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "SYNC_PADRON_SECRET no está configurado o es demasiado corto (mínimo 24 caracteres).",
      },
      { status: 503 },
    );
  }

  const providedSecret = extractBearerSecret(req);
  if (!providedSecret || !timingSafeSecretMatch(providedSecret, expectedSecret)) {
    return NextResponse.json(
      { ok: false, error: "Token de sincronización inválido o ausente." },
      { status: 401 },
    );
  }

  let body: {
    batch_id?: unknown;
    origen?: unknown;
    lote_numero?: unknown;
    total_lotes?: unknown;
    rows?: unknown;
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "El cuerpo JSON de la petición es inválido." },
      { status: 400 },
    );
  }

  if (!Array.isArray(body.rows)) {
    return NextResponse.json(
      { ok: false, error: "El campo 'rows' debe ser un arreglo." },
      { status: 400 },
    );
  }

  if (body.rows.length > MAX_ROWS_PER_BATCH) {
    return NextResponse.json(
      {
        ok: false,
        error: `Cada lote puede contener como máximo ${MAX_ROWS_PER_BATCH} filas (recibidas: ${body.rows.length}).`,
      },
      { status: 413 },
    );
  }

  const rawBatchId = typeof body.batch_id === "string" ? body.batch_id.trim() : "";
  const batchId = UUID_REGEX.test(rawBatchId) ? rawBatchId : crypto.randomUUID();
  const origen =
    cleanText(body.origen) ?? "google_apps_script";
  const loteNumero = Math.max(
    1,
    Number.parseInt(String(body.lote_numero ?? "1"), 10) || 1,
  );
  const totalLotes = Math.max(
    loteNumero,
    Number.parseInt(String(body.total_lotes ?? "1"), 10) || 1,
  );

  const normalizedRows: NormalizedSyncRow[] = body.rows.map((item) =>
    normalizeRow(
      item && typeof item === "object" ? (item as RawSheetRecord) : {},
    ),
  );

  try {
    const adminClient = createAdminClient();
    const { data, error } = await adminClient.rpc("sync_padron_lote", {
      p_rows: normalizedRows,
      p_origen: origen,
      p_batch_id: batchId,
      p_lote_numero: loteNumero,
      p_total_lotes: totalLotes,
      p_errores_previos: [],
    });

    if (error) {
      return NextResponse.json(
        { ok: false, error: `Error al sincronizar lote: ${error.message}` },
        { status: 500 },
      );
    }

    const rpcResult = (data ?? {}) as {
      batch_id?: string;
      lote_numero?: number;
      total_lotes?: number;
      recibidas?: number;
      insertados?: number;
      actualizados?: number;
      cesados_padron?: number;
      usuarios_desactivados?: number;
      errores_count?: number;
      auth_user_ids_desactivar?: string[];
    };

    const authIdsToBan = Array.isArray(rpcResult.auth_user_ids_desactivar)
      ? rpcResult.auth_user_ids_desactivar.filter((id) => UUID_REGEX.test(id))
      : [];

    let authBaneados = 0;
    if (authIdsToBan.length > 0) {
      const banResults = await Promise.allSettled(
        authIdsToBan.map((uid) =>
          adminClient.auth.admin.updateUserById(uid, {
            ban_duration: "876000h",
          }),
        ),
      );
      authBaneados = banResults.filter(
        (res) => res.status === "fulfilled" && !res.value.error,
      ).length;
    }

    return NextResponse.json({
      ok: true,
      batch_id: rpcResult.batch_id ?? batchId,
      lote_numero: rpcResult.lote_numero ?? loteNumero,
      total_lotes: rpcResult.total_lotes ?? totalLotes,
      recibidas: rpcResult.recibidas ?? normalizedRows.length,
      insertados: rpcResult.insertados ?? 0,
      actualizados: rpcResult.actualizados ?? 0,
      cesados_padron: rpcResult.cesados_padron ?? 0,
      usuarios_desactivados: rpcResult.usuarios_desactivados ?? 0,
      auth_baneados: authBaneados,
      errores_count: rpcResult.errores_count ?? 0,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Error inesperado en sincronización de padrón.",
      },
      { status: 500 },
    );
  }
}
