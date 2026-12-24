import Link from "next/link";
import { Suspense } from "react";
import { ConfigMetodologicaPanel } from "@/components/nine-box/ConfigMetodologicaPanel";
import { ESTADO_CONFIG_BADGE } from "@/components/nine-box/config/form-helpers";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import {
  getNineBoxConfigWorkspace,
  getNineBoxEstadoResumen,
  getResultadosTalento,
  getResultadosTalentoAuditoria,
  type NineBoxEstadoProgramaResumen,
} from "@/lib/supabase/queries";
import { NineBoxClient } from "./nine-box-client";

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
  const vista: "matriz" | "config" =
    isAdmin && sp.vista === "config" ? "config" : "matriz";

  const estadoResumen = await getNineBoxEstadoResumen(access.rol);

  // Evaluador: solo badge informativo de estado/versión sin acceso a calibración ni configuración
  if (access.rol === "evaluador") {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Gestión de Talento"
          title="Nine Box"
          description="Consulta de estado del programa. La calibración global y configuración metodológica son administradas por D&A."
        />
        <EstadoProgramasBar resumen={estadoResumen} />
        <RoleRestrictedNotice
          title="Vista acotada para Encargado de Agencia"
          description="La configuración metodológica y la calibración global Nine Box son exclusivas del Administrador y Equipo D&A. La matriz 3×3 acotada a tu agencia se habilitará en la siguiente etapa."
        />
      </div>
    );
  }

  const adminConfigData =
    isAdmin && vista === "config" ? await getNineBoxConfigWorkspace() : null;

  const [rows, auditoria] =
    vista === "matriz"
      ? await Promise.all([
          getResultadosTalento(),
          getResultadosTalentoAuditoria(),
        ])
      : [[], []];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Nine Box"
        description="Audita la calidad de datos, visualiza la matriz 3×3 y calibra potencial, desempeño, Readiness y brechas con trazabilidad."
      />

      <EstadoProgramasBar resumen={estadoResumen} />

      {isAdmin ? (
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <Link
            href="/nine-box?vista=matriz"
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              vista === "matriz"
                ? "bg-[#232D5C] text-white"
                : "border border-slate-200 bg-white text-[#3F3F3F] hover:bg-slate-50"
            }`}
          >
            Matriz y Calibración
          </Link>
          <Link
            href="/nine-box?vista=config"
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              vista === "config"
                ? "bg-[#232D5C] text-white"
                : "border border-slate-200 bg-white text-[#3F3F3F] hover:bg-slate-50"
            }`}
          >
            Configuración Metodológica
          </Link>
        </div>
      ) : null}

      {isAdmin && vista === "config" ? (
        adminConfigData ? (
          <ConfigMetodologicaPanel data={adminConfigData} />
        ) : (
          <RoleRestrictedNotice
            title="Configuración metodológica no disponible"
            description="No se pudo verificar el permiso de Administrador para cargar las versiones editables."
          />
        )
      ) : (
        <NineBoxClient
          initialRows={rows}
          auditoria={auditoria}
          rol={access.rol}
        />
      )}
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
