import Link from "next/link";
import type { ReactNode } from "react";
import type {
  EstadoOportunidad,
  EstadoPostulacion,
  NivelBrecha,
  Readiness,
} from "@/lib/supabase/database.types";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? (
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#232D5C]/75">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E81C23]/80" />
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#232D5C]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 text-sm text-[#3F3F3F]/75">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
      ) : null}
    </div>
  );
}

type AccentTone = "blue" | "emerald" | "amber" | "rose" | "slate" | "indigo";

const TONE_STYLES: Record<
  AccentTone,
  { border: string; value: string; dot: string }
> = {
  blue: {
    border: "border-t-[#232D5C]",
    value: "text-[#232D5C]",
    dot: "bg-[#232D5C]",
  },
  indigo: {
    border: "border-t-[#232D5C]/70",
    value: "text-[#232D5C]",
    dot: "bg-[#232D5C]/70",
  },
  emerald: {
    border: "border-t-emerald-700/75",
    value: "text-[#3F3F3F]",
    dot: "bg-emerald-700/75",
  },
  amber: {
    border: "border-t-amber-600/75",
    value: "text-[#3F3F3F]",
    dot: "bg-amber-600/75",
  },
  rose: {
    border: "border-t-[#E81C23]/80",
    value: "text-[#3F3F3F]",
    dot: "bg-[#E81C23]/80",
  },
  slate: {
    border: "border-t-[#3F3F3F]/50",
    value: "text-[#3F3F3F]",
    dot: "bg-[#3F3F3F]/60",
  },
};

export function KpiCard({
  label,
  value,
  helper,
  tone = "blue",
  compact = false,
}: {
  label: string;
  value: string | number;
  helper?: string;
  tone?: AccentTone;
  compact?: boolean;
}) {
  const style = TONE_STYLES[tone];
  return (
    <div
      className={`rounded-xl border border-slate-200 border-t-2 bg-white shadow-2xs ${style.border} ${
        compact ? "p-3.5" : "p-4"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#3F3F3F]/70">
          {label}
        </p>
        <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
      </div>
      <p
        className={`mt-2 font-bold tracking-tight ${style.value} ${
          compact ? "text-xl" : "text-2xl"
        }`}
      >
        {value}
      </p>
      {helper ? (
        <p className="mt-1 text-xs text-[#3F3F3F]/70">{helper}</p>
      ) : null}
    </div>
  );
}

const READINESS_META: Record<Readiness, { label: string; className: string }> = {
  ready_now: {
    label: "Ready Now",
    className: "bg-emerald-50/80 text-emerald-800 ring-emerald-200",
  },
  ready_soon: {
    label: "Ready Soon",
    className: "bg-[#232D5C]/10 text-[#232D5C] ring-[#232D5C]/25",
  },
  ready_later: {
    label: "Ready Later",
    className: "bg-amber-50/80 text-amber-800 ring-amber-200",
  },
  not_ready: {
    label: "Not Ready",
    className: "bg-slate-100 text-[#3F3F3F] ring-slate-200",
  },
};

export function ReadinessBadge({ value }: { value: Readiness | null }) {
  if (!value) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-[#3F3F3F]/70 ring-1 ring-inset ring-slate-200">
        Sin definir
      </span>
    );
  }
  const meta = READINESS_META[value];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

const BRECHA_META: Record<NivelBrecha, { label: string; className: string }> = {
  sin_brecha: {
    label: "Sin brecha",
    className: "bg-emerald-50/80 text-emerald-800 ring-emerald-200",
  },
  moderada: {
    label: "Moderada",
    className: "bg-amber-50/80 text-amber-800 ring-amber-200",
  },
  critica: {
    label: "Crítica",
    className: "bg-[#E81C23]/20 text-[#3F3F3F] ring-[#E81C23]/50",
  },
};

export function BrechaBadge({ value }: { value: NivelBrecha | null }) {
  if (!value) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-[#3F3F3F]/70 ring-1 ring-inset ring-slate-200">
        Pendiente
      </span>
    );
  }
  const meta = BRECHA_META[value];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

const POSTULACION_META: Record<
  EstadoPostulacion,
  { label: string; className: string }
> = {
  pendiente_validacion: {
    label: "PENDIENTE_VALIDACION",
    className: "bg-blue-50 text-[#232D5C] ring-blue-200",
  },
  aprobada: {
    label: "APROBADA",
    className: "bg-emerald-50/80 text-emerald-800 ring-emerald-200",
  },
  rechazada: {
    label: "RECHAZADA",
    className: "bg-[#E81C23]/15 text-[#E81C23] ring-[#E81C23]/30",
  },
};

export function PostulacionStatusBadge({ value }: { value: EstadoPostulacion }) {
  const meta = POSTULACION_META[value];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ring-1 ring-inset ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

const OPORTUNIDAD_META: Record<
  EstadoOportunidad,
  { label: string; className: string }
> = {
  borrador: {
    label: "Borrador",
    className: "bg-slate-100 text-[#3F3F3F] ring-slate-200",
  },
  abierta: {
    label: "Abierta",
    className: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  },
  cerrada: {
    label: "Cerrada",
    className: "bg-[#E81C23]/15 text-[#E81C23] ring-[#E81C23]/30",
  },
};

export function OportunidadStatusBadge({ value }: { value: EstadoOportunidad }) {
  const meta = OPORTUNIDAD_META[value];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export function EmptyTableRow({
  colSpan,
  title,
  description,
}: {
  colSpan: number;
  title: string;
  description: string;
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-6 py-12 text-center">
        <p className="text-sm font-semibold text-[#232D5C]">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-xs text-[#3F3F3F]/75">
          {description}
        </p>
      </td>
    </tr>
  );
}

export function PlaceholderModule({
  eyebrow,
  title,
  description,
  tables,
  capabilities,
}: {
  eyebrow: string;
  title: string;
  description: string;
  tables: string[];
  capabilities: string[];
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        actions={
          <span className="inline-flex items-center rounded-lg border border-[#232D5C]/20 bg-[#232D5C]/5 px-3 py-1.5 text-xs font-medium text-[#232D5C]">
            Módulo base listo para integración
          </span>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-2">
          <h2 className="text-base font-semibold text-[#232D5C]">
            Alcance funcional del módulo
          </h2>
          <p className="mt-1 text-sm text-[#3F3F3F]/75">
            Estructura navegable preparada para conectar flujos CRUD y vistas analíticas sobre Supabase.
          </p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {capabilities.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-sm text-[#3F3F3F]"
              >
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#232D5C]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
          <h2 className="text-base font-semibold text-[#232D5C]">
            Tablas vinculadas
          </h2>
          <p className="mt-1 text-xs text-[#3F3F3F]/75">
            Definidas en <code className="font-mono">supabase/schema.sql</code>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {tables.map((table) => (
              <span
                key={table}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-[#3F3F3F]"
              >
                public.{table}
              </span>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function RoleRestrictedNotice({
  title = "Acceso restringido",
  description = "Este módulo está disponible únicamente para el Administrador o el Equipo de Desarrollo (D&A).",
  fallbackHref = "/oportunidades",
  fallbackLabel = "Ir a Oportunidades",
}: {
  title?: string;
  description?: string;
  fallbackHref?: string;
  fallbackLabel?: string;
}) {
  return (
    <section className="rounded-xl border border-[#E81C23]/40 bg-white p-6 shadow-2xs">
      <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]">
        Permisos limitados
      </p>
      <h2 className="mt-1 text-lg font-bold text-[#232D5C]">{title}</h2>
      <p className="mt-1.5 max-w-2xl text-sm text-[#3F3F3F]/80">
        {description}
      </p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        <Link
          href={fallbackHref}
          className="inline-flex items-center rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1b2349]"
        >
          {fallbackLabel}
        </Link>
        <Link
          href="/mis-evaluaciones"
          className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F] transition hover:bg-slate-50"
        >
          Mis evaluaciones
        </Link>
      </div>
    </section>
  );
}
