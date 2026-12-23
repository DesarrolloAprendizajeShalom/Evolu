import { PlaceholderModule } from "@/components/ui/primitives";

export default function RutasEvaluacionesPage() {
  return (
    <PlaceholderModule
      eyebrow="Administración de Desarrollo"
      title="Rutas y Evaluaciones"
      description="Configuración de rutas de carrera (puesto origen → puesto destino), criterios mínimos y parámetros del modelo EVA."
      tables={[
        "rutas_carrera",
        "evaluaciones_instrumentos",
        "configuracion_modelo",
        "oportunidades_internas",
      ]}
      capabilities={[
        "Rutas puesto_origen → puesto_destino con antigüedad mínima y rango de edad",
        "Pesos parametrizables de EVA-001 a EVA-006 en configuracion_modelo",
        "Cortes Bajo/Medio/Alto del Nine Box y umbrales de Readiness/Brecha",
        "Validación de convocatorias abiertas frente a rutas activas",
      ]}
    />
  );
}
