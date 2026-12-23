import { Suspense } from "react";
import { PageHeader } from "@/components/ui/primitives";
import { getCurrentSystemProfile } from "@/lib/auth";
import { getUsuariosSistema } from "@/lib/supabase/queries";
import { UsuariosClient } from "./usuarios-client";

async function UsuariosContent() {
  const profile = await getCurrentSystemProfile();
  const sysUser = profile?.systemUser;

  if (!sysUser || !sysUser.activo || sysUser.rol !== "admin") {
    return (
      <section className="rounded-xl border border-[#E81C23]/50 bg-[#E81C23]/20 p-6">
        <h2 className="text-base font-semibold text-[#232D5C]">
          Acceso restringido a Administradores
        </h2>
        <p className="mt-1 text-sm text-[#3F3F3F]/85">
          Solo un usuario activo con rol{" "}
          <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-xs">
            admin
          </code>{" "}
          puede crear o administrar cuentas en EVOLU.
        </p>
      </section>
    );
  }

  const usuarios = await getUsuariosSistema();

  return <UsuariosClient usuarios={usuarios} currentAdminId={sysUser.id} />;
}

export default function UsuariosPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administración de Desarrollo"
        title="Usuarios y Accesos"
        description="Gestiona los 4 perfiles (admin, desarrollador, evaluador por agencia y postulante) usando el DNI como usuario y clave inicial."
      />

      <Suspense
        fallback={
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
        }
      >
        <UsuariosContent />
      </Suspense>
    </div>
  );
}
