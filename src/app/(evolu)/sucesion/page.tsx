import Link from "next/link";
import { Suspense } from "react";
import {
  BrechaBadge,
  KpiCard,
  PageHeader,
  ReadinessBadge,
  RoleRestrictedNotice,
} from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import type { ResultadoTalentoConColaborador } from "@/lib/supabase/database.types";
import { getResultadosTalento } from "@/lib/supabase/queries";

const READINESS_ORDER: Record<string, number> = {
  ready_now: 0,
  ready_soon: 1,
  ready_later: 2,
  not_ready: 3,
};

async function SucesionContent() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed) {
    return (
      <RoleRestrictedNotice
        title="Módulo Sucesión restringido"
        description="El mapa de sucesión de posiciones críticas es exclusivo de Administrador y Equipo D&A."
      />
    );
  }

  const resultados = await getResultadosTalento();
  const gruposMap = new Map<string, ResultadoTalentoConColaborador[]>();
  for (const r of resultados) {
    const key = r.puesto_objetivo || "Sin puesto objetivo";
    const list = gruposMap.get(key) ?? [];
    list.push(r);
    gruposMap.set(key, list);
  }

  const grupos = Array.from(gruposMap.entries())
    .map(([puesto, items]) => {
      const sorted = [...items].sort((a, b) => {
        const ra = READINESS_ORDER[a.readiness ?? "not_ready"] ?? 9;
        const rb = READINESS_ORDER[b.readiness ?? "not_ready"] ?? 9;
        if (ra !== rb) return ra - rb;
        return Number(b.potencial_pct ?? 0) - Number(a.potencial_pct ?? 0);
      });
      return {
        puesto,
        items: sorted,
        readyNow: sorted.filter((x) => x.readiness === "ready_now").length,
        readySoon: sorted.filter((x) => x.readiness === "ready_soon").length,
      };
    })
    .sort((a, b) => a.puesto.localeCompare(b.puesto, "es"));

  const totalReadyNow = resultados.filter(
    (r) => r.readiness === "ready_now",
  ).length;
  const totalReadySoon = resultados.filter(
    (r) => r.readiness === "ready_soon",
  ).length;
  const puestosSinSucesor = grupos.filter((g) => g.readyNow === 0).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Decisiones"
        title="Sucesión"
        description="Mapa de sucesores clave, cobertura por puesto objetivo y priorización automática por Readiness."
        actions={
          <Link
            href="/nine-box"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#232D5C] hover:bg-slate-50"
          >
            Ir a Nine Box
          </Link>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Puestos objetivo mapeados"
          value={grupos.length}
          tone="blue"
        />
        <KpiCard
          label="Sucesores Ready Now"
          value={totalReadyNow}
          tone="emerald"
        />
        <KpiCard
          label="Sucesores Ready Soon"
          value={totalReadySoon}
          tone="indigo"
        />
        <KpiCard
          label="Puestos sin Ready Now"
          value={puestosSinSucesor}
          tone="amber"
        />
      </section>

      {grupos.length === 0 ? (
        <section className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Aún no existen resultados consolidados en{" "}
          <code className="font-mono">resultados_talento</code>. Completa
          evaluaciones y pulsa <strong>Recalcular consolidación</strong> en Nine
          Box para construir el banco de sucesores.
        </section>
      ) : (
        <div className="space-y-5">
          {grupos.map((grupo) => (
            <section
              key={grupo.puesto}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-bold text-[#232D5C]">
                    {grupo.puesto}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {grupo.items.length} candidato(s) · {grupo.readyNow} Ready
                    Now · {grupo.readySoon} Ready Soon
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    grupo.readyNow > 0
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {grupo.readyNow > 0
                    ? "Con cobertura inmediata"
                    : "Requiere desarrollo"}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5">Candidato</th>
                      <th className="px-4 py-2.5">Potencial</th>
                      <th className="px-4 py-2.5">Desempeño</th>
                      <th className="px-4 py-2.5">Riesgo Barreras</th>
                      <th className="px-4 py-2.5">Nine Box</th>
                      <th className="px-4 py-2.5">Readiness</th>
                      <th className="px-4 py-2.5">Brecha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {grupo.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-5 py-2.5">
                          <p className="font-semibold text-[#3F3F3F]">
                            {item.colaborador?.nombres_apellidos ??
                              "Colaborador"}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.colaborador?.agencia_sede ?? "Sin sede"} ·{" "}
                            {item.colaborador?.puesto_actual ?? "—"}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          {item.potencial_pct ?? "—"}%
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          {item.desempeno_pct ?? "—"}%
                        </td>
                        <td className="px-4 py-2.5 font-mono text-amber-800">
                          {item.riesgo_barreras_pct ?? "—"}%
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[#232D5C]">
                          {item.cuadrante_nine_box ?? "—"}
                        </td>
                        <td className="px-4 py-2.5">
                          <ReadinessBadge value={item.readiness} />
                        </td>
                        <td className="px-4 py-2.5">
                          <BrechaBadge value={item.brecha} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SucesionPage() {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <SucesionContent />
    </Suspense>
  );
}
