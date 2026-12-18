import { PlaceholderModule } from "@/components/ui/primitives";

export default function UsuariosPage() {
  return (
    <PlaceholderModule
      eyebrow="Administración de Desarrollo"
      title="Usuarios y Accesos"
      description="Gestión de roles internos (admin, evaluador, colaborador), estado de cuentas y políticas de acceso."
      tables={["usuarios_sistema", "padron_colaboradores"]}
      capabilities={[
        "Asignación de roles: Administrador (admin), Evaluador y Colaborador",
        "Activación y desactivación de accesos con efecto inmediato en RLS",
        "Vinculación de cuentas con Supabase Auth (auth_user_id)",
        "Auditoría de permisos por módulo y unidad organizativa",
      ]}
    />
  );
}
