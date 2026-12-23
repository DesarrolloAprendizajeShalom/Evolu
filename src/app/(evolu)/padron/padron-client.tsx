"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SearchIcon, XIcon } from "@/components/icons";
import { EmptyTableRow, KpiCard } from "@/components/ui/primitives";
import type {
  PadronColaboradorConCompensacion,
  RolUsuario,
  StatusErp,
} from "@/lib/supabase/database.types";
import type { PadronPaginadoResult } from "@/lib/supabase/queries";
import { toggleMemoPadronAction, type PadronActionResult } from "./actions";

const STATUS_BADGE: Record<StatusErp, string> = {
  active: "bg-emerald-50/90 text-emerald-800 ring-emerald-200",
  inactive: "bg-[#E81C23]/12 text-[#E81C23] ring-[#E81C23]/30",
  "no reportado": "bg-amber-50/90 text-amber-800 ring-amber-200",
  "no inicio laboral": "bg-slate-100 text-[#3F3F3F] ring-slate-200",
};

const PEN_FORMATTER = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
});

function formatDateEs(value: string | null): string {
  if (!value) return "—";
  const parts = value.split("-");
  if (parts.length !== 3) return value;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeEs(value: string | null): string {
  if (!value) return "Sin sincronizaciones registradas";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("es-PE", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function PadronClient({
  result,
  rol,
  initialFilters,
}: {
  result: PadronPaginadoResult;
  rol: RolUsuario;
  initialFilters: {
    q: string;
    status: string;
    agencia: string;
    puesto: string;
  };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [q, setQ] = useState(initialFilters.q);
  const [status, setStatus] = useState(initialFilters.status);
  const [agencia, setAgencia] = useState(initialFilters.agencia);
  const [puesto, setPuesto] = useState(initialFilters.puesto);
  const [pageSize, setPageSize] = useState(String(result.pageSize));

  const [selectedRow, setSelectedRow] =
    useState<PadronColaboradorConCompensacion | null>(null);
  const [feedback, setFeedback] = useState<PadronActionResult | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canManageMemos = rol === "admin" || rol === "desarrollador";
  const isStaff = rol === "admin" || rol === "desarrollador";

  const pushQuery = (overrides: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(overrides).forEach(([key, val]) => {
      if (val && val.trim().length > 0) {
        params.set(key, val.trim());
      } else {
        params.delete(key);
      }
    });
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname);
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    pushQuery({
      q,
      status,
      agencia,
      puesto,
      pageSize,
      page: "1",
    });
  };

  const handleClearFilters = () => {
    setQ("");
    setStatus("");
    setAgencia("");
    setPuesto("");
    setPageSize("25");
    startTransition(() => {
      router.push(pathname);
    });
  };

  const handlePageChange = (targetPage: number) => {
    if (targetPage < 1 || targetPage > result.totalPages) return;
    pushQuery({ page: String(targetPage) });
  };

  const handleToggleMemo = (
    row: PadronColaboradorConCompensacion,
    field: "tiene_memo_grave" | "tiene_memo_leve_6m",
  ) => {
    setBusyId(row.id);
    startTransition(async () => {
      const nextVal = !row[field];
      const res = await toggleMemoPadronAction(row.id, field, nextVal);
      setFeedback(res);
      if (res.ok && selectedRow?.id === row.id) {
        setSelectedRow({ ...selectedRow, [field]: nextVal });
      }
      setBusyId(null);
      router.refresh();
    });
  };

  const startIndex =
    result.totalCount === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const endIndex = Math.min(result.page * result.pageSize, result.totalCount);

  return (
    <div className="space-y-6">
      {/* KPIs globales del padrón */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total en padrón"
          value={result.stats.total.toLocaleString("es-PE")}
          helper={`Última sync: ${formatDateTimeEs(result.ultimaSyncAt)}`}
          tone="blue"
        />
        <KpiCard
          label="Activos ERP"
          value={result.stats.activos.toLocaleString("es-PE")}
          helper="Habilitados para acceso por DNI / CE"
          tone="emerald"
        />
        <KpiCard
          label="Inactivos / Relevo"
          value={result.stats.inactivos.toLocaleString("es-PE")}
          helper="Acceso bloqueado automáticamente"
          tone="rose"
        />
        <KpiCard
          label="No reportado / Sin inicio"
          value={result.stats.otros.toLocaleString("es-PE")}
          helper="Estados transitorios en planilla"
          tone="amber"
        />
      </div>

      {/* Nota informativa cuando aún no hay carga de Google Sheet */}
      {result.stats.total === 0 && isStaff ? (
        <div className="rounded-xl border border-slate-200 border-l-4 border-l-[#232D5C] bg-white p-4 shadow-2xs">
          <p className="text-sm font-semibold text-[#232D5C]">
            Planilla lista para sincronizar desde Google Sheets
          </p>
          <p className="mt-1 text-xs leading-5 text-[#3F3F3F]/80">
            El endpoint{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">
              POST /api/sync/padron
            </code>{" "}
            recibe lotes de 500 filas desde Google Apps Script conservando los{" "}
            <strong>00 iniciales</strong> de Carnet de Extranjería. Todo
            colaborador en estado <strong>active</strong> podrá iniciar sesión
            usando su documento como usuario y contraseña.
          </p>
        </div>
      ) : null}

      {/* Feedback de mutaciones */}
      {feedback ? (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50/80 text-emerald-900"
              : "border-[#E81C23]/50 bg-[#E81C23]/15 text-[#3F3F3F]"
          }`}
        >
          <span>{feedback.ok ? feedback.message : feedback.error}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-1 hover:bg-white/60"
            aria-label="Cerrar notificación"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Filtros en servidor */}
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar DNI, CE (00...), nombres, puesto o sede..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:ring-2 focus:ring-[#232D5C]/15"
            />
          </div>

          <select
            value={status}
            onChange={(e) => {
              const val = e.target.value;
              setStatus(val);
              pushQuery({ status: val, page: "1" });
            }}
            aria-label="Filtrar por estado ERP"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          >
            <option value="">Todos los estados</option>
            <option value="active">active (Activos)</option>
            <option value="inactive">inactive (Cesados)</option>
            <option value="no reportado">no reportado</option>
            <option value="no inicio laboral">no inicio laboral</option>
          </select>

          <input
            type="text"
            value={agencia}
            onChange={(e) => setAgencia(e.target.value)}
            placeholder="Agencia / Branch..."
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          />

          <input
            type="text"
            value={puesto}
            onChange={(e) => setPuesto(e.target.value)}
            placeholder="Puesto / Designation..."
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          />

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isPending}
              className="flex-1 rounded-lg bg-[#232D5C] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#1b2349] disabled:opacity-60"
            >
              {isPending ? "Buscando..." : "Filtrar"}
            </button>
            <button
              type="button"
              onClick={handleClearFilters}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#3F3F3F] hover:bg-slate-50"
            >
              Limpiar
            </button>
          </div>
        </div>
      </form>

      {/* Tabla paginada */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-xs text-[#3F3F3F]/80">
          <span>
            Mostrando{" "}
            <strong className="text-[#232D5C]">
              {startIndex.toLocaleString("es-PE")}–
              {endIndex.toLocaleString("es-PE")}
            </strong>{" "}
            de{" "}
            <strong className="text-[#232D5C]">
              {result.totalCount.toLocaleString("es-PE")}
            </strong>{" "}
            registros
            {rol === "evaluador" ? " (filtrado por tu agencia asignada)" : ""}
          </span>

          <div className="flex items-center gap-2">
            <label htmlFor="padron-page-size">Filas por página:</label>
            <select
              id="padron-page-size"
              value={pageSize}
              onChange={(e) => {
                const nextSize = e.target.value;
                setPageSize(nextSize);
                pushQuery({ pageSize: nextSize, page: "1" });
              }}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#3F3F3F]"
            >
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-[#3F3F3F]/75">
              <tr>
                <th className="px-4 py-3">Documento</th>
                <th className="px-4 py-3">Colaborador</th>
                <th className="px-4 py-3">Puesto / Departamento</th>
                <th className="px-4 py-3">Sede (Branch)</th>
                <th className="px-4 py-3">Ingreso / Edad</th>
                <th className="px-4 py-3">Estado ERP</th>
                <th className="px-4 py-3">Disciplina</th>
                {result.canViewSalary ? (
                  <th className="px-4 py-3 text-right">Remuneración</th>
                ) : null}
                <th className="px-4 py-3 text-right">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {result.rows.length === 0 ? (
                <EmptyTableRow
                  colSpan={result.canViewSalary ? 9 : 8}
                  title="Sin colaboradores en esta vista"
                  description="No se encontraron colaboradores en el padrón con los filtros aplicados."
                />
              ) : (
                result.rows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-mono text-xs font-semibold text-[#232D5C]">
                        {row.dni}
                      </span>
                      {row.usuario_id ? (
                        <span className="mt-1 block text-[11px] font-medium text-emerald-700">
                          Cuenta EVOLU activa
                        </span>
                      ) : row.activo_erp ? (
                        <span className="mt-1 block text-[11px] text-slate-400">
                          JIT pendiente
                        </span>
                      ) : null}
                    </td>

                    <td className="px-4 py-3">
                      <p className="font-medium text-[#232D5C]">
                        {row.nombres_apellidos}
                      </p>
                      <p className="text-xs text-[#3F3F3F]/70">
                        {row.telefono ? `Cel. ${row.telefono}` : "Sin celular"}
                        {row.genero ? ` · ${row.genero}` : ""}
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      <p className="font-medium text-[#3F3F3F]">
                        {row.puesto_actual}
                      </p>
                      <p className="text-xs text-[#3F3F3F]/70">
                        {row.departamento ?? row.area}
                        {row.departamento && row.area !== row.departamento
                          ? ` · ${row.area}`
                          : ""}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-xs text-[#3F3F3F]">
                      {row.agencia_sede}
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap text-xs text-[#3F3F3F]/85">
                      <p>{formatDateEs(row.fecha_ingreso)}</p>
                      <p className="text-[11px] text-slate-400">
                        {row.edad !== null ? `${row.edad} años` : "Edad N/D"}
                      </p>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                          STATUS_BADGE[row.status_erp] ??
                          STATUS_BADGE["no reportado"]
                        }`}
                      >
                        {row.status_erp}
                      </span>
                      {row.fecha_relevo ? (
                        <span className="mt-1 block text-[11px] text-[#E81C23]">
                          Relevo: {formatDateEs(row.fecha_relevo)}
                        </span>
                      ) : null}
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      {row.tiene_memo_grave || row.tiene_memo_leve_6m ? (
                        <div className="flex flex-col gap-1">
                          {row.tiene_memo_grave ? (
                            <span className="inline-flex w-fit rounded bg-[#E81C23]/15 px-2 py-0.5 text-[11px] font-semibold text-[#E81C23]">
                              Memo grave
                            </span>
                          ) : null}
                          {row.tiene_memo_leve_6m ? (
                            <span className="inline-flex w-fit rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              Memo leve &lt;6m
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-emerald-700">
                          Sin memos
                        </span>
                      )}
                    </td>

                    {result.canViewSalary ? (
                      <td className="px-4 py-3 text-right whitespace-nowrap font-mono text-xs font-semibold text-[#232D5C]">
                        {row.compensacion?.remuneracion_mensual !== null &&
                        row.compensacion?.remuneracion_mensual !== undefined
                          ? PEN_FORMATTER.format(
                              Number(row.compensacion.remuneracion_mensual),
                            )
                          : "—"}
                      </td>
                    ) : null}

                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedRow(row)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#232D5C] transition hover:bg-slate-50"
                      >
                        Ver ficha
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación */}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-[#3F3F3F]">
          <span>
            Página <strong>{result.page}</strong> de{" "}
            <strong>{result.totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isPending || result.page <= 1}
              onClick={() => handlePageChange(result.page - 1)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-[#3F3F3F] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={isPending || result.page >= result.totalPages}
              onClick={() => handlePageChange(result.page + 1)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-[#3F3F3F] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>

      {/* Historial de sincronizaciones (admin / desarrollador) */}
      {isStaff ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#232D5C]">
                Auditoría de sincronizaciones Google Sheets
              </h2>
              <p className="text-xs text-[#3F3F3F]/75">
                Últimos lotes procesados por{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
                  sync_padron_lote
                </code>
                .
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-[#3F3F3F]/70">
                <tr>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Lote</th>
                  <th className="px-3 py-2">Recibidas</th>
                  <th className="px-3 py-2">Insertadas</th>
                  <th className="px-3 py-2">Actualizadas</th>
                  <th className="px-3 py-2">Cesados</th>
                  <th className="px-3 py-2">Errores</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.syncLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-[#3F3F3F]/65"
                    >
                      Aún no se registran ejecuciones del script de Google
                      Sheets.
                    </td>
                  </tr>
                ) : (
                  result.syncLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-3 py-2 whitespace-nowrap text-[#3F3F3F]">
                        {formatDateTimeEs(log.created_at)}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-mono text-[#232D5C]">
                        {log.lote_numero}/{log.total_lotes} ·{" "}
                        {log.batch_id.slice(0, 8)}
                      </td>
                      <td className="px-3 py-2">{log.total_recibidas}</td>
                      <td className="px-3 py-2 font-medium text-emerald-700">
                        +{log.insertados}
                      </td>
                      <td className="px-3 py-2">{log.actualizados}</td>
                      <td className="px-3 py-2 text-[#E81C23]">
                        {log.cesados_desactivados}
                      </td>
                      <td className="px-3 py-2">
                        {log.errores_count > 0 ? (
                          <span className="font-semibold text-[#E81C23]">
                            {log.errores_count}
                          </span>
                        ) : (
                          "0"
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Modal detalle completo del colaborador */}
      {selectedRow ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape") setSelectedRow(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-padron-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#E81C23]">
                  Documento: {selectedRow.dni}
                </p>
                <h2
                  id="modal-padron-title"
                  className="mt-1 text-lg font-bold text-[#232D5C]"
                >
                  {selectedRow.nombres_apellidos}
                </h2>
                <p className="text-xs text-[#3F3F3F]/75">
                  {selectedRow.puesto_actual} · {selectedRow.agencia_sede}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                aria-label="Cerrar ficha"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#3F3F3F]"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-[#3F3F3F]/65">Nombres / Apellidos</dt>
                <dd className="mt-0.5 font-medium text-[#232D5C]">
                  {[
                    selectedRow.primer_nombre,
                    selectedRow.segundo_nombre,
                    selectedRow.apellido_paterno,
                    selectedRow.apellido_materno,
                  ]
                    .filter(Boolean)
                    .join(" ") || selectedRow.nombres_apellidos}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-[#3F3F3F]/65">Estado ERP / Género</dt>
                <dd className="mt-0.5 font-medium text-[#232D5C]">
                  {selectedRow.status_erp} · {selectedRow.genero ?? "N/D"}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-[#3F3F3F]/65">Departamento / Área</dt>
                <dd className="mt-0.5 font-medium text-[#232D5C]">
                  {selectedRow.departamento ?? "—"} / {selectedRow.area}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-[#3F3F3F]/65">Teléfono / Nacimiento</dt>
                <dd className="mt-0.5 font-medium text-[#232D5C]">
                  {selectedRow.telefono ?? "—"} ·{" "}
                  {formatDateEs(selectedRow.fecha_nacimiento)} (
                  {selectedRow.edad ?? "—"} años)
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-[#3F3F3F]/65">
                  Ingreso Real / Fecha de Relevo
                </dt>
                <dd className="mt-0.5 font-medium text-[#232D5C]">
                  {formatDateEs(selectedRow.fecha_ingreso)} · Relevo:{" "}
                  {formatDateEs(selectedRow.fecha_relevo)}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-[#3F3F3F]/65">Tipo de Relevo / Sync</dt>
                <dd className="mt-0.5 font-medium text-[#232D5C]">
                  {selectedRow.tipo_relevo ?? "Vigente"} ·{" "}
                  {formatDateTimeEs(selectedRow.ultima_sync_at)}
                </dd>
              </div>

              {result.canViewSalary ? (
                <div className="rounded-lg border border-[#232D5C]/20 bg-[#232D5C]/5 p-3 sm:col-span-2">
                  <dt className="text-[#232D5C]/80">
                    Remuneración Mensual (visible solo Administrador)
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm font-bold text-[#232D5C]">
                    {selectedRow.compensacion?.remuneracion_mensual !== null &&
                    selectedRow.compensacion?.remuneracion_mensual !== undefined
                      ? PEN_FORMATTER.format(
                          Number(selectedRow.compensacion.remuneracion_mensual),
                        )
                      : "Sin dato registrado"}
                  </dd>
                </div>
              ) : null}
            </dl>

            {canManageMemos ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <p className="text-xs text-[#3F3F3F]/75">
                  Control disciplinario (se conserva entre sincronizaciones):
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === selectedRow.id || isPending}
                    onClick={() =>
                      handleToggleMemo(selectedRow, "tiene_memo_grave")
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      selectedRow.tiene_memo_grave
                        ? "bg-[#E81C23] text-white"
                        : "border border-slate-200 bg-white text-[#3F3F3F] hover:bg-slate-50"
                    }`}
                  >
                    {selectedRow.tiene_memo_grave
                      ? "Quitar Memo Grave"
                      : "Marcar Memo Grave"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === selectedRow.id || isPending}
                    onClick={() =>
                      handleToggleMemo(selectedRow, "tiene_memo_leve_6m")
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      selectedRow.tiene_memo_leve_6m
                        ? "bg-amber-600 text-white"
                        : "border border-slate-200 bg-white text-[#3F3F3F] hover:bg-slate-50"
                    }`}
                  >
                    {selectedRow.tiene_memo_leve_6m
                      ? "Quitar Memo Leve <6m"
                      : "Marcar Memo Leve <6m"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
