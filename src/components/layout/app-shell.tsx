"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { signOut } from "@/app/auth/actions";
import {
  ActivityIcon,
  BarChartIcon,
  BriefcaseIcon,
  ClipboardCheckIcon,
  DatabaseIcon,
  GitBranchIcon,
  GridNineIcon,
  HomeIcon,
  InboxIcon,
  MenuIcon,
  RouteIcon,
  ShieldIcon,
  TrendingUpIcon,
  UsersIcon,
  XIcon,
} from "@/components/icons";
import type { RolUsuario } from "@/lib/supabase/database.types";
import type { SidebarContextData } from "@/lib/supabase/queries";

interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  roles: RolUsuario[];
  showPendingBadge?: boolean;
  badgeText?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "MI PORTAL",
    items: [
      {
        label: "Oportunidades",
        href: "/oportunidades",
        icon: BriefcaseIcon,
        roles: ["postulante", "evaluador"],
      },
      {
        label: "Mis evaluaciones",
        href: "/mis-evaluaciones",
        icon: ClipboardCheckIcon,
        roles: ["postulante", "evaluador"],
        badgeText: "Pronto",
      },
      {
        label: "Mi Agencia",
        href: "/padron",
        icon: DatabaseIcon,
        roles: ["evaluador"],
      },
    ],
  },
  {
    title: "GESTIÓN DE TALENTO",
    items: [
      {
        label: "Inicio",
        href: "/",
        icon: HomeIcon,
        roles: ["admin", "desarrollador"],
      },
      {
        label: "Talento",
        href: "/talento",
        icon: UsersIcon,
        roles: ["admin", "desarrollador"],
      },
      {
        label: "Nine Box",
        href: "/nine-box",
        icon: GridNineIcon,
        roles: ["admin", "desarrollador"],
      },
      {
        label: "Evaluaciones",
        href: "/evaluaciones",
        icon: ClipboardCheckIcon,
        roles: ["admin", "desarrollador"],
      },
      {
        label: "Desarrollo",
        href: "/desarrollo",
        icon: TrendingUpIcon,
        roles: ["admin", "desarrollador"],
      },
    ],
  },
  {
    title: "DECISIONES",
    items: [
      {
        label: "Sucesión",
        href: "/sucesion",
        icon: GitBranchIcon,
        roles: ["admin", "desarrollador"],
      },
      {
        label: "Seguimiento",
        href: "/seguimiento",
        icon: ActivityIcon,
        roles: ["admin", "desarrollador"],
      },
    ],
  },
  {
    title: "ADMINISTRACIÓN DE DESARROLLO",
    items: [
      {
        label: "Postulaciones",
        href: "/postulaciones",
        icon: InboxIcon,
        roles: ["admin", "desarrollador"],
        showPendingBadge: true,
      },
      {
        label: "Oportunidades Internas",
        href: "/oportunidades",
        icon: BriefcaseIcon,
        roles: ["admin", "desarrollador"],
      },
      {
        label: "Dashboard de Postulaciones",
        href: "/dashboard-postulaciones",
        icon: BarChartIcon,
        roles: ["admin", "desarrollador"],
      },
      {
        label: "Rutas y Evaluaciones",
        href: "/rutas-evaluaciones",
        icon: RouteIcon,
        roles: ["admin", "desarrollador"],
      },
      {
        label: "Padrón RR. HH.",
        href: "/padron",
        icon: DatabaseIcon,
        roles: ["admin", "desarrollador"],
      },
      {
        label: "Usuarios y Accesos",
        href: "/usuarios",
        icon: ShieldIcon,
        roles: ["admin"],
      },
    ],
  },
];

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "EV";
}

function SidebarContent({
  context,
  onNavigate,
}: {
  context: SidebarContextData;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[#232D5C] text-white">
      {/* Cabecera EVOLU */}
      <div className="border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-sm font-black tracking-tight text-[#232D5C] shadow-xs">
            EV
            <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-[#E81C23]/80 ring-2 ring-[#232D5C]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white">
                EVOLU
              </span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white/80">
                Shalom
              </span>
            </div>
            <p className="truncate text-[11px] text-white/65">
              {context.roleLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Grupos de navegación filtrados por rol */}
      <nav
        aria-label="Navegación principal EVOLU"
        className="space-y-4 px-3 py-4"
      >
        {NAV_GROUPS.map((group) => {
          const visibleItems = context.rol
            ? group.items.filter((item) => item.roles.includes(context.rol!))
            : [];
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title}>
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-white/45">
                {group.title}
              </p>
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        className={`flex items-center justify-between gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors ${
                          active
                            ? "bg-white font-semibold text-[#232D5C] shadow-xs"
                            : "font-medium text-white/80 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? "text-[#232D5C]" : "text-white/60"
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>

                        {item.showPendingBadge ? (
                          <span
                            title="Solicitudes pendientes de validación"
                            className={`inline-flex min-w-[1.35rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                              active
                                ? "bg-[#E81C23]/20 text-[#232D5C]"
                                : "bg-[#E81C23]/80 text-white"
                            }`}
                          >
                            {context.pendingPostulaciones}
                          </span>
                        ) : item.badgeText ? (
                          <span
                            className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              active
                                ? "bg-[#232D5C]/10 text-[#232D5C]"
                                : "bg-white/10 text-white/75"
                            }`}
                          >
                            {item.badgeText}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Pie compacto integrado al scroll (sin caja oscura ni ruido visual) */}
      <div className="mt-auto border-t border-white/10 px-4 py-3">
        <div
          className="flex items-center justify-between gap-2"
          title={
            context.agenciaSede
              ? `${context.userEmail} · Agencia: ${context.agenciaSede}`
              : context.userEmail
          }
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-semibold text-white/90">
              {getInitials(context.userName)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white/90">
                {context.userName}
              </p>
              <p className="truncate text-[10px] text-white/55">
                {context.roleLabel}
              </p>
            </div>
          </div>

          {context.isAuthenticated ? (
            <form action={signOut}>
              <button
                type="submit"
                className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-white/65 transition hover:bg-white/10 hover:text-white"
              >
                Salir
              </button>
            </form>
          ) : (
            <Link
              href="/login"
              onClick={onNavigate}
              className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              Ingresar
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  context,
  children,
}: {
  context: SidebarContextData;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#3F3F3F]">
      {/* Sidebar fija en escritorio */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        <SidebarContent context={context} />
      </aside>

      {/* Barra superior móvil */}
      <header className="flex items-center justify-between border-b border-white/10 bg-[#232D5C] px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-xs font-black text-[#232D5C]">
            EV
          </div>
          <div>
            <p className="text-sm font-bold leading-none">EVOLU</p>
            <p className="text-[11px] text-white/70">{context.roleLabel}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Abrir menú de navegación"
          className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
        >
          <MenuIcon className="h-5 w-5" />
        </button>
      </header>

      {/* Drawer móvil */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Cerrar menú"
              className="absolute top-4 right-4 z-20 rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
            >
              <XIcon className="h-4 w-4" />
            </button>
            <SidebarContent
              context={context}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {/* Área principal */}
      <main className="min-h-screen lg:pl-64">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
