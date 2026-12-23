import Link from "next/link";
import { Suspense } from "react";
import { ClipboardCheckIcon } from "@/components/icons";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { getCurrentSystemProfile } from "@/lib/auth";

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

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 border-l-4 border-l-[#232D5C] bg-white p-6 shadow-2xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#232D5C]/10 text-[#232D5C]">
              <ClipboardCheckIcon className="h-5 w-5" />
            </div>
            <div>
              <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 ring-inset">
                Pendiente de desarrollar
              </span>
              <h2 className="mt-2 text-lg font-bold text-[#232D5C]">
                {isEvaluador
                  ? "Evaluación de equipo en agencia (EVA-003)"
                  : "Autoevaluaciones de talento (EVA-001 y EVA-002)"}
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-[#3F3F3F]/80">
                {isEvaluador
                  ? "Este espacio se encuentra en construcción. Próximamente podrás calificar desde aquí los comportamientos (EVA-003) de los postulantes asignados a tu agencia."
                  : "Este módulo está en desarrollo. Cuando Desarrollo y Aprendizaje habilite una convocatoria y apruebe tu postulación, aquí aparecerán tus evaluaciones asignadas."}
              </p>
            </div>
          </div>

          <Link
            href="/oportunidades"
            className="shrink-0 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#232D5C] transition hover:bg-slate-50"
          >
            Ver Oportunidades
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#232D5C]/75">
            Instrumento próximo
          </p>
          <h3 className="mt-1 text-base font-semibold text-[#232D5C]">
            {isEvaluador
              ? "EVA-003 · Comportamientos en Sede"
              : "EVA-001 · Evaluación de Potencial"}
          </h3>
          <p className="mt-1.5 text-sm text-[#3F3F3F]/75">
            {isEvaluador
              ? "Disponible para Encargados de Agencia sobre los postulantes de su propia sede."
              : "Evaluación cronometrada (20 minutos) habilitada cuando tu postulación sea aprobada."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#232D5C]/75">
            Estado actual
          </p>
          <h3 className="mt-1 text-base font-semibold text-[#232D5C]">
            {isEvaluador
              ? "Sin evaluaciones pendientes"
              : "EVA-002 · Identificación de Barreras"}
          </h3>
          <p className="mt-1.5 text-sm text-[#3F3F3F]/75">
            {isEvaluador
              ? "Desarrollo y Aprendizaje notificará cuando se abra la ventana de evaluación."
              : "Autoevaluación cronometrada (20 minutos) disponible en la siguiente etapa de desarrollo."}
          </p>
        </div>
      </section>
    </div>
  );
}

export default function MisEvaluacionesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Mi Portal EVOLU"
        title="Mis evaluaciones"
        description="Bandeja personal de evaluaciones asignadas para procesos internos de desarrollo."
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
