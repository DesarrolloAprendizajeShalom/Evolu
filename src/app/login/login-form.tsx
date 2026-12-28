"use client";

import { useActionState, useState } from "react";
import { signIn, type AuthActionState } from "@/app/auth/actions";

const initialState: AuthActionState = {};

export function LoginForm({
  nextPath,
  initialError,
}: {
  nextPath: string;
  initialError?: string;
}) {
  const [state, signInAction, isPending] = useActionState(signIn, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const errorMessage = state.error ?? initialError;

  return (
    <div className="mx-auto w-full max-w-[400px] overflow-hidden rounded-2xl bg-white shadow-[0_12px_32px_rgba(11,29,58,0.12)] ring-1 ring-slate-900/5 lg:mx-0 lg:rounded-[28px] lg:border-x lg:border-b lg:border-white/65 lg:border-t-[6px] lg:border-t-[#E81C23] lg:bg-[#EEF2F6]/90 lg:p-8 lg:shadow-[0_24px_64px_rgba(11,29,58,0.36)] lg:ring-0 lg:backdrop-blur-xl">
      <div aria-hidden="true" className="h-[5px] w-full bg-[#E81C23] lg:hidden" />

      <div className="px-5 pt-6 pb-6 sm:px-7 lg:p-0">
        <header className="mb-5 sm:mb-6">
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#0B1D3A] sm:text-[28px] lg:text-[#0E2447]">
            ¡Hola! Inicia sesión
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 lg:text-[#3F3F3F]/80">
            Ingresa con tu DNI / CE o correo para continuar.
          </p>
        </header>

        {errorMessage ? (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[#E81C23]/35 bg-[#E81C23]/10 px-4 py-3 text-sm font-medium text-[#7F1D1D]"
          >
            {errorMessage}
          </div>
        ) : null}

        <form action={signInAction} className="space-y-4">
          <input type="hidden" name="next" value={nextPath} />

          <div>
            <label
              htmlFor="identifier"
              className="block text-[13px] font-bold text-[#1E293B]"
            >
              Usuario o DNI / CE
            </label>
            <div className="relative mt-1.5">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-slate-400"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-[18px] w-[18px]"
                >
                  <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </span>
              <input
                id="identifier"
                name="identifier"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="next"
                required
                placeholder="Ej. 70603266 o 001234567"
                className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-11 text-base text-slate-900 placeholder:text-slate-400 outline-none transition autofill:text-slate-900 autofill:shadow-[inset_0_0_0_1000px_#F8FAFC] focus-visible:border-[#232D5C]/60 focus-visible:ring-2 focus-visible:ring-[#232D5C]/15 lg:border-white/80 lg:text-sm lg:text-[#1E293B] lg:shadow-[0_1px_2px_rgba(15,23,42,0.06)] lg:focus-visible:border-[#232D5C]/45"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-[13px] font-bold text-[#1E293B]"
            >
              Contraseña
            </label>
            <div className="relative mt-1.5">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-slate-400"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-[18px] w-[18px]"
                >
                  <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </span>
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                enterKeyHint="go"
                required
                placeholder="Ingresa tu contraseña"
                className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-11 pl-11 text-base text-slate-900 placeholder:text-slate-400 outline-none transition autofill:text-slate-900 autofill:shadow-[inset_0_0_0_1000px_#F8FAFC] focus-visible:border-[#232D5C]/60 focus-visible:ring-2 focus-visible:ring-[#232D5C]/15 lg:border-white/80 lg:text-sm lg:text-[#1E293B] lg:shadow-[0_1px_2px_rgba(15,23,42,0.06)] lg:focus-visible:border-[#232D5C]/45"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                }
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] w-11 items-center justify-center rounded-r-xl text-slate-500 transition hover:text-[#0E2447] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#232D5C]/35"
              >
                {showPassword ? (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-[18px] w-[18px]"
                  >
                    <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                    <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                    <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                    <path d="m2 2 20 20" />
                  </svg>
                ) : (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-[18px] w-[18px]"
                  >
                    <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E81C23] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#C8161C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E81C23] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-[18px] w-[18px]"
            >
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <polyline points="10 17 15 12 10 7" />
              <line x1="15" x2="3" y1="12" y2="12" />
            </svg>
            {isPending ? "Verificando acceso..." : "Iniciar sesión"}
          </button>
        </form>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-xs leading-5 text-slate-600 lg:rounded-2xl lg:border-slate-900/8 lg:bg-slate-900/[0.045] lg:text-[#3F3F3F]/85">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#0E2447]"
          >
            <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
          <p>
            Primer ingreso: tu usuario y clave inicial corresponden a tu número
            de DNI o CE (conservando los 00 iniciales).
          </p>
        </div>

        <p className="mt-5 text-center text-[11.5px] font-medium text-slate-600 sm:mt-6">
          Capacitación y Desarrollo · Shalom © 2026
        </p>
      </div>
    </div>
  );
}
