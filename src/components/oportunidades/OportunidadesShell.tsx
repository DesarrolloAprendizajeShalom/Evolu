"use client";

import dynamic from "next/dynamic";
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
  OportunidadConRuta,
  RutaCarrera,
} from "@/lib/supabase/database.types";
import type { OportunidadActionResult } from "@/app/(evolu)/oportunidades/actions";
import {
  evaluarRutaOportunidad,
  formatDateDDMMYYYY,
  splitAreaSede,
} from "./helpers";

const ModalOportunidad = dynamic(
  () => import("./ModalOportunidad").then((m) => m.ModalOportunidad),
  { ssr: false },
);

export function OportunidadesShell({
  oportunidades,
  rutas,
  defaultFechaInicio,
  defaultFechaFin,
}: {
  oportunidades: OportunidadConRuta[];
  rutas: RutaCarrera[];
  defaultFechaInicio: string;
  defaultFechaFin: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOportunidad, setEditingOportunidad] =
    useState<OportunidadConRuta | null>(null);
  const [feedback, setFeedback] = useState<OportunidadActionResult | null>(
    null,
  );

  const diagnostico = useMemo(() => {
    const porId = new Map<string, ReturnType<typeof evaluarRutaOportunidad>>();
    let equivalentes = 0;
    let requierenRevision = 0;
    let revisionAbiertas = 0;

    for (const op of oportunidades) {
      const ev = evaluarRutaOportunidad(op);
      porId.set(op.id, ev);
      if (ev.tipo === "equivalente") equivalentes += 1;
      if (ev.tipo === "advertencia") {
        requierenRevision += 1;
        if (op.estado === "abierta") revisionAbiertas += 1;
      }
    }

    return { porId, equivalentes, requierenRevision, revisionAbiertas };
  }, [oportunidades]);

  const openCreateModal = () => {
    setEditingOportunidad(null);
    setModalOpen(true);
  };

  const openEditModal = (op: OportunidadConRuta) => {
    setEditingOportunidad(op);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Encabezado superior */}
      <PageHeader
        eyebrow="ADMINISTRACIÓN DE DESARROLLO"
        title="Oportunidades Internas"
        description="Gestiona las convocatorias visibles para los colaboradores según sus rutas de carrera."
        actions={
          <>
            <button
              type="button"
              disabled={isPending}
              onClick={() => startTransition(() => router.refresh())}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F] shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
            >
              {isPending ? "Actualizando..." : "Actualizar"}
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
            >
              <PlusIcon className="h-4 w-4" />
              Nueva oportunidad
            </button>
          </>
        }
      />

      {/* Notificaciones */}
      {feedback?.message || feedback?.error ? (
        <div
          role={feedback.error ? "alert" : "status"}
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.error
              ? "border-[#E81C23]/50 bg-[#E81C23]/15 text-[#3F3F3F]"
              : "border-emerald-200 bg-emerald-50/80 text-emerald-900"
          }`}
        >
          <span>{feedback.error ?? feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar notificación"
            className="rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Banner 1 (Informativo): denominaciones equivalentes */}
      {diagnostico.equivalentes > 0 ? (
        <section className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-xs text-[#232D5C]">
          <p className="font-semibold">
            {diagnostico.equivalentes} convocatoria(s) usan denominaciones
            equivalentes de puesto
          </p>
          <p className="mt-1 leading-5 text-[#3F3F3F]/85">
            Sus rutas vinculadas son válidas (coinciden al normalizar tildes,
            mayúsculas y signos) y los nombres originales se conservan tal como
            fueron registrados.
          </p>
        </section>
      ) : null}

      {/* Banner 2 (Advertencia): convocatorias que requieren revisión de ruta */}
      {diagnostico.requierenRevision > 0 ? (
        <section className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <AlertTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              {diagnostico.requierenRevision} convocatoria(s) requieren revisión
              de ruta ({diagnostico.revisionAbiertas} en estado ABIERTA)
            </p>
            <p className="mt-1 leading-5 text-amber-900">
              Verifica que cada oportunidad tenga una ruta activa vinculada y
              que el <code className="font-mono">puesto_objetivo</code> coincida
              con el <code className="font-mono">puesto_destino</code> de la
              ruta en{" "}
              <Link
                href="/rutas-evaluaciones"
                className="font-semibold underline"
              >
                Rutas y Evaluaciones
              </Link>
              .
            </p>
          </div>
        </section>
      ) : null}

      {/* Tabla de convocatorias */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Oportunidad</th>
                <th className="px-4 py-3.5">Área / Sede</th>
                <th className="px-4 py-3.5">Vigencia</th>
                <th className="px-4 py-3.5 text-center">Cupos</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-5 py-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {oportunidades.length === 0 ? (
                <EmptyTableRow
                  colSpan={6}
                  title="Aún no hay oportunidades internas registradas"
                  description="Haz clic en '+ Nueva oportunidad' para crear una convocatoria en borrador o publicarla directamente."
                />
              ) : (
                oportunidades.map((op) => {
                  const ev = diagnostico.porId.get(op.id);
                  const { area, sede } = splitAreaSede(op.area_sede);

                  return (
                    <tr
                      key={op.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#232D5C]">{op.titulo}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {op.puesto_objetivo} ·{" "}
                          <span className="font-mono font-semibold text-[#3F3F3F]">
                            {op.codigo_vacante}
                          </span>
                        </p>

                        {ev?.tipo === "advertencia" ? (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                            <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />
                            <span>Ruta: {ev.mensaje}</span>
                          </p>
                        ) : ev?.tipo === "equivalente" ? (
                          <p className="mt-1 text-[11px] text-[#232D5C]/75">
                            {ev.mensaje}
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-semibold text-[#3F3F3F]">
                          {area || op.area_sede}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {sede || op.ubicacion_cobertura || "—"}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[#3F3F3F]">
                        {formatDateDDMMYYYY(op.fecha_inicio)} —{" "}
                        {formatDateDDMMYYYY(op.fecha_fin)}
                      </td>

                      <td className="px-4 py-3.5 text-center font-semibold text-[#3F3F3F]">
                        {op.cupos}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <OportunidadStatusBadge value={op.estado} />
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap text-xs font-semibold">
                        <Link
                          href={`/postulaciones?convocatoria=${encodeURIComponent(
                            op.codigo_vacante,
                          )}`}
                          className="text-[#232D5C] hover:underline"
                        >
                          Ver solicitudes
                        </Link>
                        <span className="mx-2 text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => openEditModal(op)}
                          className="text-[#3F3F3F]/80 hover:text-[#232D5C] hover:underline"
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Creación / Edición */}
      {modalOpen ? (
        <ModalOportunidad
          oportunidad={editingOportunidad}
          rutas={rutas}
          defaultFechaInicio={defaultFechaInicio}
          defaultFechaFin={defaultFechaFin}
          onClose={() => setModalOpen(false)}
          onSaved={(res) => {
            setFeedback(res);
            setModalOpen(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
