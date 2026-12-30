import Link from "next/link";
import { Suspense } from "react";
import { ArrowRightIcon } from "@/components/icons";
import {
  KpiCard,
  PageHeader,
  RoleRestrictedNotice,
} from "@/components/ui/primitives";
import { getCurrentSystemProfile } from "@/lib/auth";
import { getInicioKpis } from "@/lib/supabase/queries";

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
      "Administra los instrumentos EVA-001 a EVA-007, programación y resultados.",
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
      className="space-y-3.5"
    >
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Evaluados"
          helper="Colaboradores con resultados"
          value={kpis.evaluados}
          tone="blue"
        />
        <KpiCard
          label="Ready Now"
          helper="Pueden asumir el puesto"
          value={kpis.readyNow}
          tone="emerald"
        />
        <KpiCard
          label="Ready Soon"
          helper="Requieren desarrollo focal"
          value={kpis.readySoon}
          tone="amber"
        />
        <KpiCard
          label="Talento clave"
          helper="Alto desempeño / potencial"
          value={kpis.talentoClave}
          tone="indigo"
        />
      </div>

      <div className="grid gap-3.5 md:grid-cols-12">
        <div className="md:col-span-8">
          <KpiCard
            label="Brecha crítica"
            helper="Atención prioritaria y alertas de evaluación"
            value={kpis.brechaCritica}
            tone="rose"
          />
        </div>
        <div className="md:col-span-4">
          <KpiCard
            label="Ready Later"
            helper="Desarrollo 6–12 meses"
            value={kpis.readyLater}
            tone="sky"
          />
        </div>
      </div>
    </section>
  );
}

function InicioKpiSkeleton() {
  return (
    <div className="space-y-3.5">
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-[108px] animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
          />
        ))}
      </div>
      <div className="grid gap-3.5 md:grid-cols-12">
        <div className="h-[108px] animate-pulse rounded-2xl border border-slate-200 bg-white md:col-span-8" />
        <div className="h-[108px] animate-pulse rounded-2xl border border-slate-200 bg-white md:col-span-4" />
      </div>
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
        <section className="relative overflow-hidden rounded-2xl bg-[#0B1D3A] px-6 py-8 text-white shadow-sm sm:px-8">
          <div className="pointer-events-none absolute top-0 right-0 h-full w-1.5 bg-[#E81C23]" />
          <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
            Creciendo Contigo · Shalom - Desarrollo y Aprendizaje
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight">
            Bienvenido, {sysUser.nombre_completo}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/80">
            Tu acceso está configurado en modo colaborador. Aquí puedes revisar
            las oportunidades abiertas y completar tus evaluaciones asignadas.
          </p>
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/oportunidades"
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#0B1D3A]/35 hover:shadow-sm"
          >
            <div>
              <span className="inline-flex rounded-full bg-[#EFF4FB] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B1D3A]">
                Movilidad Interna
              </span>
              <h2 className="mt-2.5 text-base font-bold text-[#0B1D3A]">
                Oportunidades
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Consulta convocatorias abiertas y próximos procesos de ascenso
                dentro de Shalom.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#E81C23]">
              Abrir Oportunidades
              <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>

          <Link
            href="/mis-evaluaciones"
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#0B1D3A]/35 hover:shadow-sm"
          >
            <div>
              <span className="inline-flex rounded-full bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-semibold text-[#C2410C]">
                Evaluaciones
              </span>
              <h2 className="mt-2.5 text-base font-bold text-[#0B1D3A]">
                Mis evaluaciones
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Bandeja personal donde aparecerán tus evaluaciones habilitadas.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#E81C23]">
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
      <PageHeader
        title="Seguimiento de Talento"
        description="Decisiones de talento, preparación y siguiente acción con una sola lectura."
        actions={
          <>
            <a
              href="/api/reportes/gerencial"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1D3A] shadow-xs transition hover:bg-slate-50"
            >
              Reporte gerencial
            </a>
            <Link
              href="/postulaciones"
              className="inline-flex items-center rounded-xl bg-[#E81C23] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#C8161C]"
            >
              Revisar postulaciones
            </Link>
          </>
        }
      />

      {/* KPI Cards pastel semánticas */}
      <Suspense fallback={<InicioKpiSkeleton />}>
        <InicioKpiStrip />
      </Suspense>

      {/* Tabla ejecutiva de módulos operativos (cabecera azul marino #0B1D3A) */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-[#0B1D3A] text-xs font-semibold text-white">
              <tr>
                <th className="px-5 py-3.5">Módulo</th>
                <th className="px-4 py-3.5">Frente</th>
                <th className="px-4 py-3.5">Descripción operativa</th>
                <th className="px-5 py-3.5 text-right">Acceso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {QUICK_MODULES.map((mod) => (
                <tr
                  key={mod.href}
                  className="transition-colors hover:bg-slate-50/75"
                >
                  <td className="px-5 py-3.5 font-bold text-[#0B1D3A]">
                    <Link href={mod.href} className="hover:underline">
                      {mod.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="inline-flex rounded-full bg-[#EFF4FB] px-2.5 py-0.5 text-xs font-semibold text-[#0B1D3A]">
                      {mod.tag}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    {mod.description}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      href={mod.href}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1D3A] transition hover:border-[#0B1D3A]/35 hover:bg-slate-50"
                    >
                      Abrir
                      <ArrowRightIcon className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
