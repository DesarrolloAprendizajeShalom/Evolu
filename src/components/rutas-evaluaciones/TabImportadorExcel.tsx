"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon } from "@/components/icons";
import { KpiCard } from "@/components/ui/primitives";
import {
  analizarHojasExcelEvaluaciones,
  type ExcelImportPreview,
} from "@/lib/evaluaciones/excel-import";
import type { EvaluacionImportLog } from "@/lib/supabase/database.types";
import {
  importarBancoExcelAction,
  type ImportarBancoResult,
} from "@/app/(evolu)/rutas-evaluaciones/actions";

export function TabImportadorExcel({
  importLogs,
  onImported,
}: {
  importLogs: EvaluacionImportLog[];
  onImported: (res: ImportarBancoResult) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [archivoNombre, setArchivoNombre] = useState("");
  const [preview, setPreview] = useState<ExcelImportPreview | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [resultadoFinal, setResultadoFinal] =
    useState<ImportarBancoResult["resumen"] | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setResultadoFinal(null);
    setArchivoNombre(file.name);

    try {
      const XLSX = await import("xlsx");
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });

      const findSheet = (target: string) =>
        workbook.SheetNames.find(
          (name) => name.trim().toLowerCase() === target.toLowerCase(),
        );

      const namePreg = findSheet("PReguntas") ?? findSheet("Preguntas");
      const nameAlt = findSheet("Alternativas");

      if (!namePreg || !nameAlt) {
        setPreview(null);
        setParseError(
          `El archivo debe contener las hojas "PReguntas" y "Alternativas". Hojas encontradas: ${workbook.SheetNames.join(", ")}.`,
        );
        return;
      }

      const rawPreguntas = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[namePreg],
        { defval: "" },
      );
      const rawAlternativas = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[nameAlt],
        { defval: "" },
      );

      const analyzed = analizarHojasExcelEvaluaciones(
        rawPreguntas,
        rawAlternativas,
      );
      setPreview(analyzed);
    } catch (err) {
      setPreview(null);
      setParseError(
        err instanceof Error
          ? `No se pudo leer el archivo Excel: ${err.message}`
          : "Error al leer el archivo Excel.",
      );
    }
  };

  const handleConfirmImport = () => {
    if (!preview || preview.erroresBloqueantes.length > 0) return;

    startTransition(async () => {
      const res = await importarBancoExcelAction({
        archivoNombre,
        preguntas: preview.preguntasValidas,
        alternativas: preview.alternativasValidas,
        huerfanasOmitidas: preview.huerfanas.length,
        inactivasOmitidas: preview.inactivasOmitidasTotal,
        advertencias: preview.advertencias,
      });

      onImported(res);
      if (res.ok && res.resumen) {
        setResultadoFinal(res.resumen);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#232D5C]">
              Importador Excel de 2 hojas (`PReguntas` + `Alternativas`)
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-[#3F3F3F]/80">
              Carga un archivo <strong>.xlsx</strong> en un solo flujo. El
              sistema descarta filas <code className="font-mono">INACTIVA</code>,
              detecta y omite automáticamente alternativas huérfanas, normaliza
              dimensiones para filtros (conservando el texto original), preserva
              saltos de línea (<code className="font-mono">EVA-007</code>) y{" "}
              <strong>respeta literalmente cada PUNTAJE sin invertirlo</strong>.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-[#3F3F3F]">
            <p className="font-semibold text-[#232D5C]">
              {archivoNombre
                ? `Archivo seleccionado: ${archivoNombre}`
                : "Selecciona tu archivo Excel de banco de evaluaciones (.xlsx / .xls)"}
            </p>
            <p className="mt-1 text-slate-500">
              Hoja 1: <code>PReguntas</code> (11 columnas) · Hoja 2:{" "}
              <code>Alternativas</code> (6 columnas).
            </p>
          </div>

          <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]">
            Elegir archivo Excel
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        {parseError ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#E81C23]/50 bg-[#E81C23]/15 px-4 py-3 text-xs font-medium text-[#3F3F3F]"
          >
            {parseError}
          </div>
        ) : null}
      </section>

      {/* Vista previa */}
      {preview ? (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#232D5C]">
                Reporte previo antes de importar
              </h3>
              <p className="text-xs text-slate-500">
                Revisa advertencias y alternativas huérfanas antes de ejecutar
                el upsert (primero preguntas, luego alternativas).
              </p>
            </div>

            <button
              type="button"
              disabled={isPending || preview.erroresBloqueantes.length > 0}
              onClick={handleConfirmImport}
              className="rounded-lg bg-[#232D5C] px-5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1b2349] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPending
                ? "Importando a Supabase..."
                : "Confirmar e importar banco"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <KpiCard
              compact
              label="Preguntas activas"
              value={preview.preguntasValidas.length}
              tone="blue"
            />
            <KpiCard
              compact
              label="Alternativas vinculadas"
              value={preview.alternativasValidas.length}
              tone="emerald"
            />
            <KpiCard
              compact
              label="Huérfanas omitidas"
              value={preview.huerfanas.length}
              tone="amber"
            />
            <KpiCard
              compact
              label="Inactivas omitidas"
              value={preview.inactivasOmitidasTotal}
              tone="slate"
            />
          </div>

          {preview.erroresBloqueantes.length > 0 ? (
            <div className="rounded-xl border border-[#E81C23]/50 bg-[#E81C23]/15 p-4 text-xs text-[#3F3F3F]">
              <p className="font-bold text-[#E81C23]">
                Errores bloqueantes ({preview.erroresBloqueantes.length})
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {preview.erroresBloqueantes.slice(0, 15).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {preview.advertencias.length > 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">
                  Advertencias no bloqueantes ({preview.advertencias.length})
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 leading-5">
                  {preview.advertencias.map((adv, i) => (
                    <li key={i}>{adv}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {/* Desglose por evaluación */}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Evaluación</th>
                  <th className="px-4 py-2.5 text-center">Preguntas activas</th>
                  <th className="px-4 py-2.5 text-center">Alternativas</th>
                  <th className="px-4 py-2.5 text-center">Críticas</th>
                  <th className="px-4 py-2.5 text-center">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {preview.resumenPorEvaluacion.map((r) => (
                  <tr key={r.id_evaluacion}>
                    <td className="px-4 py-2 font-mono font-semibold text-[#232D5C]">
                      {r.id_evaluacion}
                    </td>
                    <td className="px-4 py-2 text-center font-semibold">
                      {r.preguntas}
                    </td>
                    <td className="px-4 py-2 text-center">{r.alternativas}</td>
                    <td className="px-4 py-2 text-center text-[#E81C23]">
                      {r.criticas}
                    </td>
                    <td className="px-4 py-2 text-center text-amber-700">
                      {r.control}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Lista de huérfanas detectadas */}
          {preview.huerfanas.length > 0 ? (
            <details className="rounded-lg border border-amber-200 bg-amber-50/40 px-4 py-2.5 text-xs">
              <summary className="cursor-pointer font-semibold text-amber-950">
                Ver detalle de {preview.huerfanas.length} alternativa(s)
                huérfana(s) omitida(s)
              </summary>
              <div className="mt-2 max-h-48 overflow-y-auto">
                <ul className="space-y-1 font-mono text-[11px] text-amber-900">
                  {preview.huerfanas.map((h) => (
                    <li key={h.id_alternativa}>
                      {h.id_alternativa} → sin pregunta {h.id_pregunta} (
                      {h.alternativa} = {h.puntaje})
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          ) : null}
        </section>
      ) : null}

      {/* Resumen final de la última ejecución */}
      {resultadoFinal ? (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950">
          <p className="font-bold">Resultado final de importación</p>
          <p className="mt-1">
            Preguntas insertadas: <strong>{resultadoFinal.insertadas}</strong> ·
            Preguntas actualizadas:{" "}
            <strong>{resultadoFinal.actualizadas}</strong> · Alternativas
            insertadas: <strong>{resultadoFinal.alternativasInsertadas}</strong>{" "}
            · Alternativas actualizadas:{" "}
            <strong>{resultadoFinal.alternativasActualizadas}</strong> ·
            Huérfanas omitidas:{" "}
            <strong>{resultadoFinal.huerfanasOmitidas}</strong> · Inactivas
            omitidas: <strong>{resultadoFinal.inactivasOmitidas}</strong>.
          </p>
        </section>
      ) : null}

      {/* Historial de importaciones */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-sm font-bold text-[#232D5C]">
            Historial reciente de importaciones
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Fecha</th>
                <th className="px-4 py-2.5">Archivo</th>
                <th className="px-3 py-2.5 text-center">Insertadas</th>
                <th className="px-3 py-2.5 text-center">Actualizadas</th>
                <th className="px-3 py-2.5 text-center">Huérfanas</th>
                <th className="px-3 py-2.5 text-center">Inactivas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {importLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Aún no se han ejecutado importaciones Excel del banco.
                  </td>
                </tr>
              ) : (
                importLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                      {new Date(log.created_at).toLocaleString("es-PE")}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-[#232D5C]">
                      {log.archivo_nombre}
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold text-emerald-700">
                      {log.insertadas}
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold text-[#232D5C]">
                      {log.actualizadas}
                    </td>
                    <td className="px-3 py-2.5 text-center text-amber-700">
                      {log.huerfanas_omitidas}
                    </td>
                    <td className="px-3 py-2.5 text-center text-slate-500">
                      {log.inactivas_omitidas}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
