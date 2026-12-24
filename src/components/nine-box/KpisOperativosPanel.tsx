"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  abrirCicloAction,
  cerrarCicloAction,
  crearCicloAction,
  editarCicloAction,
  eliminarKpiOperativoAction,
  emitirSnapshotsCicloAction,
  importarKpisMasivoAction,
  previsualizarCicloAction,
  upsertKpiOperativoAction,
  validarDnisKpisAction,
  type BulkKpiRowInput,
} from "@/app/(evolu)/nine-box/ciclos-actions";
import type {
  CodigoKpiOperativo,
  TipoCicloEvaluacion,
} from "@/lib/supabase/database.types";
import type { CiclosYKpisWorkspaceData } from "@/lib/supabase/queries";

const ESTADO_CICLO_BADGE: Record<string, string> = {
  planificado: "bg-slate-100 text-[#3F3F3F] ring-slate-200",
  abierto: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  cerrado: "bg-[#232D5C]/10 text-[#232D5C] ring-[#232D5C]/25",
};

function parseCsvText(text: string): Record<string, string>[] {
  const clean = text.replace(/^\uFEFF/, "");
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];
  const headerLine = lines[0];
  const semiCount = (headerLine.match(/;/g) ?? []).length;
  const commaCount = (headerLine.match(/,/g) ?? []).length;
  const delim = semiCount >= commaCount ? ";" : ",";

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(headerLine).map((h) => h.toLowerCase());
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const vals = splitLine(lines[i]);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? "";
    });
    rows.push(obj);
  }
  return rows;
}

function parseOptionalNumber(raw: unknown): number | null {
  const str = String(raw ?? "")
    .trim()
    .replace(",", ".");
  if (!str) return null;
  const num = Number(str);
  return Number.isFinite(num) ? num : Number.NaN;
}

function pickCol(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    for (const [rk, rv] of Object.entries(row)) {
      if (rk.trim().toLowerCase() === k.toLowerCase()) {
        return String(rv ?? "").trim();
      }
    }
  }
  return "";
}

export function KpisOperativosPanel({
  data,
}: {
  data: CiclosYKpisWorkspaceData;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isAdmin = data.rol === "admin";

  const [selectedCicloId, setSelectedCicloId] = useState<string>(
    data.ciclos[0]?.id ?? "",
  );
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    errores?: string[];
  } | null>(null);
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [previewInfo, setPreviewInfo] = useState<{
    configVersion: number;
    total: number;
    completos: number;
    incompletos: number;
    sinDatos: number;
  } | null>(null);

  // Form crear ciclo
  const [cProgId, setCProgId] = useState(data.programas[0]?.id ?? "");
  const [cCodigo, setCCodigo] = useState("");
  const [cNombre, setCNombre] = useState("");
  const [cTipo, setCTipo] = useState<TipoCicloEvaluacion>("seleccion");
  const [cIni, setCIni] = useState("");
  const [cFin, setCFin] = useState("");
  const [cDesc, setCDesc] = useState("");

  // Form editar ciclo
  const [editCicloId, setEditCicloId] = useState<string | null>(null);

  // Form KPI individual
  const [kDni, setKDni] = useState("");
  const [kCodigo, setKCodigo] = useState<CodigoKpiOperativo>("cumplimiento");
  const [kNombre, setKNombre] = useState("");
  const [kValor, setKValor] = useState("");
  const [kMeta, setKMeta] = useState("");
  const [kCump, setKCump] = useState("");
  const [kNorm, setKNorm] = useState("");
  const [kFuente, setKFuente] = useState("");
  const [kObs, setKObs] = useState("");

  // Importador CSV/XLSX
  const [bulkPreview, setBulkPreview] = useState<{
    fileName: string;
    validas: BulkKpiRowInput[];
    errores: string[];
    nombresPorDni: Record<string, string>;
  } | null>(null);

  const selectedCiclo =
    data.ciclos.find((c) => c.id === selectedCicloId) ?? data.ciclos[0] ?? null;

  const kpisDelCiclo = useMemo(
    () =>
      selectedCiclo
        ? data.kpis.filter((k) => k.ciclo_id === selectedCiclo.id)
        : [],
    [data.kpis, selectedCiclo],
  );

  const cicloCerrado = selectedCiclo?.estado === "cerrado";

  const handleCicloSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = editCicloId
        ? await editarCicloAction({
            id: editCicloId,
            nombre: cNombre,
            fechaInicio: cIni,
            fechaFin: cFin,
            descripcion: cDesc || null,
          })
        : await crearCicloAction({
            programaId: cProgId,
            codigo: cCodigo,
            nombre: cNombre,
            tipo: cTipo,
            fechaInicio: cIni,
            fechaFin: cFin,
            descripcion: cDesc || null,
          });
      if (res.ok) {
        setFeedback({ ok: true, text: res.message ?? "Ciclo guardado." });
        if (!editCicloId && res.data?.id) {
          setSelectedCicloId(res.data.id);
        }
        setEditCicloId(null);
        setCCodigo("");
        setCNombre("");
        setCDesc("");
        router.refresh();
      } else {
        setFeedback({ ok: false, text: res.error ?? "No se pudo guardar el ciclo." });
      }
    });
  };

  const handleKpiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCiclo) return;
    const cump = parseOptionalNumber(kCump);
    const norm = parseOptionalNumber(kNorm);
    const val = parseOptionalNumber(kValor);
    const meta = parseOptionalNumber(kMeta);

    if (cump === null || Number.isNaN(cump) || cump < 0) {
      setFeedback({
        ok: false,
        text: "porcentaje_cumplimiento debe ser numérico y >= 0 (ej. 135.50).",
      });
      return;
    }
    if (norm !== null && (Number.isNaN(norm) || norm < 0 || norm > 100)) {
      setFeedback({
        ok: false,
        text: "porcentaje_normalizado debe estar entre 0 y 100 (o vacío).",
      });
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await upsertKpiOperativoAction({
        cicloId: selectedCiclo.id,
        dni: kDni,
        codigoKpi: kCodigo,
        nombreKpi: kNombre,
        valorObtenido: val !== null && Number.isFinite(val) ? val : null,
        meta: meta !== null && Number.isFinite(meta) ? meta : null,
        porcentajeCumplimiento: cump,
        porcentajeNormalizado: norm,
        fuente: kFuente || null,
        observaciones: kObs || null,
      });
      setFeedback({ ok: res.ok, text: res.error ?? res.message ?? "" });
      if (res.ok) {
        setKDni("");
        setKNombre("");
        setKValor("");
        setKMeta("");
        setKCump("");
        setKNorm("");
        setKObs("");
        router.refresh();
      }
    });
  };

  const handleBulkFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    try {
      let rawRows: Record<string, unknown>[] = [];
      if (file.name.toLowerCase().endsWith(".csv")) {
        const text = await file.text();
        rawRows = parseCsvText(text);
      } else {
        const XLSX = await import("xlsx");
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array" });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) throw new Error("El archivo no contiene hojas.");
        rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
          wb.Sheets[firstSheet],
          { defval: "" },
        );
      }

      if (rawRows.length === 0) {
        setBulkPreview(null);
        setFeedback({ ok: false, text: "El archivo no tiene filas de datos." });
        return;
      }

      const dnis = rawRows
        .map((r) => pickCol(r, ["dni", "documento", "passport number"]))
        .filter(Boolean);
      const valRes = await validarDnisKpisAction(dnis);
      const encontrados = valRes.data?.encontrados ?? {};

      const validas: BulkKpiRowInput[] = [];
      const errores: string[] = [];

      rawRows.forEach((row, idx) => {
        const fila = idx + 2;
        const dni = pickCol(row, ["dni", "documento", "passport number"]);
        const codigoKpi = pickCol(row, ["codigo_kpi", "tipo_kpi", "codigo"]) || "cumplimiento";
        const nombreKpi = pickCol(row, ["nombre_kpi", "kpi", "indicador"]);
        const valorObtenido = parseOptionalNumber(
          pickCol(row, ["valor_obtenido", "valor"]),
        );
        const meta = parseOptionalNumber(pickCol(row, ["meta"]));
        const cump = parseOptionalNumber(
          pickCol(row, ["porcentaje_cumplimiento", "cumplimiento_pct", "cumplimiento"]),
        );
        const norm = parseOptionalNumber(
          pickCol(row, ["porcentaje_normalizado", "normalizado_pct"]),
        );
        const fuente = pickCol(row, ["fuente"]) || null;
        const obs = pickCol(row, ["observaciones", "notas"]) || null;

        if (!dni) {
          errores.push(`Fila ${fila}: DNI/CE vacío.`);
          return;
        }
        if (!encontrados[dni.trim().toUpperCase()] && !encontrados[dni.trim()]) {
          errores.push(`Fila ${fila}: DNI/CE ${dni} no encontrado en el padrón.`);
          return;
        }
        if (!nombreKpi) {
          errores.push(`Fila ${fila}: falta nombre_kpi.`);
          return;
        }
        if (cump === null || Number.isNaN(cump) || cump < 0) {
          errores.push(`Fila ${fila}: porcentaje_cumplimiento inválido.`);
          return;
        }
        if (norm !== null && (Number.isNaN(norm) || norm < 0 || norm > 100)) {
          errores.push(`Fila ${fila}: porcentaje_normalizado fuera de [0, 100].`);
          return;
        }

        validas.push({
          fila,
          dni,
          codigo_kpi: codigoKpi,
          nombre_kpi: nombreKpi,
          valor_obtenido:
            valorObtenido !== null && Number.isFinite(valorObtenido)
              ? valorObtenido
              : null,
          meta: meta !== null && Number.isFinite(meta) ? meta : null,
          porcentaje_cumplimiento: cump,
          porcentaje_normalizado: norm,
          fuente,
          observaciones: obs,
        });
      });

      setBulkPreview({
        fileName: file.name,
        validas,
        errores,
        nombresPorDni: encontrados,
      });
    } catch (err) {
      setBulkPreview(null);
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "No se pudo leer el archivo.",
      });
    } finally {
      e.target.value = "";
    }
  };

  const confirmTarget =
    data.ciclos.find((c) => c.id === confirmCloseId) ?? null;

  return (
    <div className="space-y-5">
      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-[#E81C23]/30 bg-[#E81C23]/5 text-[#991b1b]"
          }`}
        >
          <p className="font-semibold">{feedback.text}</p>
          {feedback.errores && feedback.errores.length > 0 ? (
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {feedback.errores.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* 1. Crear / editar ciclo */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#232D5C]">
            {editCicloId ? "Editar ciclo de evaluación" : "Crear ciclo de evaluación"}
          </h3>
          {editCicloId ? (
            <button
              type="button"
              onClick={() => {
                setEditCicloId(null);
                setCCodigo("");
                setCNombre("");
                setCDesc("");
              }}
              className="text-xs font-medium text-[#3F3F3F]/75 hover:underline"
            >
              Cancelar edición
            </button>
          ) : null}
        </div>
        <form onSubmit={handleCicloSubmit} className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <select
            required
            disabled={Boolean(editCicloId)}
            value={cProgId}
            onChange={(e) => setCProgId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100"
          >
            {data.programas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.codigo}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            disabled={Boolean(editCicloId)}
            value={cCodigo}
            onChange={(e) => setCCodigo(e.target.value)}
            placeholder="Código (ej. C2026-Q1)"
            className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs disabled:bg-slate-100"
          />
          <input
            type="text"
            required
            value={cNombre}
            onChange={(e) => setCNombre(e.target.value)}
            placeholder="Nombre del ciclo *"
            className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
          />
          <select
            disabled={Boolean(editCicloId)}
            value={cTipo}
            onChange={(e) => setCTipo(e.target.value as TipoCicloEvaluacion)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100"
          >
            <option value="seleccion">Selección</option>
            <option value="reevaluacion">Reevaluación</option>
            <option value="calibracion">Calibración</option>
          </select>
          <div className="flex gap-1.5">
            <input
              type="date"
              required
              value={cIni}
              onChange={(e) => setCIni(e.target.value)}
              aria-label="Fecha inicio ciclo"
              className="w-1/2 rounded-lg border border-slate-200 px-1.5 py-2 text-[11px]"
            />
            <input
              type="date"
              required
              value={cFin}
              onChange={(e) => setCFin(e.target.value)}
              aria-label="Fecha fin ciclo"
              className="w-1/2 rounded-lg border border-slate-200 px-1.5 py-2 text-[11px]"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg bg-[#232D5C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1b2349] disabled:opacity-60"
          >
            {editCicloId ? "Guardar cambios" : "Crear ciclo"}
          </button>
        </form>
      </section>

      {/* 2. Listado de ciclos */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-[#232D5C]">
            Ciclos registrados ({data.ciclos.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Ciclo / Programa</th>
                <th className="px-3 py-3">Vigencia</th>
                <th className="px-3 py-3">Estado</th>
                <th className="px-3 py-3 text-center">KPIs</th>
                <th className="px-3 py-3 text-center">Snapshots</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.ciclos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#3F3F3F]/65">
                    Aún no hay ciclos registrados. Crea el primer ciclo arriba para habilitar carga de KPIs y emisión oficial.
                  </td>
                </tr>
              ) : (
                data.ciclos.map((c) => {
                  const selected = c.id === selectedCiclo?.id;
                  const canEmit =
                    c.estado === "abierto" && c.programa_tiene_config_validada;
                  return (
                    <tr
                      key={c.id}
                      className={selected ? "bg-[#232D5C]/[0.03]" : "hover:bg-slate-50/70"}
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCicloId(c.id);
                            setPreviewInfo(null);
                          }}
                          className="text-left"
                        >
                          <p className="font-semibold text-[#232D5C] hover:underline">
                            {c.codigo} · {c.nombre}
                          </p>
                          <p className="text-[11px] text-[#3F3F3F]/70">
                            {c.programa_codigo} · {c.tipo}
                            {!c.programa_tiene_config_validada ? (
                              <span className="ml-1.5 text-amber-800">
                                (Config pendiente de validación)
                              </span>
                            ) : null}
                          </p>
                        </button>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-[#3F3F3F]/80">
                        {c.fecha_inicio} → {c.fecha_fin}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ring-1 ring-inset ${ESTADO_CICLO_BADGE[c.estado] ?? "bg-slate-100"}`}
                        >
                          {c.estado}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center font-mono">
                        {c.total_kpis}
                      </td>
                      <td className="px-3 py-3 text-center font-mono">
                        {c.total_snapshots}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {c.estado !== "cerrado" ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditCicloId(c.id);
                                setCProgId(c.programa_id);
                                setCCodigo(c.codigo);
                                setCNombre(c.nombre);
                                setCTipo(c.tipo);
                                setCIni(c.fecha_inicio);
                                setCFin(c.fecha_fin);
                                setCDesc(c.descripcion ?? "");
                              }}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
                            >
                              Editar
                            </button>
                          ) : null}
                          {c.estado === "planificado" ? (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() =>
                                startTransition(async () => {
                                  const res = await abrirCicloAction(c.id);
                                  setFeedback({
                                    ok: res.ok,
                                    text: res.error ?? res.message ?? "",
                                  });
                                  if (res.ok) router.refresh();
                                })
                              }
                              className="rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              Abrir
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={isPending || !c.programa_tiene_config_validada}
                            title={
                              c.programa_tiene_config_validada
                                ? "Previsualizar en solo lectura"
                                : "El programa aún no tiene configuración validada por D&A"
                            }
                            onClick={() =>
                              startTransition(async () => {
                                const res = await previsualizarCicloAction(c.id);
                                setFeedback({
                                  ok: res.ok,
                                  text: res.error ?? res.message ?? "",
                                });
                                if (res.ok && res.data) setPreviewInfo(res.data);
                              })
                            }
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-[#232D5C] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            Previsualizar
                          </button>
                          <button
                            type="button"
                            disabled={isPending || !canEmit}
                            title={
                              !c.programa_tiene_config_validada
                                ? "Requiere configuración metodológica validada por D&A"
                                : c.estado !== "abierto"
                                  ? "El ciclo debe estar en estado abierto"
                                  : "Emitir snapshots oficiales atómicamente"
                            }
                            onClick={() =>
                              startTransition(async () => {
                                const res = await emitirSnapshotsCicloAction(c.id);
                                setFeedback({
                                  ok: res.ok,
                                  text: res.error ?? res.message ?? "",
                                  errores: res.errores,
                                });
                                if (res.ok) router.refresh();
                              })
                            }
                            className="rounded bg-[#232D5C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1b2349] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            Emitir snapshots
                          </button>
                          {c.estado === "abierto" && isAdmin ? (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setConfirmCloseId(c.id)}
                              className="rounded border border-[#E81C23]/30 bg-white px-2 py-1 text-[11px] font-semibold text-[#E81C23] hover:bg-[#E81C23]/5 disabled:opacity-50"
                            >
                              Cerrar
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {previewInfo ? (
        <div className="rounded-xl border border-[#232D5C]/20 bg-[#232D5C]/[0.03] px-4 py-3 text-xs text-[#232D5C]">
          Previsualización (config v{previewInfo.configVersion}):{" "}
          <strong>{previewInfo.total}</strong> participante(s) —{" "}
          {previewInfo.completos} completos · {previewInfo.incompletos} incompletos ·{" "}
          {previewInfo.sinDatos} sin datos.
        </div>
      ) : null}

      {/* 3. KPIs externos del ciclo seleccionado */}
      {selectedCiclo ? (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#232D5C]">
                KPIs operativos externos — {selectedCiclo.codigo}
              </h3>
              <p className="text-xs text-[#3F3F3F]/75">
                Admite sobrecumplimientos reales (&gt; 100%) en <code className="font-mono">porcentaje_cumplimiento</code> sin tope artificial.
              </p>
            </div>
            {cicloCerrado ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200">
                Ciclo cerrado · Solo lectura
              </span>
            ) : null}
          </div>

          {!cicloCerrado ? (
            <div className="grid gap-4 lg:grid-cols-12">
              <form onSubmit={handleKpiSubmit} className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/50 p-3 lg:col-span-8">
                <p className="text-xs font-semibold text-[#232D5C]">
                  Registro individual de KPI
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={kDni}
                    onChange={(e) => setKDni(e.target.value)}
                    placeholder="DNI / CE *"
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <select
                    value={kCodigo}
                    onChange={(e) => setKCodigo(e.target.value as CodigoKpiOperativo)}
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="cumplimiento">Cumplimiento</option>
                    <option value="calidad">Calidad</option>
                    <option value="autonomia">Autonomía</option>
                    <option value="evolucion">Evolución</option>
                    <option value="tickets">Tickets</option>
                    <option value="otro">Otro</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={kNombre}
                    onChange={(e) => setKNombre(e.target.value)}
                    placeholder="Nombre KPI *"
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <input
                    type="number"
                    step="any"
                    value={kValor}
                    onChange={(e) => setKValor(e.target.value)}
                    placeholder="Valor obtenido"
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="any"
                    value={kMeta}
                    onChange={(e) => setKMeta(e.target.value)}
                    placeholder="Meta"
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={kCump}
                    onChange={(e) => setKCump(e.target.value)}
                    placeholder="Cumpl. % (ej. 135.5)"
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    value={kNorm}
                    onChange={(e) => setKNorm(e.target.value)}
                    placeholder="Norm. 0-100 (opc.)"
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={kFuente}
                    onChange={(e) => setKFuente(e.target.value)}
                    placeholder="Fuente (ej. BI Operaciones)"
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={kObs}
                    onChange={(e) => setKObs(e.target.value)}
                    placeholder="Observaciones"
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={isPending}
                    className="rounded-lg bg-[#232D5C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1b2349] disabled:opacity-60"
                  >
                    Guardar KPI
                  </button>
                </div>
              </form>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3 lg:col-span-4">
                <p className="text-xs font-semibold text-[#232D5C]">
                  Carga masiva CSV / XLSX (<code className="font-mono">;</code> o <code className="font-mono">,</code>, UTF-8)
                </p>
                <p className="text-[11px] text-[#3F3F3F]/75">
                  Columnas: <code className="font-mono">dni</code>, <code className="font-mono">codigo_kpi</code>, <code className="font-mono">nombre_kpi</code>, <code className="font-mono">porcentaje_cumplimiento</code> (opcionales: <code className="font-mono">valor_obtenido</code>, <code className="font-mono">meta</code>, <code className="font-mono">porcentaje_normalizado</code>, <code className="font-mono">fuente</code>).
                </p>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleBulkFile}
                  className="block w-full text-xs text-[#3F3F3F] file:mr-2 file:rounded-lg file:border-0 file:bg-[#232D5C] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                />
                {bulkPreview ? (
                  <div className="rounded border border-slate-200 bg-white p-2.5 text-[11px] space-y-1.5">
                    <p className="font-semibold text-[#232D5C]">
                      {bulkPreview.fileName}: {bulkPreview.validas.length} válidas ·{" "}
                      {bulkPreview.errores.length} errores
                    </p>
                    {bulkPreview.errores.length > 0 ? (
                      <ul className="max-h-20 list-disc overflow-y-auto pl-4 text-[#E81C23]">
                        {bulkPreview.errores.slice(0, 10).map((er) => (
                          <li key={er}>{er}</li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setBulkPreview(null)}
                        className="rounded border border-slate-200 px-2 py-1"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={isPending || bulkPreview.validas.length === 0}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await importarKpisMasivoAction({
                              cicloId: selectedCiclo.id,
                              rows: bulkPreview.validas,
                            });
                            setFeedback({
                              ok: res.ok,
                              text: res.error ?? res.message ?? "",
                              errores: res.errores,
                            });
                            if (res.ok) {
                              setBulkPreview(null);
                              router.refresh();
                            }
                          })
                        }
                        className="rounded bg-[#232D5C] px-2.5 py-1 font-semibold text-white disabled:opacity-50"
                      >
                        Importar ({bulkPreview.validas.length})
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Colaborador</th>
                  <th className="px-3 py-2.5">KPI</th>
                  <th className="px-3 py-2.5 text-right">Valor / Meta</th>
                  <th className="px-3 py-2.5 text-right">Cumplimiento</th>
                  <th className="px-3 py-2.5 text-right">Normalizado</th>
                  <th className="px-3 py-2.5">Fuente</th>
                  {isAdmin && !cicloCerrado ? (
                    <th className="px-3 py-2.5 text-right">Acción</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kpisDelCiclo.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isAdmin && !cicloCerrado ? 7 : 6}
                      className="px-3 py-6 text-center text-[#3F3F3F]/65"
                    >
                      Sin KPIs operativos cargados para este ciclo.
                    </td>
                  </tr>
                ) : (
                  kpisDelCiclo.map((k) => (
                    <tr key={k.id}>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-[#232D5C]">
                          {k.colaborador?.nombres_apellidos ?? "Colaborador"}
                        </p>
                        <p className="font-mono text-[10px] text-[#3F3F3F]/70">
                          {k.colaborador?.dni ?? ""} · {k.colaborador?.agencia_sede ?? ""}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-medium text-[#3F3F3F]">{k.nombre_kpi}</span>
                        <span className="ml-1.5 font-mono text-[10px] uppercase text-[#3F3F3F]/60">
                          {k.codigo_kpi}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {k.valor_obtenido ?? "—"} / {k.meta ?? "—"}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-[#232D5C]">
                        {k.porcentaje_cumplimiento}%
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {k.porcentaje_normalizado !== null
                          ? `${k.porcentaje_normalizado}%`
                          : "—"}
                      </td>
                      <td className="px-3 py-2 text-[#3F3F3F]/75">
                        {k.fuente ?? "—"}
                      </td>
                      {isAdmin && !cicloCerrado ? (
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await eliminarKpiOperativoAction(k.id);
                                setFeedback({
                                  ok: res.ok,
                                  text: res.error ?? res.message ?? "",
                                });
                                if (res.ok) router.refresh();
                              })
                            }
                            className="font-semibold text-[#E81C23] hover:underline"
                          >
                            Eliminar
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Modal de confirmación irreversible para cerrar ciclo (solo admin) */}
      {confirmTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <h4 className="text-base font-bold text-[#232D5C]">
              Cerrar definitivamente {confirmTarget.codigo}
            </h4>
            <p className="mt-2 text-xs text-[#3F3F3F]/80">
              Esta acción es <strong className="text-[#E81C23]">irreversible</strong>. Los snapshots y KPIs operativos asociados a este ciclo quedarán protegidos contra modificaciones y eliminaciones mediante triggers de base de datos.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCloseId(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  const cid = confirmTarget.id;
                  setConfirmCloseId(null);
                  startTransition(async () => {
                    const res = await cerrarCicloAction(cid);
                    setFeedback({ ok: res.ok, text: res.error ?? res.message ?? "" });
                    if (res.ok) router.refresh();
                  });
                }}
                className="rounded-lg bg-[#E81C23] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#c5161c] disabled:opacity-60"
              >
                Confirmar cierre irreversible
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
