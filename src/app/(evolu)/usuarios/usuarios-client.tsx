"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { PlusIcon, SearchIcon, XIcon } from "@/components/icons";
import { EmptyTableRow, KpiCard } from "@/components/ui/primitives";
import { dniToInternalEmail, isValidDni, normalizeDni } from "@/lib/auth-identifiers";
import type {
  RolUsuario,
  UsuarioSistemaDetalle,
} from "@/lib/supabase/database.types";
import {
  createUserByDniAction,
  createUsersBatchAction,
  resetPasswordToDniAction,
  toggleUserActiveAction,
  updateUserRoleAction,
  type UsuarioActionResult,
} from "./actions";

const ROLE_LABELS: Record<RolUsuario, string> = {
  admin: "Administrador",
  evaluador: "Evaluador",
  colaborador: "Colaborador (Counter)",
};

const ROLE_BADGES: Record<RolUsuario, string> = {
  admin: "bg-[#232D5C]/12 text-[#232D5C] ring-[#232D5C]/25",
  evaluador: "bg-amber-50/80 text-amber-800 ring-amber-200",
  colaborador: "bg-slate-100 text-[#3F3F3F] ring-slate-200",
};

const INITIAL_RESULT: UsuarioActionResult = { ok: false };

export function UsuariosClient({
  usuarios,
  currentAdminId,
}: {
  usuarios: UsuarioSistemaDetalle[];
  currentAdminId: string;
}) {
  const [search, setSearch] = useState("");
  const [rolFiltro, setRolFiltro] = useState<"" | RolUsuario>("");
  const [estadoFiltro, setEstadoFiltro] = useState<"" | "activo" | "inactivo">(
    "",
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"single" | "batch">("single");
  const [dniInput, setDniInput] = useState("");
  const [nombreInput, setNombreInput] = useState("");
  const [rolInput, setRolInput] = useState<RolUsuario>("colaborador");
  const [showCustomEmail, setShowCustomEmail] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [batchLines, setBatchLines] = useState("");
  const [batchDefaultRol, setBatchDefaultRol] =
    useState<RolUsuario>("colaborador");

  const [feedback, setFeedback] = useState<UsuarioActionResult | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [isPendingRow, startRowTransition] = useTransition();

  const [singleState, singleFormAction, isCreatingSingle] = useActionState(
    async (prev: UsuarioActionResult, formData: FormData) => {
      const res = await createUserByDniAction(prev, formData);
      if (res.ok) {
        setFeedback(res);
        setDniInput("");
        setNombreInput("");
        setEmailInput("");
        setShowCustomEmail(false);
        setModalOpen(false);
      }
      return res;
    },
    INITIAL_RESULT,
  );

  const [batchState, batchFormAction, isCreatingBatch] = useActionState(
    async (prev: UsuarioActionResult, formData: FormData) => {
      const res = await createUsersBatchAction(prev, formData);
      if (res.ok) {
        setFeedback(res);
        setBatchLines("");
        setModalOpen(false);
      }
      return res;
    },
    INITIAL_RESULT,
  );

  const metrics = useMemo(() => {
    const total = usuarios.length;
    const activos = usuarios.filter((u) => u.activo).length;
    const staff = usuarios.filter(
      (u) => u.rol === "admin" || u.rol === "evaluador",
    ).length;
    const colaboradores = usuarios.filter(
      (u) => u.rol === "colaborador",
    ).length;
    return { total, activos, staff, colaboradores };
  }, [usuarios]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return usuarios.filter((u) => {
      const dni = u.dni?.toLowerCase() ?? "";
      const nombre = u.nombre_completo.toLowerCase();
      const email = u.email.toLowerCase();
      if (q && !dni.includes(q) && !nombre.includes(q) && !email.includes(q)) {
        return false;
      }
      if (rolFiltro && u.rol !== rolFiltro) return false;
      if (estadoFiltro === "activo" && !u.activo) return false;
      if (estadoFiltro === "inactivo" && u.activo) return false;
      return true;
    });
  }, [usuarios, search, rolFiltro, estadoFiltro]);

  const cleanDni = normalizeDni(dniInput);
  const dniReady = isValidDni(cleanDni);

  const openModal = (tab: "single" | "batch") => {
    setModalTab(tab);
    setModalOpen(true);
  };

  const handleRoleChange = (userId: string, newRole: RolUsuario) => {
    setBusyRowId(userId);
    startRowTransition(async () => {
      const res = await updateUserRoleAction(userId, newRole);
      setFeedback(res);
      setBusyRowId(null);
    });
  };

  const handleToggleActive = (user: UsuarioSistemaDetalle) => {
    setBusyRowId(user.id);
    startRowTransition(async () => {
      const res = await toggleUserActiveAction(user.id, !user.activo);
      setFeedback(res);
      setBusyRowId(null);
    });
  };

  const handleResetPassword = (user: UsuarioSistemaDetalle) => {
    const dniLabel = user.dni ?? user.email.split("@")[0];
    if (
      !window.confirm(
        `¿Restablecer la contraseña de ${user.nombre_completo} a su DNI (${dniLabel})?`,
      )
    ) {
      return;
    }
    setBusyRowId(user.id);
    startRowTransition(async () => {
      const res = await resetPasswordToDniAction(user.id);
      setFeedback(res);
      setBusyRowId(null);
    });
  };

  return (
    <div className="space-y-6">
      {/* Barra de acciones superiores */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 border-l-4 border-l-[#232D5C] bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs leading-5 text-[#3F3F3F]/85">
          <p className="font-semibold text-[#232D5C]">
            Acceso simplificado por DNI
          </p>
          <p>
            Cada cuenta se crea con su <strong>número de DNI</strong> como
            usuario de ingreso y contraseña inicial (correo interno{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
              &lt;DNI&gt;@shalomcontrol.com
            </code>
            ).
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openModal("batch")}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-[#3F3F3F] shadow-2xs transition hover:bg-slate-50"
          >
            Carga rápida (lista)
          </button>
          <button
            type="button"
            onClick={() => openModal("single")}
            className="inline-flex items-center gap-2 rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
          >
            <PlusIcon className="h-4 w-4" />
            Nuevo usuario
          </button>
        </div>
      </div>

      {/* Feedback global de acciones */}
      {feedback?.message || feedback?.error ? (
        <div
          role={feedback.error ? "alert" : "status"}
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.error
              ? "border-[#E81C23]/50 bg-[#E81C23]/20 font-medium text-[#3F3F3F]"
              : "border-emerald-200 bg-emerald-50/80 font-medium text-emerald-900"
          }`}
        >
          <span>{feedback.error ?? feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar notificación"
            className="rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* 4 KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total usuarios" value={metrics.total} tone="blue" />
        <KpiCard
          label="Cuentas activas"
          value={metrics.activos}
          tone="emerald"
        />
        <KpiCard
          label="Admins / Evaluadores"
          value={metrics.staff}
          tone="indigo"
        />
        <KpiCard
          label="Colaboradores (Counters)"
          value={metrics.colaboradores}
          tone="slate"
        />
      </section>

      {/* Filtros y Tabla */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 md:max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por DNI, nombre o correo..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={rolFiltro}
              onChange={(e) => setRolFiltro(e.target.value as "" | RolUsuario)}
              aria-label="Filtrar por rol"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
            >
              <option value="">Rol (Todos)</option>
              <option value="admin">Administrador</option>
              <option value="evaluador">Evaluador</option>
              <option value="colaborador">Colaborador (Counter)</option>
            </select>

            <select
              value={estadoFiltro}
              onChange={(e) =>
                setEstadoFiltro(
                  e.target.value as "" | "activo" | "inactivo",
                )
              }
              aria-label="Filtrar por estado"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
            >
              <option value="">Estado (Todos)</option>
              <option value="activo">Activos</option>
              <option value="inactivo">Inactivos</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Usuario / DNI</th>
                <th className="px-4 py-3.5">Rol de acceso</th>
                <th className="px-4 py-3.5">Padrón RR. HH.</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-5 py-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={5}
                  title="Sin usuarios que coincidan"
                  description="Crea un nuevo usuario con su número de DNI o ajusta los filtros de búsqueda."
                />
              ) : (
                filtered.map((user) => {
                  const isSelf = user.id === currentAdminId;
                  const rowBusy = isPendingRow && busyRowId === user.id;
                  const padronItem = user.padron?.[0] ?? null;
                  const displayDni =
                    user.dni ??
                    (/^\d{8}$/.test(user.email.split("@")[0] ?? "")
                      ? user.email.split("@")[0]
                      : null);

                  return (
                    <tr
                      key={user.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-[#3F3F3F]">
                            {user.nombre_completo}
                          </p>
                          {isSelf ? (
                            <span className="rounded bg-[#232D5C]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#232D5C]">
                              Tú
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          {displayDni ? (
                            <span className="font-mono font-semibold text-[#232D5C]">
                              DNI: {displayDni}
                            </span>
                          ) : null}
                          {displayDni ? <span>·</span> : null}
                          <span>{user.email}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        {isSelf ? (
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${ROLE_BADGES[user.rol]}`}
                          >
                            {ROLE_LABELS[user.rol]}
                          </span>
                        ) : (
                          <select
                            value={user.rol}
                            disabled={rowBusy}
                            aria-label={`Cambiar rol de ${user.nombre_completo}`}
                            onChange={(e) =>
                              handleRoleChange(
                                user.id,
                                e.target.value as RolUsuario,
                              )
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#3F3F3F] outline-none focus:border-[#232D5C] disabled:opacity-50"
                          >
                            <option value="colaborador">
                              Colaborador (Counter)
                            </option>
                            <option value="evaluador">Evaluador</option>
                            <option value="admin">Administrador</option>
                          </select>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {padronItem ? (
                          <div>
                            <p className="text-xs font-medium text-[#3F3F3F]">
                              {padronItem.puesto_actual}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {padronItem.agencia_sede}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Sin ficha en padrón
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                            user.activo
                              ? "bg-emerald-50/80 text-emerald-800 ring-emerald-200"
                              : "bg-[#E81C23]/20 text-[#3F3F3F] ring-[#E81C23]/50"
                          }`}
                        >
                          {user.activo ? "Activo" : "Inactivo"}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={rowBusy || !displayDni}
                            onClick={() => handleResetPassword(user)}
                            title="Restablece la contraseña al número de DNI"
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#232D5C] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            Clave = DNI
                          </button>

                          {!isSelf ? (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => handleToggleActive(user)}
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                                user.activo
                                  ? "border-[#E81C23]/50 bg-white text-[#3F3F3F] hover:bg-[#E81C23]/20"
                                  : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                              }`}
                            >
                              {user.activo ? "Desactivar" : "Activar"}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal de creación de usuario(s) */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape") setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-usuarios-title"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/80">
                  Alta de accesos EVOLU
                </p>
                <h2
                  id="modal-usuarios-title"
                  className="mt-1 text-lg font-bold text-[#232D5C]"
                >
                  Crear usuarios por DNI
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#3F3F3F]"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            {/* Pestañas Individual / Carga rápida */}
            <div className="mt-4 grid grid-cols-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setModalTab("single")}
                className={`rounded-md py-2 text-xs font-semibold transition ${
                  modalTab === "single"
                    ? "bg-white text-[#232D5C] shadow-2xs"
                    : "text-[#3F3F3F]/75 hover:text-[#3F3F3F]"
                }`}
              >
                Usuario individual
              </button>
              <button
                type="button"
                onClick={() => setModalTab("batch")}
                className={`rounded-md py-2 text-xs font-semibold transition ${
                  modalTab === "batch"
                    ? "bg-white text-[#232D5C] shadow-2xs"
                    : "text-[#3F3F3F]/75 hover:text-[#3F3F3F]"
                }`}
              >
                Carga rápida (Excel / lista)
              </button>
            </div>

            {modalTab === "single" ? (
              <form action={singleFormAction} className="mt-5 space-y-4">
                {singleState.error ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#E81C23]/50 bg-[#E81C23]/20 px-3.5 py-2.5 text-xs font-medium text-[#3F3F3F]"
                  >
                    {singleState.error}
                  </div>
                ) : null}

                <div>
                  <label
                    htmlFor="dni"
                    className="block text-sm font-medium text-[#3F3F3F]"
                  >
                    Número de DNI (8 dígitos)
                  </label>
                  <input
                    id="dni"
                    name="dni"
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    required
                    value={dniInput}
                    onChange={(e) =>
                      setDniInput(e.target.value.replace(/\D/g, "").slice(0, 8))
                    }
                    placeholder="Ej. 45123456"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:ring-2 focus:ring-[#232D5C]/15"
                  />
                  <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-[#3F3F3F]/80">
                    {dniReady ? (
                      <span>
                        Usuario: <strong className="text-[#232D5C]">{cleanDni}</strong> ·
                        Clave inicial:{" "}
                        <strong className="text-[#232D5C]">{cleanDni}</strong> ·
                        Correo:{" "}
                        <span className="font-mono">
                          {emailInput.trim() || dniToInternalEmail(cleanDni)}
                        </span>
                      </span>
                    ) : (
                      <span>
                        Ingresa 8 dígitos. El DNI será tanto el usuario como la
                        contraseña inicial.
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="nombre_completo"
                    className="block text-sm font-medium text-[#3F3F3F]"
                  >
                    Nombre completo
                  </label>
                  <input
                    id="nombre_completo"
                    name="nombre_completo"
                    type="text"
                    required
                    value={nombreInput}
                    onChange={(e) => setNombreInput(e.target.value)}
                    placeholder="Ej. María Pérez Gómez"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:ring-2 focus:ring-[#232D5C]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rol"
                    className="block text-sm font-medium text-[#3F3F3F]"
                  >
                    Rol en la plataforma
                  </label>
                  <select
                    id="rol"
                    name="rol"
                    value={rolInput}
                    onChange={(e) => setRolInput(e.target.value as RolUsuario)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  >
                    <option value="colaborador">
                      Colaborador (Counter postulante)
                    </option>
                    <option value="evaluador">Evaluador de Talento</option>
                    <option value="admin">
                      Administrador de Desarrollo
                    </option>
                  </select>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowCustomEmail((v) => !v)}
                    className="text-xs font-medium text-[#232D5C] hover:underline"
                  >
                    {showCustomEmail
                      ? "Usar correo interno automático (@shalomcontrol.com)"
                      : "+ Especificar correo corporativo distinto (opcional)"}
                  </button>

                  {showCustomEmail ? (
                    <input
                      name="email_opcional"
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="correo.opcional@shalomcontrol.com"
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                    />
                  ) : null}
                </div>

                <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F] hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingSingle}
                    className="rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1b2349] disabled:opacity-60"
                  >
                    {isCreatingSingle ? "Creando usuario..." : "Crear usuario"}
                  </button>
                </div>
              </form>
            ) : (
              <form action={batchFormAction} className="mt-5 space-y-4">
                {batchState.error ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#E81C23]/50 bg-[#E81C23]/20 px-3.5 py-2.5 text-xs font-medium text-[#3F3F3F]"
                  >
                    {batchState.error}
                  </div>
                ) : null}

                <div>
                  <label
                    htmlFor="default_rol"
                    className="block text-sm font-medium text-[#3F3F3F]"
                  >
                    Rol por defecto para la lista
                  </label>
                  <select
                    id="default_rol"
                    name="default_rol"
                    value={batchDefaultRol}
                    onChange={(e) =>
                      setBatchDefaultRol(e.target.value as RolUsuario)
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  >
                    <option value="colaborador">
                      Colaborador (Counter postulante)
                    </option>
                    <option value="evaluador">Evaluador de Talento</option>
                    <option value="admin">
                      Administrador de Desarrollo
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="batch_lines"
                    className="block text-sm font-medium text-[#3F3F3F]"
                  >
                    Pega filas de DNI y Nombre completo (hasta 100 por lote)
                  </label>
                  <textarea
                    id="batch_lines"
                    name="batch_lines"
                    rows={6}
                    required
                    value={batchLines}
                    onChange={(e) => setBatchLines(e.target.value)}
                    placeholder={
                      "45123456, María Pérez Gómez\n46891234, Carlos Mendoza Quispe\n71234567, Lucía Torres Vega, evaluador"
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:ring-2 focus:ring-[#232D5C]/15"
                  />
                  <p className="mt-1.5 text-xs text-slate-500">
                    Acepta valores separados por coma, punto y coma o copiados
                    directamente desde Excel. Usuario y clave inicial serán el
                    DNI.
                  </p>
                </div>

                <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F] hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingBatch}
                    className="rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1b2349] disabled:opacity-60"
                  >
                    {isCreatingBatch ? "Procesando lote..." : "Crear lote"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
