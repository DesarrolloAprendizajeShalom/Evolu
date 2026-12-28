import Image from "next/image";
import { Suspense } from "react";
import { getSafeRedirectPath } from "@/lib/auth";
import { LoginForm } from "./login-form";

type LoginSearchParams = Promise<{
  next?: string;
  error?: string;
}>;

const PROGRAM_HEADLINE = "Tu crecimiento comienza aquí.";

const PROGRAM_DESCRIPTION_LINE_1 =
  "Un espacio diseñado para descubrir tu potencial, fortalecer tus habilidades";
const PROGRAM_DESCRIPTION_LINE_2 =
  "y desarrollar las competencias que te llevarán al siguiente nivel profesional.";

function BrandHeader({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="flex items-center justify-center gap-2.5 border-b border-white/10 px-4 pb-3.5 sm:gap-3.5 sm:px-6">
        <Image
          src="/images/logo-shalom-blanco.png"
          alt="Shalom"
          width={4288}
          height={956}
          priority
          className="-mx-2 -my-1.5 h-[34px] w-auto shrink-0 -translate-y-px object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] min-[390px]:-mx-2.5 min-[390px]:h-[38px] sm:h-11"
        />
        <span
          aria-hidden="true"
          className="h-5 w-[3px] shrink-0 rounded-full bg-[#E81C23] min-[390px]:h-6"
        />
        <span className="whitespace-nowrap text-[13px] font-semibold leading-none tracking-tight text-white min-[390px]:text-[14px] sm:text-base">
          Capacitación y Desarrollo
        </span>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
      <Image
        src="/images/logo-shalom-blanco.png"
        alt="Shalom"
        width={4288}
        height={956}
        priority
        className="-mx-3 -my-2 h-10 w-auto shrink-0 -translate-y-px object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] lg:-mx-4 lg:-my-2.5 lg:h-[48px] xl:-mx-4.5 xl:-my-3 xl:h-[54px]"
      />
      <span
        aria-hidden="true"
        className="h-6 w-[3px] shrink-0 rounded-full bg-[#E81C23] sm:h-7 sm:w-[4px] lg:h-9"
      />
      <span className="whitespace-nowrap text-[13px] font-semibold leading-none tracking-tight text-white sm:text-base lg:text-[19px] xl:text-[21px]">
        Capacitación y Desarrollo
      </span>
    </div>
  );
}

function LoginCardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[400px] overflow-hidden rounded-2xl bg-white shadow-[0_12px_32px_rgba(11,29,58,0.12)] ring-1 ring-slate-900/5 lg:mx-0 lg:rounded-[28px] lg:border-x lg:border-b lg:border-white/65 lg:border-t-[6px] lg:border-t-[#E81C23] lg:bg-[#EEF2F6]/90 lg:p-8 lg:shadow-[0_24px_64px_rgba(11,29,58,0.36)] lg:ring-0 lg:backdrop-blur-xl">
      <div aria-hidden="true" className="h-[5px] w-full bg-[#E81C23] lg:hidden" />
      <div className="space-y-4 px-5 pt-6 pb-6 sm:px-7 lg:p-0">
        <div className="h-8 w-48 animate-pulse rounded-md bg-slate-200 lg:bg-slate-300/60" />
        <div className="h-4 w-60 animate-pulse rounded-md bg-slate-100 lg:bg-slate-300/45" />
        <div className="space-y-3 pt-2">
          <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100 lg:bg-white/90" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100 lg:bg-white/90" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-[#E81C23]/30 lg:bg-[#E81C23]/35" />
        </div>
        <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100 lg:rounded-2xl lg:bg-slate-300/40" />
        <div className="mx-auto h-3 w-48 animate-pulse rounded bg-slate-200 lg:bg-slate-300/40" />
      </div>
    </div>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  const params = await searchParams;
  const nextPath = getSafeRedirectPath(params.next, "/");

  return <LoginForm nextPath={nextPath} initialError={params.error} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <main className="relative min-h-dvh w-full overflow-x-hidden bg-[#F4F6FA] lg:bg-[#0B1D3A]">
      {/* ===================== MÓVIL Y TABLET (< lg) ===================== */}
      <div className="flex min-h-dvh flex-col lg:hidden">
        <header className="relative overflow-hidden bg-gradient-to-b from-[#0B1D3A] via-[#102342] to-[#13294E] pt-[max(1rem,env(safe-area-inset-top))]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-white/5 blur-2xl"
          />

          <div className="relative z-10">
            <BrandHeader compact />

            <div className="flex justify-center px-4 py-5 pb-10 sm:pb-11">
              <Image
                src="/images/creciendo-contigo-logo.png"
                alt="Creciendo Contigo"
                width={450}
                height={316}
                priority
                className="h-24 w-auto object-contain drop-shadow-[0_4px_14px_rgba(11,29,58,0.5)] min-[390px]:h-[104px]"
              />
            </div>
          </div>
        </header>

        <section className="relative z-10 -mt-6 px-4 sm:px-6">
          <Suspense fallback={<LoginCardSkeleton />}>
            <LoginContent searchParams={searchParams} />
          </Suspense>
        </section>

        <section className="mx-auto max-w-[380px] px-6 pt-7 pb-[max(2.25rem,env(safe-area-inset-bottom))] text-center">
          <div
            aria-hidden="true"
            className="mx-auto mb-3.5 h-[3px] w-12 rounded-full bg-[#E81C23]"
          />
          <h2 className="text-[21px] font-bold leading-tight tracking-tight text-[#0B1D3A]">
            {PROGRAM_HEADLINE}
          </h2>
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-slate-600">
            {PROGRAM_DESCRIPTION_LINE_1} {PROGRAM_DESCRIPTION_LINE_2}
          </p>
        </section>
      </div>

      {/* ===================== DESKTOP (lg / xl / 2xl) ===================== */}
      <div className="relative hidden min-h-dvh w-full lg:flex lg:flex-col">
        {/* Foto de fondo limpia (3 colaboradores) */}
        <Image
          src="/images/login-bg-creciendo-contigo-v2.jpeg"
          alt="Equipo de Shalom Empresarial en sesión de aprendizaje"
          fill
          priority
          sizes="100vw"
          className="object-cover object-[50%_26%]"
        />

        {/* Overlay 1: gradiente direccional azul marino (contraste AA a la izquierda y derecha, centro luminoso para los rostros) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(11,29,58,0.92)_0%,rgba(16,35,66,0.72)_27%,rgba(16,35,66,0.18)_50%,rgba(11,29,58,0.34)_75%,rgba(11,29,58,0.58)_100%)]"
        />

        {/* Overlay 2: viñeta suave en bordes superior e inferior */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(11,29,58,0.5)_0%,rgba(11,29,58,0)_24%,rgba(11,29,58,0)_78%,rgba(11,29,58,0.36)_100%)]"
        />

        {/* Contenido principal full-bleed */}
        <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1640px] flex-col px-7 py-7 xl:px-11 xl:py-9 2xl:px-16">
          {/* Esquina superior izquierda: Shalom | Capacitación y Desarrollo */}
          <header className="shrink-0">
            <BrandHeader />
          </header>

          {/* Grid 2 columnas centrado verticalmente */}
          <div className="grid flex-1 grid-cols-12 items-center gap-6 py-4 xl:gap-8">
            {/* Bloque central izquierdo */}
            <section className="col-span-7 flex flex-col items-start">
              <div className="w-full max-w-xl">
                <Image
                  src="/images/creciendo-contigo-logo.png"
                  alt="Creciendo Contigo"
                  width={450}
                  height={316}
                  priority
                  className="h-auto w-[225px] object-contain drop-shadow-[0_6px_22px_rgba(11,29,58,0.55)] xl:w-[260px] 2xl:w-[290px]"
                />

                <h2 className="mt-4 text-xl font-bold leading-tight tracking-tight text-white drop-shadow-[0_2px_10px_rgba(11,29,58,0.55)] sm:text-2xl lg:whitespace-nowrap lg:text-[28px] xl:text-[31px]">
                  {PROGRAM_HEADLINE}
                </h2>

                <p className="mt-3 text-sm leading-relaxed text-white/92 drop-shadow-[0_1px_8px_rgba(11,29,58,0.5)] lg:text-[13.5px] xl:text-[14.5px]">
                  {PROGRAM_DESCRIPTION_LINE_1}
                  <br className="hidden lg:inline" />{" "}
                  {PROGRAM_DESCRIPTION_LINE_2}
                </p>
              </div>
            </section>

            {/* Tarjeta flotante derecha */}
            <section className="col-span-5 flex justify-end">
              <Suspense fallback={<LoginCardSkeleton />}>
                <LoginContent searchParams={searchParams} />
              </Suspense>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
