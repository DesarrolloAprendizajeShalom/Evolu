import Link from "next/link";
import { Suspense } from "react";
import { ClipboardCheckIcon } from "@/components/icons";
import {
  KpiCard,
  PageHeader,
  RoleRestrictedNotice,
} from "@/components/ui/primitives";
import { getCurrentSystemProfile } from "@/lib/auth";
import { getBandejaAsignacionesParaRol } from "@/lib/supabase/queries";

function formatDateEs(isoDate?: string | null): string {
  if (!isoDate) return "Sin límite";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

async function MisEvaluacionesContent() {
  const profile = await getCurrentSystemProfile();
  const sysUser = profile?.systemUser;

  if (!sysUser || !sysUser.activo) {
    return (
      <RoleRestrictedNotice
        title="Acceso no habilitado"
        description="Tu usuario no cuenta con un perfil activo en EVOLU."
      />
    );
  }

  const isEvaluador = sysUser.rol === "evaluador";
  const asignaciones = await getBandejaAsignacionesParaRol(sysUser.rol);

  const pendientes = asignaciones.filter((a) => a.estado === "pendiente").length;
  const completadas = asignaciones.filter(
    (a) => a.estado === "completada",
  ).length;
  const vencidas = asignaciones.filter((a) => a.estado === "vencida").length;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Pendientes"
          value={pendientes}
          helper={
            isEvaluador
              ? "Colaboradores de tu agencia por evaluar"
              : "Autoevaluaciones habilitadas"
          }
          tone="amber"
        />
        <KpiCard
          label="Completadas"
          value={completadas}
          helper="Registradas correctamente"
          tone="emerald"
        />
        <KpiCard
          label="Vencidas"
          value={vencidas}
          helper="Contacta a D&A si requieres ampliar plazo"
          tone="rose"
        />
      </section>

      {isEvaluador ? (
        <section className="rounded-xl border border-slate-200 border-l-4 border-l-[#232D5C] bg-white p-4 text-xs text-[#3F3F3F]/85 shadow-2xs">
          <p className="font-semibold text-[#232D5C]">
            Vista exclusiva de tu agencia:{" "}
            {sysUser.agencia_sede ?? "Asignación directa por encargado"}
          </p>
          <p className="mt-0.5">
            Aquí aparecen únicamente las evaluaciones asignadas a tu rol de
            Encargado de Agencia (por ejemplo <strong>EVA-003</strong>{" "}
            Comportamientos y <strong>EVA-005</strong> Conocimiento técnico
            según la matriz del puesto destino).
          </p>
        </section>
      ) : null}

      {asignaciones.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-2xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#232D5C]/10 text-[#232D5C]">
            <ClipboardCheckIcon className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-bold text-[#232D5C]">
            {isEvaluador
              ? "No tienes evaluaciones pendientes en tu agencia"
              : "Aún no tienes evaluaciones asignadas"}
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-[#3F3F3F]/75">
            {isEvaluador
              ? "Cuando Desarrollo y Aprendizaje apruebe una postulación de tu agencia, sus instrumentos (EVA-003 / EVA-005) aparecerán aquí automáticamente."
              : "Cuando tu postulación sea aprobada por Desarrollo y Aprendizaje, tus autoevaluaciones cronometradas (EVA-001 y EVA-002) se habilitarán en esta bandeja."}
          </p>
          <div className="mt-5">
            <Link
              href="/oportunidades"
              className="inline-flex rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#232D5C] hover:bg-slate-50"
            >
              Ver Oportunidades
            </Link>
          </div>
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {asignaciones.map((asig) => {
            const inst = asig.instrumento;
            const estadoBadge =
              asig.estado === "completada"
                ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                : asig.estado === "vencida"
                  ? "bg-rose-50 text-[#E81C23] ring-[#E81C23]/30"
                  : "bg-amber-50 text-amber-800 ring-amber-200";

            return (
              <article
                key={asig.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#232D5C]">
                      {inst?.codigo ?? "EVA"}
                      {inst?.duracion_minutos
                        ? ` · ${inst.duracion_minutos} min`
                        : ""}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ring-1 ring-inset ${estadoBadge}`}
                    >
                      {asig.estado}
                    </span>
                  </div>

                  <h3 className="mt-2 text-base font-bold text-[#232D5C]">
                    {inst?.nombre ?? "Evaluación"}
                  </h3>

                  {isEvaluador ? (
                    <p className="mt-1 text-xs text-[#3F3F3F]">
                      <strong>
                        {asig.colaborador?.nombres_apellidos ?? "Colaborador"}
                      </strong>{" "}
                      ·{" "}
                      {asig.postulacion?.agencia_snapshot ??
                        asig.colaborador?.agencia_sede ??
                        "—"}
                    </p>
                  ) : null}

                  <p className="mt-1 text-xs text-slate-500">
                    {asig.postulacion?.oportunidad?.puesto_objetivo
                      ? `Puesto objetivo: ${asig.postulacion.oportunidad.puesto_objetivo}`
                      : "Proceso interno de desarrollo"}
                    {" · "}Límite: {formatDateEs(asig.fecha_limite)}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">
                    {asig.postulacion?.codigo_expediente ??
                      asig.postulacion?.codigo_solicitud ??
                      "—"}
                  </span>
                  <Link
                    href={`/evaluaciones/${asig.id}`}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                      asig.estado === "pendiente"
                        ? "bg-[#232D5C] text-white hover:bg-[#1b2349]"
                        : "border border-slate-200 bg-white text-[#3F3F3F] hover:bg-slate-50"
                    }`}
                  >
                    {asig.estado === "completada"
                      ? "Ver registro"
                      : asig.estado === "vencida"
                        ? "Revisar estado"
                        : isEvaluador
                          ? "Evaluar colaborador"
                          : "Iniciar evaluación"}
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

export default function MisEvaluacionesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Mi Portal EVOLU"
        title="Mis evaluaciones"
        description="Bandeja personal de evaluaciones asignadas para procesos internos de desarrollo y movilidad."
      />

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
        }
      >
        <MisEvaluacionesContent />
      </Suspense>
    </div>
  );
}
