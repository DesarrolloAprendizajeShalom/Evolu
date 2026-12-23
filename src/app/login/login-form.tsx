"use client";

import { useActionState } from "react";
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
  const errorMessage = state.error ?? initialError;

  return (
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="mb-6 flex items-center gap-3">
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#232D5C] text-sm font-black tracking-tight text-white shadow-xs">
          EV
          <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full bg-[#E81C23]/80 ring-2 ring-white" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/80">
            Shalom Empresarial
          </p>
          <h1 className="text-xl font-bold tracking-tight text-[#232D5C]">
            Iniciar sesión en EVOLU
          </h1>
        </div>
      </div>

      <p className="mb-6 text-sm text-[#3F3F3F]/80">
        Plataforma interna de Gestión del Talento y Movilidad Interna. Ingresa
        con tu número de DNI o Carnet de Extranjería (conservando los 00
        iniciales) o correo corporativo.
      </p>

      {errorMessage ? (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-[#E81C23]/50 bg-[#E81C23]/20 px-4 py-3 text-sm font-medium text-[#3F3F3F]"
        >
          {errorMessage}
        </div>
      ) : null}

      <form action={signInAction} className="space-y-4">
        <input type="hidden" name="next" value={nextPath} />

        <div>
          <label
            htmlFor="identifier"
            className="block text-sm font-medium text-[#3F3F3F]"
          >
            DNI / CE o correo corporativo
          </label>
          <input
            id="identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            required
            placeholder="Ej. 70603266 o 001234567"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#3F3F3F] outline-none transition focus:border-[#232D5C] focus:ring-2 focus:ring-[#232D5C]/15"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-sm font-medium text-[#3F3F3F]"
          >
            Contraseña
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="Por defecto, tu DNI o CE (con ceros iniciales)"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#3F3F3F] outline-none transition focus:border-[#232D5C] focus:ring-2 focus:ring-[#232D5C]/15"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="mt-2 w-full rounded-lg bg-[#232D5C] px-4 py-2.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Verificando acceso..." : "Ingresar a EVOLU"}
        </button>
      </form>

      <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-5 text-[#3F3F3F]/80">
        El acceso es administrado por{" "}
        <span className="font-semibold text-[#232D5C]">
          Desarrollo y Aprendizaje
        </span>
        . Si aún no cuentas con usuario o necesitas restablecer tu clave,
        solicítalo con tu DNI.
      </div>
    </div>
  );
}
