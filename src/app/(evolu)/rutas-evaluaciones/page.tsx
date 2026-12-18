import { PlaceholderModule } from "@/components/ui/primitives";

export default function RutasEvaluacionesPage() {
  return (
    <PlaceholderModule
      eyebrow="Administración de Desarrollo"
      title="Rutas y Evaluaciones"
      description="Configuración de rutas de carrera (puesto origen → puesto destino) y su matriz de instrumentos EVA."
      tables={["rutas_carrera", "evaluaciones_instrumentos", "oportunidades_internas"]}
      capabilities={[
        "Alta, edición y activación de rutas puesto_origen → puesto_destino",
        "Reglas de elegibilidad automática para postulaciones internas",
        "Asociación de instrumentos EVA-001 a EVA-006 por finalidad actual/destino",
        "Validación de convocatorias abiertas frente a rutas activas",
      ]}
    />
  );
}
