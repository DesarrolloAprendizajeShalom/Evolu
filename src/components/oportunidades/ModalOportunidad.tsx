"use client";

import { useState, useTransition } from "react";
import { XIcon } from "@/components/icons";
import type {
  EstadoOportunidad,
  OportunidadConRuta,
  RutaCarrera,
} from "@/lib/supabase/database.types";
import {
  guardarOportunidadAction,
  type OportunidadActionResult,
} from "@/app/(evolu)/oportunidades/actions";
import { splitAreaSede } from "./helpers";

export function ModalOportunidad({
  oportunidad,
  rutas,
  defaultFechaInicio,
  defaultFechaFin,
  onClose,
  onSaved,
}: {
  oportunidad: OportunidadConRuta | null;
  rutas: RutaCarrera[];
  defaultFechaInicio: string;
  defaultFechaFin: string;
  onClose: () => void;
  onSaved: (res: OportunidadActionResult) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);

  const areaSedeInicial = splitAreaSede(oportunidad?.area_sede ?? "");

  const [titulo, setTitulo] = useState(oportunidad?.titulo ?? "");
  const [puestoObjetivo, setPuestoObjetivo] = useState(
    oportunidad?.puesto_objetivo ?? "",
  );
  const [rutaId, setRutaId] = useState(oportunidad?.ruta_id ?? "");
  const [cupos, setCupos] = useState(String(oportunidad?.cupos ?? 1));
  const [area, setArea] = useState(areaSedeInicial.area);
  const [agenciaSede, setAgenciaSede] = useState(areaSedeInicial.sede);
  const [ubicacionCobertura, setUbicacionCobertura] = useState(
    oportunidad?.ubicacion_cobertura ?? "",
  );
  const [fechaInicio, setFechaInicio] = useState(
    oportunidad?.fecha_inicio ?? defaultFechaInicio,
  );
  const [fechaFin, setFechaFin] = useState(
    oportunidad?.fecha_fin ?? defaultFechaFin,
  );
  const [estado, setEstado] = useState<EstadoOportunidad>(
    oportunidad?.estado ?? "borrador",
  );
  const [responsableConvocatoria, setResponsableConvocatoria] = useState(
    oportunidad?.responsable_convocatoria ?? "",
  );

  // Bloque 2: Ficha pública para el colaborador
  const [descripcionGeneral, setDescripcionGeneral] = useState(
    oportunidad?.descripcion_general ?? "",
  );
  const [objetivoProposito, setObjetivoProposito] = useState(
    oportunidad?.objetivo_proposito ?? "",
  );
  const [funcionesPrincipales, setFuncionesPrincipales] = useState(
    oportunidad?.funciones_principales ?? "",
  );
  const [perfilExperiencia, setPerfilExperiencia] = useState(
    oportunidad?.perfil_experiencia ?? "",
  );
  const [jornadaTurno, setJornadaTurno] = useState(
    oportunidad?.jornada_turno ?? "",
  );
  const [beneficiosDesarrollo, setBeneficiosDesarrollo] = useState(
    oportunidad?.beneficios_desarrollo ?? "",
  );

  const isEdit = Boolean(oportunidad);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    startTransition(async () => {
      const res = await guardarOportunidadAction({
        id: oportunidad?.id ?? null,
        titulo,
        puestoObjetivo,
        rutaId: rutaId || null,
        cupos: Number.parseInt(cupos || "1", 10),
        area,
        agenciaSede,
        ubicacionCobertura,
        fechaInicio,
        fechaFin,
        estado,
        responsableConvocatoria,
        descripcionGeneral,
        objetivoProposito,
        funcionesPrincipales,
        perfilExperiencia,
        jornadaTurno,
        beneficiosDesarrollo,
      });

      if (!res.ok) {
        setFormError(res.error ?? "No se pudo guardar la oportunidad.");
        return;
      }
      onSaved(res);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-oportunidad-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        {/* Header fijo */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/85">
              {isEdit
                ? `Editar convocatoria · ${oportunidad?.codigo_vacante}`
                : "Nueva convocatoria · Código VAC- automático"}
            </p>
            <h2
              id="modal-oportunidad-title"
              className="mt-1 text-lg font-bold text-[#232D5C]"
            >
              {isEdit ? "Editar oportunidad" : "Nueva oportunidad"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-[#3F3F3F]"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Formulario con scroll interno */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            {formError ? (
              <div
                role="alert"
                className="rounded-lg border border-[#E81C23]/50 bg-[#E81C23]/15 px-4 py-3 text-xs font-medium text-[#3F3F3F]"
              >
                {formError}
              </div>
            ) : null}

            {/* Bloque 1: Datos de la convocatoria */}
            <fieldset className="space-y-4">
              <legend className="text-sm font-bold text-[#232D5C]">
                1. Datos de la convocatoria
              </legend>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Título de la convocatoria *
                </label>
                <input
                  type="text"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Crece a Encargado de Agencia"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:ring-2 focus:ring-[#232D5C]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Puesto objetivo *
                </label>
                <input
                  type="text"
                  required
                  value={puestoObjetivo}
                  onChange={(e) => setPuestoObjetivo(e.target.value)}
                  placeholder="ENCARGADO DE AGENCIA"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:ring-2 focus:ring-[#232D5C]/15"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Ruta de carrera
                  </label>
                  <select
                    value={rutaId}
                    onChange={(e) => setRutaId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  >
                    <option value="">Sin ruta vinculada</option>
                    {rutas.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.puesto_origen} → {r.puesto_destino}
                        {r.activa ? "" : " (inactiva)"}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Cupos disponibles
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={cupos}
                    onChange={(e) => setCupos(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Área
                  </label>
                  <input
                    type="text"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="Operaciones"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Agencia / sede
                  </label>
                  <input
                    type="text"
                    value={agenciaSede}
                    onChange={(e) => setAgenciaSede(e.target.value)}
                    placeholder="Lima / provincia"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Ubicación / cobertura
                </label>
                <input
                  type="text"
                  value={ubicacionCobertura}
                  onChange={(e) => setUbicacionCobertura(e.target.value)}
                  placeholder="Ej. Agencias a nivel nacional"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Fecha apertura *
                  </label>
                  <input
                    type="date"
                    required
                    value={fechaInicio}
                    onChange={(e) => setFechaInicio(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Fecha cierre *
                  </label>
                  <input
                    type="date"
                    required
                    value={fechaFin}
                    onChange={(e) => setFechaFin(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Estado
                  </label>
                  <select
                    value={estado}
                    onChange={(e) =>
                      setEstado(e.target.value as EstadoOportunidad)
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  >
                    <option value="borrador">BORRADOR</option>
                    <option value="abierta">ABIERTA</option>
                    <option value="cerrada">CERRADA</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Responsable de la convocatoria
                  </label>
                  <input
                    type="text"
                    value={responsableConvocatoria}
                    onChange={(e) => setResponsableConvocatoria(e.target.value)}
                    placeholder="Ej. Desarrollo y Aprendizaje"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  />
                </div>
              </div>
            </fieldset>

            <hr className="border-slate-200" />

            {/* Bloque 2: Ficha pública para el colaborador */}
            <fieldset className="space-y-4">
              <div>
                <legend className="text-sm font-bold text-[#232D5C]">
                  2. Ficha pública para el colaborador
                </legend>
                <p className="mt-1 text-xs text-slate-500">
                  Se mostrará en Oportunidades Internas. No incluyas
                  evaluaciones confidenciales ni datos personales.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Descripción general de la oportunidad *
                </label>
                <textarea
                  required
                  rows={3}
                  value={descripcionGeneral}
                  onChange={(e) => setDescripcionGeneral(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Objetivo / propósito del puesto *
                </label>
                <textarea
                  required
                  rows={2}
                  value={objetivoProposito}
                  onChange={(e) => setObjetivoProposito(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Funciones principales *
                </label>
                <textarea
                  required
                  rows={4}
                  value={funcionesPrincipales}
                  onChange={(e) => setFuncionesPrincipales(e.target.value)}
                  placeholder="Enumera las principales responsabilidades, una por línea"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Perfil y experiencia requerida *
                </label>
                <textarea
                  required
                  rows={3}
                  value={perfilExperiencia}
                  onChange={(e) => setPerfilExperiencia(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Jornada / turno (opcional)
                </label>
                <input
                  type="text"
                  value={jornadaTurno}
                  onChange={(e) => setJornadaTurno(e.target.value)}
                  placeholder="Turnos rotativos"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Beneficios y oportunidades de desarrollo (opcional)
                </label>
                <textarea
                  rows={3}
                  value={beneficiosDesarrollo}
                  onChange={(e) => setBeneficiosDesarrollo(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                />
              </div>
            </fieldset>
          </div>

          {/* Footer fijo */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F] transition hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-[#232D5C] px-5 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349] disabled:opacity-60"
            >
              {isPending ? "Guardando..." : "Guardar oportunidad"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
