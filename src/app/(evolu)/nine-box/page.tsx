import Link from "next/link";
import { Suspense } from "react";
import { ComparativaCiclos } from "@/components/nine-box/ComparativaCiclos";
import { ConfigMetodologicaPanel } from "@/components/nine-box/ConfigMetodologicaPanel";
import { KpisOperativosPanel } from "@/components/nine-box/KpisOperativosPanel";
import { NineBoxWorkspace } from "@/components/nine-box/NineBoxWorkspace";
import { ESTADO_CONFIG_BADGE } from "@/components/nine-box/config/form-helpers";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import {
  getCiclosYKpisWorkspaceData,
  getNineBoxConfigWorkspace,
  getNineBoxEstadoResumen,
  getNineBoxWorkspaceData,
  getResultadosTalento,
  getResultadosTalentoAuditoria,
  type NineBoxEstadoProgramaResumen,
} from "@/lib/supabase/queries";
import { NineBoxClient } from "./nine-box-client";

type VistaNineBox = "matriz" | "ciclos" | "comparativa" | "config";

function EstadoProgramasBar({
  resumen,
}: {
  resumen: NineBoxEstadoProgramaResumen[];
}) {
  if (resumen.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
      <span className="font-semibold text-[#232D5C]">Estado metodológico:</span>
      {resumen.map((item) => {
        const badge = item.estado_definicion
          ? ESTADO_CONFIG_BADGE[item.estado_definicion]
          : null;
        return (
          <span
            key={item.programa_id}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-[#3F3F3F]"
          >
            <span className="font-semibold text-[#232D5C]">{item.codigo}</span>
            {item.version !== null ? <span>v{item.version}</span> : null}
            {badge ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${badge.className}`}
              >
                {badge.label}
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-[#3F3F3F]/75 ring-1 ring-inset ring-slate-200">
                Gestionado por D&A
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function TabsNineBox({
  vista,
  isAdmin,
  isEvaluador,
}: {
  vista: VistaNineBox;
  isAdmin: boolean;
  isEvaluador: boolean;
}) {
  const linkClass = (active: boolean) =>
    `rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
      active
        ? "bg-[#232D5C] text-white"
        : "border border-slate-200 bg-white text-[#3F3F3F] hover:bg-slate-50"
    }`;

  return (
    <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      <Link href="/nine-box?vista=matriz" className={linkClass(vista === "matriz")}>
        Matriz y Calibración
      </Link>
      {!isEvaluador ? (
        <Link href="/nine-box?vista=ciclos" className={linkClass(vista === "ciclos")}>
          Ciclos y KPIs
        </Link>
      ) : null}
      <Link
        href="/nine-box?vista=comparativa"
        className={linkClass(vista === "comparativa")}
      >
        Comparativa Ciclos
      </Link>
      {isAdmin ? (
        <Link href="/nine-box?vista=config" className={linkClass(vista === "config")}>
          Configuración Metodológica
        </Link>
      ) : null}
    </div>
  );
}

async function NineBoxData({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string }>;
}) {
  const access = await checkModuleAccess(["admin", "desarrollador", "evaluador"]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Módulo Nine Box restringido"
        description="La visualización y configuración Nine Box no está disponible para el perfil de Postulante."
      />
    );
  }

  const sp = await searchParams;
  const isAdmin = access.rol === "admin";
  const isEvaluador = access.rol === "evaluador";

  let vista: VistaNineBox = "matriz";
  if (sp.vista === "config" && isAdmin) vista = "config";
  else if (sp.vista === "ciclos" && !isEvaluador) vista = "ciclos";
  else if (sp.vista === "comparativa") vista = "comparativa";

  const estadoResumen = await getNineBoxEstadoResumen(access.rol);

  const header = (
    <>
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Nine Box"
        description={
          isEvaluador
            ? "Matriz 3×3 y comparativa histórica de solo lectura acotada exclusivamente a tu agencia."
            : "Matriz 3×3 por programa y ciclo, KPIs externos, emisión atómica de snapshots, comparativa y configuración metodológica."
        }
      />
      <EstadoProgramasBar resumen={estadoResumen} />
      <TabsNineBox vista={vista} isAdmin={isAdmin} isEvaluador={isEvaluador} />
    </>
  );

  if (vista === "config" && isAdmin) {
    const adminConfigData = await getNineBoxConfigWorkspace();
    return (
      <div className="space-y-6">
        {header}
        {adminConfigData ? (
          <ConfigMetodologicaPanel data={adminConfigData} />
        ) : (
          <RoleRestrictedNotice
            title="Configuración metodológica no disponible"
            description="No se pudo verificar el permiso de Administrador para cargar las versiones editables."
          />
        )}
      </div>
    );
  }

  if (vista === "ciclos" && !isEvaluador) {
    const ciclosData = await getCiclosYKpisWorkspaceData();
    return (
      <div className="space-y-6">
        {header}
        {ciclosData ? (
          <KpisOperativosPanel data={ciclosData} />
        ) : (
          <RoleRestrictedNotice
            title="Ciclos y KPIs restringido"
            description="La gestión de ciclos y KPIs externos es exclusiva de Administrador y Equipo D&A."
          />
        )}
      </div>
    );
  }

  if (vista === "comparativa") {
    const wsData = await getNineBoxWorkspaceData();
    return (
      <div className="space-y-6">
        {header}
        {wsData ? <ComparativaCiclos data={wsData} /> : null}
      </div>
    );
  }

  const workspaceData = await getNineBoxWorkspaceData();
  const [rows, auditoria] = isEvaluador
    ? [[], []]
    : await Promise.all([
        getResultadosTalento(),
        getResultadosTalentoAuditoria(),
      ]);

  return (
    <div className="space-y-6">
      {header}

      {workspaceData ? (
        <NineBoxWorkspace data={workspaceData} estadoResumen={estadoResumen} />
      ) : null}

      {!isEvaluador ? (
        <details className="rounded-xl border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-xs font-semibold text-[#232D5C]">
            Proyección legacy (resultados_talento) — {rows.length} registro(s)
          </summary>
          <div className="mt-4">
            <NineBoxClient
              initialRows={rows}
              auditoria={auditoria}
              rol={access.rol}
            />
          </div>
        </details>
      ) : null}
    </div>
  );
}

export default function NineBoxPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <NineBoxData searchParams={searchParams} />
    </Suspense>
  );
}
