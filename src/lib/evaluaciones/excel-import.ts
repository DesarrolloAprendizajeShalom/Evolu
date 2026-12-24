import {
  normalizarDimension,
  normalizarDireccionItem,
  normalizarEstadoItem,
  normalizarTextoClave,
  parseFlagSiNo,
} from "./dimensions";

export interface ParsedPreguntaRow {
  id_pregunta: string;
  id_evaluacion: string;
  orden: number | null;
  dimension: string | null;
  dimension_normalizada: string | null;
  subdimension: string | null;
  pregunta: string;
  tipo_respuesta: string;
  es_critica: boolean;
  es_control: boolean;
  estado: "ACTIVA" | "INACTIVA";
  direccion_item: "DIRECTA" | "INVERSA" | "N/A";
}

export interface ParsedAlternativaRow {
  id_alternativa: string;
  id_pregunta: string;
  orden: number;
  alternativa: string;
  puntaje: number; // LITERAL sin transformar ni re-invertir
  estado: "ACTIVA" | "INACTIVA";
}

export interface ExcelImportPreview {
  preguntasValidas: ParsedPreguntaRow[];
  alternativasValidas: ParsedAlternativaRow[];
  inactivasOmitidasPreguntas: number;
  inactivasOmitidasAlternativas: number;
  inactivasOmitidasTotal: number;
  huerfanas: Array<{
    id_alternativa: string;
    id_pregunta: string;
    alternativa: string;
    puntaje: number;
  }>;
  advertencias: string[];
  erroresBloqueantes: string[];
  resumenPorEvaluacion: Array<{
    id_evaluacion: string;
    preguntas: number;
    alternativas: number;
    criticas: number;
    control: number;
  }>;
}

function getField(
  row: Record<string, unknown>,
  candidates: string[],
): unknown {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const target = normalizarTextoClave(cand);
    const hit = entries.find(([k]) => normalizarTextoClave(k) === target);
    if (hit) return hit[1];
  }
  return undefined;
}

function asCleanString(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).replace(/\r\n/g, "\n").trim();
}

function asOptionalInt(val: unknown): number | null {
  if (val === null || val === undefined || String(val).trim() === "") {
    return null;
  }
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/**
 * Analiza las filas crudas de las hojas "PReguntas" y "Alternativas"
 * respetando literalmente el valor de PUNTAJE y preservando saltos de línea.
 */
export function analizarHojasExcelEvaluaciones(
  rawPreguntas: Array<Record<string, unknown>>,
  rawAlternativas: Array<Record<string, unknown>>,
): ExcelImportPreview {
  const erroresBloqueantes: string[] = [];
  const advertencias: string[] = [];

  const preguntasValidas: ParsedPreguntaRow[] = [];
  const preguntasIdsActivos = new Set<string>();
  const preguntasIdsAllSeen = new Set<string>();
  let inactivasOmitidasPreguntas = 0;

  // Contadores para advertencias agrupadas no bloqueantes
  const evalSinOrdenDim = new Map<string, number>();
  const dimSinSubdim = new Map<string, number>();
  const evalConNoCumpleOrden4 = new Map<string, number>();
  const evalsDesconocidas = new Set<string>();

  for (let i = 0; i < rawPreguntas.length; i += 1) {
    const r = rawPreguntas[i];
    const idPregunta = asCleanString(
      getField(r, ["ID_PREGUNTA", "ID PREGUNTA"]),
    );
    if (!idPregunta) continue;

    const estadoRaw = asCleanString(getField(r, ["ESTADO"]));
    const estado = normalizarEstadoItem(estadoRaw || "ACTIVA");
    if (estado === "INACTIVA") {
      inactivasOmitidasPreguntas += 1;
      continue;
    }

    const idEvaluacion = asCleanString(
      getField(r, ["ID_EVALUACION", "ID EVALUACION", "EVALUACION"]),
    ).toUpperCase();
    const preguntaTexto = asCleanString(
      getField(r, ["PREGUNTA", "ENUNCIADO"]),
    );

    if (!idEvaluacion || !preguntaTexto) {
      erroresBloqueantes.push(
        `Fila ${i + 2} de PReguntas (${idPregunta}): falta ID_EVALUACION o PREGUNTA.`,
      );
      continue;
    }

    if (!/^EVA-\d{3,}$/.test(idEvaluacion)) {
      evalsDesconocidas.add(idEvaluacion);
    }

    if (preguntasIdsAllSeen.has(idPregunta)) {
      advertencias.push(
        `ID_PREGUNTA duplicado "${idPregunta}" en PReguntas: se conservará la última aparición.`,
      );
      const prevIdx = preguntasValidas.findIndex(
        (p) => p.id_pregunta === idPregunta,
      );
      if (prevIdx !== -1) preguntasValidas.splice(prevIdx, 1);
    }
    preguntasIdsAllSeen.add(idPregunta);

    const orden = asOptionalInt(getField(r, ["ORDEN"]));
    const dimensionRaw = asCleanString(getField(r, ["DIMENSION", "DIMENSIÓN"]));
    const dimension = dimensionRaw || null;
    const subdimensionRaw = asCleanString(
      getField(r, ["SUBDIMENSION", "SUBDIMENSIÓN"]),
    );
    const subdimension = subdimensionRaw || null;
    const tipoRespuesta =
      asCleanString(getField(r, ["TIPO_RESPUESTA", "TIPO RESPUESTA"])) ||
      "seleccion_unica";
    const esCritica = parseFlagSiNo(getField(r, ["ES_CRITICA", "ES CRITICA"]));
    const esControl = parseFlagSiNo(getField(r, ["ES_CONTROL", "ES CONTROL"]));
    const direccionItem = normalizarDireccionItem(
      asCleanString(getField(r, ["DIRECCION_ITEM", "DIRECCIÓN_ITEM"])),
    );

    if (orden === null || !dimension) {
      evalSinOrdenDim.set(
        idEvaluacion,
        (evalSinOrdenDim.get(idEvaluacion) ?? 0) + 1,
      );
    }
    if (dimension && !subdimension) {
      dimSinSubdim.set(dimension, (dimSinSubdim.get(dimension) ?? 0) + 1);
    }

    preguntasIdsActivos.add(idPregunta);
    preguntasValidas.push({
      id_pregunta: idPregunta,
      id_evaluacion: idEvaluacion,
      orden,
      dimension,
      dimension_normalizada: normalizarDimension(dimension),
      subdimension,
      pregunta: preguntaTexto,
      tipo_respuesta: tipoRespuesta,
      es_critica: esCritica,
      es_control: esControl,
      estado: "ACTIVA",
      direccion_item: direccionItem,
    });
  }

  for (const [eva, count] of evalSinOrdenDim.entries()) {
    advertencias.push(
      `${eva}: ${count} pregunta(s) tienen ORDEN y/o DIMENSION vacíos (se importarán como nulos y se mostrarán al final o bajo "Sin dimensión").`,
    );
  }
  for (const [dim, count] of dimSinSubdim.entries()) {
    advertencias.push(
      `Dimensión "${dim}": ${count} pregunta(s) tienen SUBDIMENSION vacía (advertencia no bloqueante).`,
    );
  }
  if (evalsDesconocidas.size > 0) {
    erroresBloqueantes.push(
      `Códigos de evaluación con formato inválido (se espera EVA-XXX): ${Array.from(evalsDesconocidas).join(", ")}.`,
    );
  }

  const alternativasValidas: ParsedAlternativaRow[] = [];
  const altIdsSeen = new Set<string>();
  const huerfanas: ExcelImportPreview["huerfanas"] = [];
  let inactivasOmitidasAlternativas = 0;

  const preguntaToEva = new Map<string, string>();
  for (const p of preguntasValidas) {
    preguntaToEva.set(p.id_pregunta, p.id_evaluacion);
  }

  for (let i = 0; i < rawAlternativas.length; i += 1) {
    const r = rawAlternativas[i];
    const idAlternativa = asCleanString(
      getField(r, ["ID_ALTERNATIVA", "ID ALTERNATIVA"]),
    );
    const idPregunta = asCleanString(
      getField(r, ["ID_PREGUNTA", "ID PREGUNTA"]),
    );
    if (!idAlternativa && !idPregunta) continue;

    const estadoRaw = asCleanString(getField(r, ["ESTADO"]));
    const estado = normalizarEstadoItem(estadoRaw || "ACTIVA");
    if (estado === "INACTIVA") {
      inactivasOmitidasAlternativas += 1;
      continue;
    }

    const textoAlt = asCleanString(getField(r, ["ALTERNATIVA", "OPCION"]));
    const rawPuntaje = getField(r, ["PUNTAJE", "VALOR"]);
    const puntaje = Number(rawPuntaje);

    if (!idAlternativa || !idPregunta || !textoAlt) {
      erroresBloqueantes.push(
        `Fila ${i + 2} de Alternativas: falta ID_ALTERNATIVA, ID_PREGUNTA o ALTERNATIVA.`,
      );
      continue;
    }

    if (!Number.isFinite(puntaje)) {
      erroresBloqueantes.push(
        `Fila ${i + 2} de Alternativas (${idAlternativa}): PUNTAJE no es un número válido ("${String(rawPuntaje ?? "")}").`,
      );
      continue;
    }

    // Detectar y omitir automáticamente alternativas huérfanas
    if (!preguntasIdsActivos.has(idPregunta)) {
      huerfanas.push({
        id_alternativa: idAlternativa,
        id_pregunta: idPregunta,
        alternativa: textoAlt,
        puntaje,
      });
      continue;
    }

    if (altIdsSeen.has(idAlternativa)) {
      advertencias.push(
        `ID_ALTERNATIVA duplicado "${idAlternativa}": se conservará la última aparición.`,
      );
      const prevIdx = alternativasValidas.findIndex(
        (a) => a.id_alternativa === idAlternativa,
      );
      if (prevIdx !== -1) alternativasValidas.splice(prevIdx, 1);
    }
    altIdsSeen.add(idAlternativa);

    const orden = asOptionalInt(getField(r, ["ORDEN"])) ?? 1;
    const evaCode = preguntaToEva.get(idPregunta) ?? "";
    if (
      orden === 4 &&
      puntaje === 0 &&
      /no\s+cumple/i.test(textoAlt)
    ) {
      evalConNoCumpleOrden4.set(
        evaCode,
        (evalConNoCumpleOrden4.get(evaCode) ?? 0) + 1,
      );
    }

    // LITERAL: puntaje NO se transforma ni se invierte
    alternativasValidas.push({
      id_alternativa: idAlternativa,
      id_pregunta: idPregunta,
      orden,
      alternativa: textoAlt,
      puntaje,
      estado: "ACTIVA",
    });
  }

  for (const [eva, count] of evalConNoCumpleOrden4.entries()) {
    advertencias.push(
      `${eva}: ${count} ítem(s) presentan "No Cumple = 0" en orden 4 (el motor conserva el orden Excel y permite visualizarlo 0→3 según configuración).`,
    );
  }

  if (huerfanas.length > 0) {
    const idsHuerfanos = Array.from(
      new Set(huerfanas.map((h) => h.id_pregunta)),
    );
    advertencias.push(
      `Se omitirán automáticamente ${huerfanas.length} alternativa(s) huérfana(s) sin pregunta activa en PReguntas (${idsHuerfanos.join(", ")}).`,
    );
  }

  // Verificar preguntas activas sin alternativas
  const altCountByPregunta = new Map<string, number>();
  for (const a of alternativasValidas) {
    altCountByPregunta.set(
      a.id_pregunta,
      (altCountByPregunta.get(a.id_pregunta) ?? 0) + 1,
    );
  }
  const preguntasSinAlt = preguntasValidas.filter(
    (p) => (altCountByPregunta.get(p.id_pregunta) ?? 0) === 0,
  );
  if (preguntasSinAlt.length > 0) {
    advertencias.push(
      `${preguntasSinAlt.length} pregunta(s) activa(s) no tienen alternativas vinculadas: ${preguntasSinAlt
        .slice(0, 8)
        .map((p) => p.id_pregunta)
        .join(", ")}${preguntasSinAlt.length > 8 ? "..." : ""}.`,
    );
  }

  const resumenMap = new Map<
    string,
    {
      id_evaluacion: string;
      preguntas: number;
      alternativas: number;
      criticas: number;
      control: number;
    }
  >();
  for (const p of preguntasValidas) {
    const cur = resumenMap.get(p.id_evaluacion) ?? {
      id_evaluacion: p.id_evaluacion,
      preguntas: 0,
      alternativas: 0,
      criticas: 0,
      control: 0,
    };
    cur.preguntas += 1;
    if (p.es_critica) cur.criticas += 1;
    if (p.es_control) cur.control += 1;
    resumenMap.set(p.id_evaluacion, cur);
  }
  for (const a of alternativasValidas) {
    const eva = preguntaToEva.get(a.id_pregunta);
    if (eva && resumenMap.has(eva)) {
      resumenMap.get(eva)!.alternativas += 1;
    }
  }

  return {
    preguntasValidas,
    alternativasValidas,
    inactivasOmitidasPreguntas,
    inactivasOmitidasAlternativas,
    inactivasOmitidasTotal:
      inactivasOmitidasPreguntas + inactivasOmitidasAlternativas,
    huerfanas,
    advertencias,
    erroresBloqueantes,
    resumenPorEvaluacion: Array.from(resumenMap.values()).sort((a, b) =>
      a.id_evaluacion.localeCompare(b.id_evaluacion),
    ),
  };
}
