import Link from "next/link";
import { Suspense } from "react";
import { ArrowRightIcon } from "@/components/icons";
import { KpiCard, RoleRestrictedNotice } from "@/components/ui/primitives";
import { getCurrentSystemProfile } from "@/lib/auth";
import { getInicioKpis } from "@/lib/supabase/queries";

const FEATURE_CHIPS = [
  "Nine Box integrado",
  "Readiness",
  "PDI 70/20/10",
  "Seguimiento configurable",
];

const QUICK_MODULES = [
  {
    title: "Talento y Evaluados",
    description:
      "Consulta brechas, potencial, desempeño y preparación por puesto objetivo.",
    href: "/talento",
    tag: "Gestión de Talento",
  },
  {
    title: "Calibración Nine Box",
    description:
      "Verifica calidad de información, procesos en matriz y fichas individuales.",
    href: "/nine-box",
    tag: "Calibración",
  },
  {
    title: "Sistema de Evaluaciones",
    description:
      "Administra los instrumentos EVA-001 a EVA-006, programación y resultados.",
    href: "/evaluaciones",
    tag: "Evaluaciones",
  },
  {
    title: "Planes de Desarrollo (PDI)",
    description:
      "Monitorea avance global 70/20/10, brechas cerradas y planes en riesgo.",
    href: "/desarrollo",
    tag: "Desarrollo",
  },
  {
    title: "Postulaciones D&A",
    description:
      "Valida solicitudes internas, expedientes y control de evaluaciones activas.",
    href: "/postulaciones",
    tag: "Movilidad Interna",
  },
  {
    title: "Oportunidades Internas",
    description:
      "Publica vacantes VAC, controla cupos y valida rutas de carrera habilitadas.",
    href: "/oportunidades",
    tag: "Convocatorias",
  },
];

async function InicioKpiStrip() {
  const kpis = await getInicioKpis();

  return (
    <section
      aria-label="Indicadores clave de talento"
      className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6"
    >
      <KpiCard label="EVALUADOS" value={kpis.evaluados} tone="blue" />
      <KpiCard label="TALENTO CLAVE" value={kpis.talentoClave} tone="indigo" />
      <KpiCard label="READY NOW" value={kpis.readyNow} tone="emerald" />
      <KpiCard label="READY SOON" value={kpis.readySoon} tone="blue" />
      <KpiCard label="READY LATER" value={kpis.readyLater} tone="amber" />
      <KpiCard label="BRECHA CRÍTICA" value={kpis.brechaCritica} tone="rose" />
    </section>
  );
}

function InicioKpiSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
        />
      ))}
    </div>
  );
}

async function InicioContent() {
  const profile = await getCurrentSystemProfile();
  const sysUser = profile?.systemUser;

  if (!sysUser || !sysUser.activo) {
    return (
      <RoleRestrictedNotice
        title="Acceso no habilitado"
        description="Tu cuenta no tiene un perfil activo en EVOLU. Comunícate con Desarrollo y Aprendizaje."
      />
    );
  }

  const isStaff = sysUser.rol === "admin" || sysUser.rol === "desarrollador";

  if (!isStaff) {
    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-2xl border border-[#232D5C] bg-[#232D5C] px-6 py-8 text-white shadow-sm sm:px-8">
          <div className="pointer-events-none absolute top-0 right-0 h-full w-1.5 bg-[#E81C23]/80" />
          <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
            EVOLU · Shalom Empresarial · Mi Portal
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            Bienvenido, {sysUser.nombre_completo}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/80">
            Tu acceso está configurado en modo colaborador. Actualmente tienes
            habilitadas tus pestañas personales mientras se completan los flujos
            interactivos de postulación y evaluación.
          </p>
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/oportunidades"
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#232D5C]/40 hover:shadow-sm"
          >
            <div>
              <span className="inline-flex rounded-md bg-[#232D5C]/8 px-2 py-0.5 text-[11px] font-semibold text-[#232D5C]">
                Movilidad Interna · En desarrollo
              </span>
              <h2 className="mt-2.5 text-base font-semibold text-[#3F3F3F] group-hover:text-[#232D5C]">
                Oportunidades
              </h2>
              <p className="mt-1 text-sm text-[#3F3F3F]/75">
                Consulta convocatorias abiertas y próximos procesos de ascenso
                dentro de Shalom.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#232D5C]">
              Abrir Oportunidades
              <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>

          <Link
            href="/mis-evaluaciones"
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#232D5C]/40 hover:shadow-sm"
          >
            <div>
              <span className="inline-flex rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                Pendiente de desarrollar
              </span>
              <h2 className="mt-2.5 text-base font-semibold text-[#3F3F3F] group-hover:text-[#232D5C]">
                Mis evaluaciones
              </h2>
              <p className="mt-1 text-sm text-[#3F3F3F]/75">
                Bandeja personal donde aparecerán tus evaluaciones habilitadas.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#232D5C]">
              Abrir Mis evaluaciones
              <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner corporativo principal */}
      <section className="relative overflow-hidden rounded-2xl border border-[#232D5C] bg-[#232D5C] px-6 py-8 text-white shadow-sm sm:px-8 sm:py-10">
        <div className="pointer-events-none absolute top-0 right-0 h-full w-1.5 bg-[#E81C23]/80" />
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#E81C23]/20 blur-3xl" />

        <div className="relative max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
            EVOLU · Shalom Empresarial · People Analytics
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Decisiones de talento con una sola lectura
          </h1>
          <p className="mt-2.5 text-sm leading-6 text-white/80 sm:text-base">
            Integra evaluaciones, calibración Nine Box, nivel de preparación
            (Readiness), planes de desarrollo 70/20/10 y movilidad interna en un
            solo entorno operativo conectado a Supabase.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {FEATURE_CHIPS.map((chip) => (
              <span
                key={chip}
                className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white"
              >
                {chip}
              </span>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/talento"
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#232D5C] shadow-xs transition hover:bg-slate-100"
            >
              Explorar Talento
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <Link
              href="/postulaciones"
              className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/15"
            >
              Revisar Postulaciones
            </Link>
            <a
              href="/api/reportes/gerencial"
              className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/15"
            >
              Reporte Gerencial
            </a>
          </div>
        </div>
      </section>

      {/* Fila de 6 KPIs */}
      <Suspense fallback={<InicioKpiSkeleton />}>
        <InicioKpiStrip />
      </Suspense>

      {/* Accesos rápidos a módulos */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#232D5C]">
              Módulos operativos
            </h2>
            <p className="text-xs text-[#3F3F3F]/75">
              Navega directamente a cada frente de Gestión de Talento y
              Administración de Desarrollo.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {QUICK_MODULES.map((mod) => (
            <Link
              key={mod.href}
              href={mod.href}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#232D5C]/40 hover:shadow-sm"
            >
              <div>
                <span className="inline-flex rounded-md bg-[#232D5C]/8 px-2 py-0.5 text-[11px] font-semibold text-[#232D5C]">
                  {mod.tag}
                </span>
                <h3 className="mt-2.5 text-base font-semibold text-[#3F3F3F] group-hover:text-[#232D5C]">
                  {mod.title}
                </h3>
                <p className="mt-1 text-sm text-[#3F3F3F]/75">
                  {mod.description}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#232D5C]">
                Abrir módulo
                <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function InicioPage() {
  return (
    <Suspense fallback={<InicioKpiSkeleton />}>
      <InicioContent />
    </Suspense>
  );
}
