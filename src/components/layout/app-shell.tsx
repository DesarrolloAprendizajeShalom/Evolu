"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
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
  type IconProps,
} from "@/components/icons";
import type { RolUsuario } from "@/lib/supabase/database.types";
import type { SidebarContextData } from "@/lib/supabase/queries";

interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<IconProps>;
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
  onClose,
  closeButtonRef,
}: {
  context: SidebarContextData;
  onNavigate?: () => void;
  onClose?: () => void;
  closeButtonRef?: React.RefObject<HTMLButtonElement | null>;
}) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[#232D5C] text-white">
      {/* 1. Identidad y encabezado */}
      <div className="border-b border-white/10 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-black tracking-tight text-[#232D5C] shadow-xs">
              EV
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full bg-[#E81C23] ring-2 ring-[#232D5C]"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[15px] font-bold leading-none tracking-tight text-white">
                  EVOLU
                </span>
                <span className="rounded bg-white/12 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-white/90">
                  SHALOM
                </span>
              </div>
              <p className="mt-0.5 text-[10.5px] font-medium leading-tight tracking-wide text-white/70">
                People Analytics
              </p>
            </div>
          </div>

          {onClose ? (
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar menú de navegación"
              className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white/90 transition-colors duration-150 hover:bg-white/20 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40"
            >
              <XIcon className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {/* 2. Navegación (3 grupos exactos, 13 enlaces admin, iconos filled/outline) */}
      <nav
        aria-label="Navegación principal EVOLU"
        className="flex-1 space-y-2.5 px-3 py-2.5"
      >
        {NAV_GROUPS.map((group) => {
          const visibleItems = context.rol
            ? group.items.filter((item) => item.roles.includes(context.rol!))
            : [];
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title}>
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/50">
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
                        aria-current={active ? "page" : undefined}
                        className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-all duration-150 ease-out focus:outline-none focus:ring-2 focus:ring-white/35 ${
                          active
                            ? "bg-white font-semibold text-[#232D5C] shadow-xs"
                            : "font-medium text-white/80 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Icon
                            filled={active}
                            className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                              active
                                ? "text-[#232D5C]"
                                : "text-white/65 group-hover:text-white"
                            }`}
                          />
                          <span className="leading-tight whitespace-nowrap">
                            {item.label}
                          </span>
                        </span>

                        {item.showPendingBadge ? (
                          <span
                            title="Solicitudes pendientes de validación"
                            className="inline-flex min-w-[1.3rem] shrink-0 items-center justify-center rounded-full bg-[#E81C23] px-1.5 py-0.5 text-[10.5px] font-bold leading-none text-white shadow-2xs"
                          >
                            {context.pendingPostulaciones}
                          </span>
                        ) : item.badgeText ? (
                          <span
                            className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${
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

      {/* 4. Perfil de usuario completo y compacto (sin truncamientos + Sesión activa) */}
      <div className="mt-auto border-t border-white/10 bg-[#1d254c]/60 px-3.5 py-2.5">
        <div
          className="flex items-start gap-2.5"
          title={
            context.agenciaSede
              ? `${context.userEmail} · Agencia: ${context.agenciaSede}`
              : context.userEmail
          }
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-bold text-white ring-1 ring-white/20">
            {getInitials(context.userName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold leading-tight break-words text-white">
              {context.userName}
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-tight break-words text-white/75">
              {context.roleLabel}
            </p>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          {context.isAuthenticated ? (
            <>
              <span className="flex items-center gap-1.5 text-[10.5px] font-medium text-emerald-300">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                />
                Sesión activa
              </span>
              <form action={signOut}>
                <button
                  type="submit"
                  className="shrink-0 rounded-md border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white/90 transition-colors duration-150 hover:border-white/30 hover:bg-white/15 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/35"
                >
                  Cerrar sesión
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/login"
              onClick={onNavigate}
              className="block w-full rounded-md border border-white/15 bg-white/8 px-2.5 py-1 text-center text-[11px] font-semibold text-white/90 transition-colors duration-150 hover:border-white/30 hover:bg-white/15 hover:text-white"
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
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen]);

  const closeMobileMenu = () => {
    setMobileOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#3F3F3F]">
      {/* Sidebar fija en escritorio */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[272px]">
        <SidebarContent context={context} />
      </aside>

      {/* Barra superior móvil */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#232D5C] px-4 py-3 text-white shadow-xs lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-black text-[#232D5C]">
            EV
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full bg-[#E81C23] ring-2 ring-[#232D5C]"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-bold leading-none">EVOLU</p>
              <span className="rounded bg-white/12 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/90">
                SHALOM
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-white/70">People Analytics</p>
          </div>
        </div>
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-expanded={mobileOpen}
          aria-controls="evolu-mobile-drawer"
          aria-label="Abrir menú de navegación"
          className="rounded-lg bg-white/10 p-2 text-white transition-colors duration-150 hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/40"
        >
          <MenuIcon className="h-5 w-5" />
        </button>
      </header>

      {/* Drawer lateral desplegable móvil */}
      <div
        id="evolu-mobile-drawer"
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
        className={`fixed inset-0 z-50 flex lg:hidden ${
          mobileOpen ? "pointer-events-auto visible" : "pointer-events-none invisible"
        }`}
      >
        <div
          onClick={closeMobileMenu}
          className={`fixed inset-0 bg-slate-950/55 backdrop-blur-[1px] transition-opacity duration-200 ${
            mobileOpen ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación EVOLU"
          className={`relative z-10 flex w-[288px] max-w-[85vw] flex-col shadow-2xl transition-transform duration-200 ease-out ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <SidebarContent
            context={context}
            onNavigate={closeMobileMenu}
            onClose={closeMobileMenu}
            closeButtonRef={closeButtonRef}
          />
        </div>
      </div>

      {/* Área principal */}
      <main className="min-h-screen lg:pl-[272px]">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
