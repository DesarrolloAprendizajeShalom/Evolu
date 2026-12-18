import { PlaceholderModule } from "@/components/ui/primitives";

export default function SucesionPage() {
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
