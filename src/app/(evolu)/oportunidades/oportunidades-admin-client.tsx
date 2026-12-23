"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon, PlusIcon, XIcon } from "@/components/icons";
import {
  EmptyTableRow,
  OportunidadStatusBadge,
  PageHeader,
} from "@/components/ui/primitives";
import type {
  CatalogoPosicionPadron,
  OportunidadConRuta,
  RutaCarrera,
} from "@/lib/supabase/database.types";
import {
  createOportunidadAction,
  toggleOportunidadEstadoAction,
  type OportunidadActionResult,
} from "./actions";

export function OportunidadesAdminClient({
  oportunidades,
  rutas,
  catalogo,
  defaultFechaInicio,
  defaultFechaFin,
}: {
  oportunidades: OportunidadConRuta[];
  rutas: RutaCarrera[];
  catalogo: CatalogoPosicionPadron[];
  defaultFechaInicio: string;
  defaultFechaFin: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<OportunidadActionResult | null>(
    null,
  );

  const destinosConfigurados = useMemo(() => {
    const map = new Map<string, { label: string; origenes: string[] }>();
    for (const r of rutas) {
      if (!r.activa) continue;
      const key = r.puesto_destino.trim().toUpperCase();
      if (!map.has(key)) {
        map.set(key, { label: r.puesto_destino.trim(), origenes: [] });
      }
      map.get(key)!.origenes.push(r.puesto_origen.trim());
    }
    return map;
  }, [rutas]);

  const targetChoices = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const d of destinosConfigurados.values()) {
      const k = d.label.toUpperCase();
      if (!seen.has(k)) {
        seen.add(k);
        list.push(d.label);
      }
    }
    for (const c of catalogo) {
      const k = c.puesto_actual.trim().toUpperCase();
      if (!seen.has(k)) {
        seen.add(k);
        list.push(c.puesto_actual.trim());
      }
    }
    return list;
  }, [destinosConfigurados, catalogo]);

  const [codigo, setCodigo] = useState(
    () =>
      `VAC-${defaultFechaInicio.slice(0, 4)}-${String(oportunidades.length + 1).padStart(3, "0")}`,
  );
  const [titulo, setTitulo] = useState("");
  const [puestoObjetivo, setPuestoObjetivo] = useState(
    () => targetChoices[0] ?? "ENCARGADO DE AGENCIA",
  );
  const [areaSede, setAreaSede] = useState("Nacional / Agencias");
  const [fechaInicio, setFechaInicio] = useState(defaultFechaInicio);
  const [fechaFin, setFechaFin] = useState(defaultFechaFin);
  const [cupos, setCupos] = useState("5");

  const abiertasSinCobertura = useMemo(() => {
    return oportunidades.filter((op) => {
      if (op.estado !== "abierta") return false;
      const key = op.puesto_objetivo.trim().toUpperCase();
      const tieneRutaPorDestino = destinosConfigurados.has(key);
      const tieneRutaDirecta = Boolean(op.ruta && op.ruta.activa);
      return !tieneRutaPorDestino && !tieneRutaDirecta;
    });
  }, [oportunidades, destinosConfigurados]);

  const origenesParaSeleccionado =
    destinosConfigurados.get(puestoObjetivo.trim().toUpperCase())?.origenes ??
    [];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createOportunidadAction({
        codigoVacante: codigo,
        titulo,
        puestoObjetivo,
        areaSede,
        fechaInicio,
        fechaFin,
        cupos: Number.parseInt(cupos || "1", 10),
      });
      setFeedback(res);
      if (res.ok) {
        setModalOpen(false);
        setTitulo("");
        router.refresh();
      }
    });
  };

  const handleToggleEstado = (op: OportunidadConRuta) => {
    startTransition(async () => {
      const next = op.estado === "abierta" ? "cerrada" : "abierta";
      const res = await toggleOportunidadEstadoAction(op.id, next);
      setFeedback(res);
      router.refresh();
    });
  };

  const hasRouteWarnings = abiertasSinCobertura.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administración de Desarrollo"
        title="Oportunidades Internas"
        description="Publica convocatorias internas (VAC) y conéctalas automáticamente con los puestos origen habilitados en Rutas y Evaluaciones."
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
          >
            <PlusIcon className="h-4 w-4" />
            Nueva oportunidad
          </button>
        }
      />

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

      {/* Alertas de validación de rutas */}
      <section
        className={`rounded-xl border p-4 ${
          hasRouteWarnings
            ? "border-[#E81C23]/50 bg-[#E81C23]/20"
            : "border-slate-200 bg-white"
        }`}
      >
        <div className="flex items-start gap-3">
          <AlertTriangleIcon
            className={`mt-0.5 h-5 w-5 shrink-0 ${
              hasRouteWarnings ? "text-[#E81C23]/80" : "text-[#232D5C]"
            }`}
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-[#232D5C]">
              Cobertura de puestos habilitados (Rutas de Carrera)
            </h2>
            <p className="mt-1 text-xs leading-5 text-[#3F3F3F]/85">
              {hasRouteWarnings ? (
                <>
                  Hay{" "}
                  <strong>
                    {abiertasSinCobertura.length} convocatoria(s) abierta(s)
                  </strong>{" "}
                  sin puestos origen habilitados. Configura quién puede postular
                  en{" "}
                  <Link
                    href="/rutas-evaluaciones"
                    className="font-semibold underline"
                  >
                    Rutas y Evaluaciones
                  </Link>{" "}
                  para que los colaboradores elegibles la vean en su portal.
                </>
              ) : (
                <>
                  Regla activa: cada convocatoria abierta muestra
                  automáticamente la vacante solo a los colaboradores cuyo{" "}
                  <strong>puesto actual</strong> esté autorizado hacia ese
                  puesto objetivo en{" "}
                  <Link
                    href="/rutas-evaluaciones"
                    className="font-semibold text-[#232D5C] underline"
                  >
                    Rutas y Evaluaciones
                  </Link>
                  .
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Tabla de oportunidades */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Oportunidad / Puesto / Código</th>
                <th className="px-4 py-3.5">Puestos habilitados</th>
                <th className="px-4 py-3.5">Área / Sede</th>
                <th className="px-4 py-3.5">Vigencia</th>
                <th className="px-4 py-3.5 text-center">Cupos</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-4 py-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {oportunidades.length === 0 ? (
                <EmptyTableRow
                  colSpan={7}
                  title="Aún no hay oportunidades internas publicadas"
                  description="Haz clic en '+ Nueva oportunidad' para abrir una convocatoria y probar la vista filtrada de los postulantes."
                />
              ) : (
                oportunidades.map((op) => {
                  const origenes =
                    destinosConfigurados.get(
                      op.puesto_objetivo.trim().toUpperCase(),
                    )?.origenes ?? [];

                  return (
                    <tr
                      key={op.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#3F3F3F]">
                          {op.titulo}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{op.puesto_objetivo}</span>
                          <span>·</span>
                          <span className="font-mono font-semibold text-[#232D5C]">
                            {op.codigo_vacante}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {origenes.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {origenes.slice(0, 3).map((ori) => (
                              <span
                                key={ori}
                                className="rounded bg-[#232D5C]/8 px-2 py-0.5 text-[11px] font-medium text-[#232D5C]"
                              >
                                {ori}
                              </span>
                            ))}
                            {origenes.length > 3 ? (
                              <span className="text-[11px] text-slate-500">
                                +{origenes.length - 3} más
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-[#E81C23]">
                            Sin puestos origen
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[#3F3F3F]/80">
                        {op.area_sede}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {op.fecha_inicio} → {op.fecha_fin}
                      </td>
                      <td className="px-4 py-3.5 text-center font-semibold text-[#3F3F3F]">
                        {op.cupos}
                      </td>
                      <td className="px-4 py-3.5">
                        <OportunidadStatusBadge value={op.estado} />
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 text-xs font-semibold">
                          <Link
                            href="/postulaciones"
                            className="text-[#232D5C] hover:underline"
                          >
                            Solicitudes ({op.total_postulaciones ?? 0})
                          </Link>
                          <span className="text-slate-300">·</span>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleToggleEstado(op)}
                            className="text-[#3F3F3F]/80 hover:text-[#232D5C]"
                          >
                            {op.estado === "abierta" ? "Cerrar" : "Reabrir"}
                          </button>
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

      {/* Modal + Nueva oportunidad */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]">
                  Convocatoria interna
                </p>
                <h2 className="mt-1 text-lg font-bold text-[#232D5C]">
                  Nueva oportunidad
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#3F3F3F]">
                    Código vacante
                  </label>
                  <input
                    type="text"
                    required
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3F3F3F]">
                    Título de la convocatoria
                  </label>
                  <input
                    type="text"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ej. Ascenso Encargado de Agencia Lima"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F3F3F]">
                  Puesto objetivo
                </label>
                <input
                  type="text"
                  list="puestos-objetivo-list"
                  required
                  value={puestoObjetivo}
                  onChange={(e) => setPuestoObjetivo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <datalist id="puestos-objetivo-list">
                  {targetChoices.map((choice) => (
                    <option key={choice} value={choice} />
                  ))}
                </datalist>
                <p className="mt-1 text-xs text-slate-500">
                  {origenesParaSeleccionado.length > 0
                    ? `Puestos origen habilitados hacia este destino: ${origenesParaSeleccionado.join(", ")}`
                    : "Aviso: este puesto objetivo aún no tiene rutas activas en Rutas y Evaluaciones."}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3F3F3F]">
                    Área / Sede
                  </label>
                  <input
                    type="text"
                    required
                    value={areaSede}
                    onChange={(e) => setAreaSede(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3F3F]">
                    Cupos
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={cupos}
                    onChange={(e) => setCupos(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3F3F3F]">
                    Fecha inicio
                  </label>
                  <input
                    type="date"
                    required
                    value={fechaInicio}
                    onChange={(e) => setFechaInicio(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3F3F]">
                    Fecha fin
                  </label>
                  <input
                    type="date"
                    required
                    value={fechaFin}
                    onChange={(e) => setFechaFin(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#3F3F3F]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white"
                >
                  {isPending ? "Publicando..." : "Publicar convocatoria"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
