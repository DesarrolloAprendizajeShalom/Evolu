import { PlaceholderModule } from "@/components/ui/primitives";

export default function SeguimientoPage() {
  return (
    <PlaceholderModule
      eyebrow="Decisiones"
      title="Seguimiento"
      description="Monitoreo configurable de acuerdos de comité, hitos de PDI y evolución de brechas."
      tables={[
        "planes_desarrollo",
        "resultados_talento",
        "evaluaciones_asignaciones",
      ]}
      capabilities={[
        "Tablero configurable de compromisos post-calibración",
        "Alertas automáticas de retrasos en PDI y evaluaciones vencidas",
        "Trazabilidad de reevaluaciones y cierre de brechas críticas",
        "Bitácora de seguimiento por colaborador y líder evaluador",
      ]}
    />
  );
}
