import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { BriefcaseIcon } from "@/components/icons";
import { OportunidadesShell } from "@/components/oportunidades/OportunidadesShell";
import { PortalPostularButton } from "@/components/oportunidades/PortalPostularButton";
import { formatDateDDMMYYYY } from "@/components/oportunidades/helpers";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { getCurrentSystemProfile } from "@/lib/auth";
import {
  getCatalogoPosicionesYRutas,
  getOportunidadesConRutas,
  getOportunidadesParaColaborador,
} from "@/lib/supabase/queries";

async function OportunidadesContent() {
  const profile = await getCurrentSystemProfile();
  const sysUser = profile?.systemUser;

  if (!sysUser || !sysUser.activo) {
    return (
      <RoleRestrictedNotice
        title="Acceso no habilitado"
        description="Tu usuario no cuenta con un perfil activo en EVOLU."
      />
    );
  }

  const isStaff = sysUser.rol === "admin" || sysUser.rol === "desarrollador";

  if (!isStaff) {
    const {
      colaborador,
      oportunidadesCompatibles,
      portalRecepcionHabilitado,
    } = await getOportunidadesParaColaborador(sysUser.id, sysUser.dni);

    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Mi Portal EVOLU"
          title="Oportunidades"
          description="Convocatorias internas compatibles con tu puesto actual en Shalom Empresarial."
        />

        {oportunidadesCompatibles.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center shadow-2xs">
            <div className="mx-auto max-w-sm">
              <Image
                src="/images/sin-oportunidades-perfil.jpg"
                alt="Sin oportunidades disponibles para tu perfil en esta oportunidad"
                width={640}
                height={480}
                priority
                className="mx-auto h-auto w-full max-w-[300px] rounded-xl object-contain"
              />
            </div>

            <div className="mx-auto mt-4 max-w-xl space-y-2.5">
              <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-[#232D5C]">
                Tu puesto actual:{" "}
                {colaborador?.puesto_actual ?? "Pendiente de sincronización"}
              </span>

              <h2 className="text-xl font-bold tracking-tight text-[#232D5C]">
                En esta oportunidad no contamos con vacantes que calcen con tu
                perfil
              </h2>

              <p className="text-sm leading-6 text-[#3F3F3F]/80">
                Cuando Desarrollo y Aprendizaje habilite convocatorias internas
                dirigidas a tu puesto, aparecerán aquí automáticamente.
                Mientras tanto, puedes revisar tu bandeja de evaluaciones.
              </p>

              <div className="pt-2">
                <Link
                  href="/mis-evaluaciones"
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#232D5C] transition hover:bg-slate-50"
                >
                  Ir a Mis evaluaciones
                </Link>
              </div>
            </div>
          </section>
        ) : (
          <>
            <section className="rounded-xl border border-slate-200 border-l-4 border-l-[#232D5C] bg-white p-4 shadow-2xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <BriefcaseIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#232D5C]" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-[#232D5C]">
                        Convocatorias habilitadas para{" "}
                        {colaborador?.puesto_actual}
                      </h2>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                          portalRecepcionHabilitado
                            ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                            : "bg-slate-100 text-slate-600 ring-slate-200"
                        }`}
                      >
                        {portalRecepcionHabilitado
                          ? "Recepción abierta"
                          : "Recepción pausada"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-[#3F3F3F]/80">
                      Estas oportunidades coinciden con tu puesto actual según
                      las rutas configuradas por Desarrollo y Aprendizaje.
                      {portalRecepcionHabilitado
                        ? " Envía tu solicitud para revisión de D&A."
                        : " Actualmente la recepción de postulaciones se encuentra pausada."}
                    </p>
                  </div>
                </div>

                <Link
                  href="/mis-evaluaciones"
                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#232D5C] transition hover:bg-slate-50"
                >
                  Ir a Mis evaluaciones
                </Link>
              </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2">
              {oportunidadesCompatibles.map(
                ({
                  oportunidad: op,
                  rutaAplicada,
                  elegibleCriterios,
                  motivosObservacion,
                  miPostulacion,
                  vigenteHoy,
                }) => {
                  const hasFicha = Boolean(
                    op.descripcion_general ||
                      op.objetivo_proposito ||
                      op.funciones_principales ||
                      op.perfil_experiencia,
                  );

                  return (
                    <article
                      key={op.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#232D5C]">
                            {op.codigo_vacante}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                              elegibleCriterios
                                ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                                : "bg-amber-50 text-amber-800 ring-amber-200"
                            }`}
                          >
                            {elegibleCriterios
                              ? "Cumples requisitos base"
                              : "Con observaciones de requisitos"}
                          </span>
                        </div>

                        <h3 className="mt-2 text-base font-bold text-[#232D5C]">
                          {op.titulo}
                        </h3>
                        <p className="mt-0.5 text-sm font-medium text-[#3F3F3F]">
                          Puesto objetivo: {op.puesto_objetivo}
                        </p>

                        {op.descripcion_general ? (
                          <p className="mt-2 text-xs leading-5 text-[#3F3F3F]/80">
                            {op.descripcion_general}
                          </p>
                        ) : null}

                        <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                          <div>
                            <dt className="text-slate-500">Área / Sede</dt>
                            <dd className="font-medium text-[#3F3F3F]">
                              {op.area_sede}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Vigencia</dt>
                            <dd className="font-medium text-[#3F3F3F]">
                              {formatDateDDMMYYYY(op.fecha_inicio)} —{" "}
                              {formatDateDDMMYYYY(op.fecha_fin)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Cupos</dt>
                            <dd className="font-medium text-[#3F3F3F]">
                              {op.cupos} vacante(s)
                            </dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Requisitos ruta</dt>
                            <dd className="font-medium text-[#3F3F3F]">
                              ≥ {rutaAplicada.antiguedad_min_meses}m ·{" "}
                              {rutaAplicada.edad_min}–{rutaAplicada.edad_max}{" "}
                              años
                            </dd>
                          </div>
                        </dl>

                        {hasFicha ? (
                          <details className="mt-3 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs">
                            <summary className="cursor-pointer font-semibold text-[#232D5C]">
                              Ver ficha completa del puesto
                            </summary>
                            <div className="mt-2.5 space-y-2 leading-5 text-[#3F3F3F]/85">
                              {op.objetivo_proposito ? (
                                <div>
                                  <p className="font-semibold text-[#232D5C]">
                                    Objetivo / propósito
                                  </p>
                                  <p>{op.objetivo_proposito}</p>
                                </div>
                              ) : null}
                              {op.funciones_principales ? (
                                <div>
                                  <p className="font-semibold text-[#232D5C]">
                                    Funciones principales
                                  </p>
                                  <ul className="list-disc pl-4">
                                    {op.funciones_principales
                                      .split(/\r?\n/)
                                      .map((l) => l.trim())
                                      .filter(Boolean)
                                      .map((linea, idx) => (
                                        <li key={idx}>{linea}</li>
                                      ))}
                                  </ul>
                                </div>
                              ) : null}
                              {op.perfil_experiencia ? (
                                <div>
                                  <p className="font-semibold text-[#232D5C]">
                                    Perfil y experiencia
                                  </p>
                                  <p>{op.perfil_experiencia}</p>
                                </div>
                              ) : null}
                              {op.jornada_turno ? (
                                <p>
                                  <strong className="text-[#232D5C]">
                                    Jornada / turno:
                                  </strong>{" "}
                                  {op.jornada_turno}
                                </p>
                              ) : null}
                              {op.beneficios_desarrollo ? (
                                <div>
                                  <p className="font-semibold text-[#232D5C]">
                                    Beneficios y desarrollo
                                  </p>
                                  <p>{op.beneficios_desarrollo}</p>
                                </div>
                              ) : null}
                            </div>
                          </details>
                        ) : null}

                        {motivosObservacion.length > 0 ? (
                          <ul className="mt-3 space-y-1 text-xs text-amber-800">
                            {motivosObservacion.map((m) => (
                              <li key={m}>• {m}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <span className="text-xs text-slate-500">
                          {miPostulacion
                            ? "Solicitud registrada"
                            : vigenteHoy
                              ? "Convocatoria vigente"
                              : "Fuera de fecha"}
                        </span>
                        <PortalPostularButton
                          oportunidadId={op.id}
                          titulo={op.titulo}
                          puestoObjetivo={op.puesto_objetivo}
                          codigoVacante={op.codigo_vacante}
                          elegibleCriterios={elegibleCriterios}
                          motivosObservacion={motivosObservacion}
                          preguntasFiltro={op.preguntas_filtro ?? []}
                          portalRecepcionHabilitado={portalRecepcionHabilitado}
                          vigenteHoy={vigenteHoy}
                          canPostular={sysUser.rol === "postulante"}
                          miPostulacion={miPostulacion}
                        />
                      </div>
                    </article>
                  );
                },
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  const [oportunidades, { rutas }] = await Promise.all([
    getOportunidadesConRutas(),
    getCatalogoPosicionesYRutas(),
  ]);

  const now = new Date();
  const defaultFechaInicio = now.toISOString().slice(0, 10);
  const defaultFechaFin = new Date(now.getTime() + 30 * 86400000)
    .toISOString()
    .slice(0, 10);

  return (
    <OportunidadesShell
      oportunidades={oportunidades}
      rutas={rutas}
      defaultFechaInicio={defaultFechaInicio}
      defaultFechaFin={defaultFechaFin}
    />
  );
}

export default function OportunidadesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <OportunidadesContent />
    </Suspense>
  );
}
