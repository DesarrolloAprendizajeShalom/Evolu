import { PlaceholderModule } from "@/components/ui/primitives";

export default function PadronPage() {
  return (
    <PlaceholderModule
      eyebrow="Administración de Desarrollo"
      title="Padrón RR. HH."
      description="Directorio maestro de colaboradores de Shalom Empresarial para validación de movilidad y evaluaciones."
      tables={["padron_colaboradores", "usuarios_sistema"]}
      capabilities={[
        "Búsqueda por DNI, nombres y apellidos, agencia/sede, área o puesto",
        "Importación masiva y sincronización periódica desde RR. HH.",
        "Control de estado laboral (activo, inactivo, cesado)",
        "Vinculación directa con cuentas de acceso en usuarios_sistema",
      ]}
    />
  );
}
