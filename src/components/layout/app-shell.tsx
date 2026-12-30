"use client";

import Image from "next/image";
import Link, { useLinkStatus } from "next/link";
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

function LinkPendingHint({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  if (!pending || active) return null;
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1.5 left-0 w-[3px] animate-pulse rounded-full bg-[#E81C23]"
      />
      <span
        aria-hidden="true"
        className="ml-1 inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-white/80"
      />
    </>
  );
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
    <div className="flex h-full flex-col overflow-y-auto bg-[#0B1D3A] text-white">
      {/* 1. Identidad Creciendo Contigo */}
      <div className="border-b border-white/10 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Image
              src="/images/creciendo-contigo-logo.png"
              alt="Creciendo Contigo"
              width={450}
              height={316}
              priority
              className="h-9 w-auto shrink-0 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]"
            />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-bold leading-tight tracking-tight text-white">
                Creciendo Contigo
              </p>
              <p className="mt-0.5 text-[10px] font-medium leading-tight tracking-wide text-white/70">
                Shalom - Desarrollo y Aprendizaje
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
        aria-label="Navegación principal Creciendo Contigo"
        className="flex-1 space-y-2 py-2.5 pl-3"
      >
        {NAV_GROUPS.map((group) => {
          const visibleItems = context.rol
            ? group.items.filter((item) => item.roles.includes(context.rol!))
            : [];
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title}>
              <p className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/45">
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
                        className={`group relative flex items-center justify-between gap-2 rounded-l-2xl py-1.5 pr-3 pl-2.5 text-[12.5px] transition-all duration-150 ease-out focus:outline-none focus:ring-2 focus:ring-inset focus:ring-white/35 ${
                          active
                            ? "bg-[#F4F6FA] font-bold text-[#0B1D3A]"
                            : "mr-2 rounded-r-xl font-medium text-white/80 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Icon
                            filled={active}
                            className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                              active
                                ? "text-[#0B1D3A]"
                                : "text-white/65 group-hover:text-white"
                            }`}
                          />
                          <span className="leading-tight whitespace-nowrap">
                            {item.label}
                          </span>
                          <LinkPendingHint active={active} />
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
                                ? "bg-[#0B1D3A]/10 text-[#0B1D3A]"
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
      <div className="mt-auto border-t border-white/10 bg-[#07142A]/55 px-3.5 py-2.5">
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
    <div className="min-h-screen bg-[#F4F6FA] text-[#3F3F3F]">
      {/* Sidebar fija en escritorio */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[260px]">
        <SidebarContent context={context} />
      </aside>

      {/* Barra superior móvil */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#0B1D3A] px-4 py-2.5 text-white shadow-xs lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <Image
            src="/images/creciendo-contigo-logo.png"
            alt="Creciendo Contigo"
            width={450}
            height={316}
            priority
            className="h-8 w-auto shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-none">
              Creciendo Contigo
            </p>
            <p className="mt-0.5 truncate text-[10.5px] text-white/70">
              Shalom - Desarrollo y Aprendizaje
            </p>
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
          aria-label="Menú de navegación Creciendo Contigo"
          className={`relative z-10 flex w-[284px] max-w-[85vw] flex-col shadow-2xl transition-transform duration-200 ease-out ${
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
      <main className="min-h-screen lg:pl-[260px]">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </div>
      </main>
    </div>
  );
}
