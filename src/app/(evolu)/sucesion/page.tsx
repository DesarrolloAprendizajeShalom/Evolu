import { Suspense } from "react";
import {
  PlaceholderModule,
  RoleRestrictedNotice,
} from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";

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

  return (
    <PlaceholderModule
      eyebrow="Decisiones"
      title="Sucesión"
      description="Mapa de sucesores clave, cobertura de posiciones críticas y priorización por Readiness."
      tables={["resultados_talento", "padron_colaboradores", "rutas_carrera"]}
      capabilities={[
        "Mapa de cobertura por puesto crítico y agencia/sede",
        "Ranking automático de sucesores Ready Now, Ready Soon y Ready Later",
        "Identificación de posiciones sin sucesor o con riesgo de vacancia",
        "Comparativa de potencial, desempeño y brechas por candidato",
      ]}
    />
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
