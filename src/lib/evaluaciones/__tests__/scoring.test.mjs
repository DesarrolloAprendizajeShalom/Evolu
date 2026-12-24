import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcularPuntajeEvaluacion,
  consolidarTalento,
  ordenarAlternativas,
} from "../scoring.ts";

const BASE_CONFIG = {
  formula: "normalizado",
  incluirControl: false,
  semaforoNormal: { verdeMin: 80, ambarMin: 60 },
  semaforoRiesgo: { verdeMax: 35, ambarMax: 60 },
  alertaCriticaPorInstrumento: {
    "EVA-003": 0,
    "EVA-004": 0,
    "EVA-006": 1,
    "EVA-007": 0,
  },
};

function buildEva001() {
  // 30 ítems: 25 base (POT-001..POT-025) + 5 ES_CONTROL (POT-026..POT-030)
  // 4 opciones situacionales con puntajes 2, 3 o 4 (rango base 50-100; total 60-120)
  const preguntas = [];
  for (let i = 1; i <= 30; i += 1) {
    const idPregunta = `POT-${String(i).padStart(3, "0")}`;
    const esControl = i >= 26;
    preguntas.push({
      idPregunta,
      idEvaluacion: "EVA-001",
      orden: i,
      dimension: esControl ? "Control de consistencia" : "Potencial de liderazgo",
      subdimension: esControl ? "Validación" : i <= 15 ? "Visión" : "Agilidad",
      pregunta: `Situación ${i}`,
      esCritica: false,
      esControl,
      estado: "ACTIVA",
      direccionItem: "N/A",
      alternativas: [
        { idAlternativa: `${idPregunta}-A`, idPregunta, orden: 1, alternativa: "Opción A", puntaje: 2, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-B`, idPregunta, orden: 2, alternativa: "Opción B", puntaje: 3, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-C`, idPregunta, orden: 3, alternativa: "Opción C", puntaje: 3, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-D`, idPregunta, orden: 4, alternativa: "Opción D", puntaje: 4, estado: "ACTIVA" },
      ],
    });
  }
  return preguntas;
}

function buildEva002() {
  // 56 ítems: 28 DIRECTA + 28 INVERSA en 4 dimensiones (14 c/u)
  // Escala 1-5 pre-codificada en sentido de riesgo/barrera (rango 56-280)
  const dims = [
    { name: "Orientación Individual", sub: "Alineamiento" },
    { name: "Reactividad Bajo Presión", sub: "Autocontrol" },
    { name: "Resistencia al Feedback", sub: "Apertura" },
    { name: "Rigidez al Cambio", sub: null }, // subdimensión vacía esperada
  ];
  const preguntas = [];
  let idx = 1;
  for (const dim of dims) {
    for (let j = 1; j <= 14; j += 1) {
      const idPregunta = `BAR-${String(idx).padStart(3, "0")}`;
      const direccion = j <= 7 ? "DIRECTA" : "INVERSA";
      // DIRECTA: Nunca=5..Siempre=1; INVERSA: Nunca=1..Siempre=5 (ya pre-codificado)
      const puntajes = direccion === "DIRECTA" ? [5, 4, 3, 2, 1] : [1, 2, 3, 4, 5];
      const labels = ["Nunca", "Rara vez", "A veces", "Frecuentemente", "Siempre"];
      preguntas.push({
        idPregunta,
        idEvaluacion: "EVA-002",
        orden: idx,
        dimension: dim.name,
        subdimension: dim.sub,
        pregunta: `Afirmación ${idx}`,
        esCritica: false,
        esControl: false,
        estado: "ACTIVA",
        direccionItem: direccion,
        alternativas: puntajes.map((puntaje, k) => ({
          idAlternativa: `${idPregunta}-${k + 1}`,
          idPregunta,
          orden: k + 1,
          alternativa: labels[k],
          puntaje,
          estado: "ACTIVA",
        })),
      });
      idx += 1;
    }
  }
  return preguntas;
}

function buildEva003() {
  // 14 ítems (todos ES_CRITICA = SI), escala 0-2 (rango 0-28)
  const preguntas = [];
  for (let i = 1; i <= 14; i += 1) {
    const idPregunta = `COM-${String(i).padStart(3, "0")}`;
    preguntas.push({
      idPregunta,
      idEvaluacion: "EVA-003",
      orden: i,
      dimension: i <= 7 ? "Disciplina operativa" : "Servicio",
      subdimension: "Hábitos",
      pregunta: `Comportamiento ${i}`,
      esCritica: true,
      esControl: false,
      estado: "ACTIVA",
      direccionItem: "N/A",
      alternativas: [
        { idAlternativa: `${idPregunta}-0`, idPregunta, orden: 1, alternativa: "No Cumple", puntaje: 0, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-1`, idPregunta, orden: 2, alternativa: "A Veces Cumple", puntaje: 1, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-2`, idPregunta, orden: 3, alternativa: "Sí Cumple", puntaje: 2, estado: "ACTIVA" },
      ],
    });
  }
  return preguntas;
}

function buildEva006() {
  // 4 ítems (2 ES_CRITICA: DES-001 y DES-003), escala 1-3 (rango 4-12)
  return [1, 2, 3, 4].map((i) => {
    const idPregunta = `DES-${String(i).padStart(3, "0")}`;
    return {
      idPregunta,
      idEvaluacion: "EVA-006",
      orden: i,
      dimension: "Desempeño actual",
      subdimension: i % 2 === 1 ? "KPIs críticos" : "Indicadores complementarios",
      pregunta: `Indicador ${i}`,
      esCritica: i === 1 || i === 3,
      esControl: false,
      estado: "ACTIVA",
      direccionItem: "N/A",
      alternativas: [
        { idAlternativa: `${idPregunta}-1`, idPregunta, orden: 1, alternativa: "Por desarrollar", puntaje: 1, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-2`, idPregunta, orden: 2, alternativa: "Cumple", puntaje: 2, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-3`, idPregunta, orden: 3, alternativa: "Destacado", puntaje: 3, estado: "ACTIVA" },
      ],
    };
  });
}

describe("Motor de calificación EVOLU (scoring.ts)", () => {
  it("EVA-001: separa ES_CONTROL (POT-026..POT-030) del puntaje base (50–100) y expone bruto vs normalizado", () => {
    const preguntas = buildEva001();
    // 25 base: todas 3 pts (= 75); 5 control: todas 4 pts (= 20)
    const respuestas = preguntas.map((p) => ({
      idPregunta: p.idPregunta,
      idAlternativa: p.esControl ? `${p.idPregunta}-D` : `${p.idPregunta}-B`,
    }));

    const resExcl = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-001" },
      preguntas,
      respuestas,
      config: { ...BASE_CONFIG, incluirControl: false },
    });

    assert.equal(resExcl.rangoRealTotal.minBase, 50);
    assert.equal(resExcl.rangoRealTotal.maxBase, 100);
    assert.equal(resExcl.rangoRealTotal.minConControl, 60);
    assert.equal(resExcl.rangoRealTotal.maxConControl, 120);
    assert.equal(resExcl.itemsPrincipalesTotal, 25);
    assert.equal(resExcl.puntajeObtenido, 75);
    assert.equal(resExcl.minPosible, 50);
    assert.equal(resExcl.maxPosible, 100);
    assert.equal(resExcl.porcentajeBruto, 75);
    assert.equal(resExcl.porcentajeNormalizado, 50); // (75-50)/(100-50)
    assert.equal(resExcl.porcentajeAplicado, 50);
    assert.equal(resExcl.semaforo, "rojo");
    assert.equal(resExcl.control.itemsTotal, 5);
    assert.equal(resExcl.control.puntajeObtenido, 20);
    assert.equal(resExcl.control.incluidoEnPuntajePrincipal, false);

    // Con incluirControl = true y fórmula bruto
    const resIncl = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-001" },
      preguntas,
      respuestas,
      config: { ...BASE_CONFIG, formula: "bruto", incluirControl: true },
    });

    assert.equal(resIncl.itemsPrincipalesTotal, 30);
    assert.equal(resIncl.puntajeObtenido, 95);
    assert.equal(resIncl.minPosible, 60);
    assert.equal(resIncl.maxPosible, 120);
    assert.equal(resIncl.porcentajeBruto, 79.17);
    assert.equal(resIncl.porcentajeNormalizado, 58.33);
    assert.equal(resIncl.porcentajeAplicado, 79.17);
    assert.equal(resIncl.semaforo, "ambar");
  });

  it("EVA-002: suma puntajes LITERALES sin re-invertir INVERSA y aplica semáforo inverso de riesgo", () => {
    const preguntas = buildEva002();
    // Elegir la alternativa de puntaje=1 (menor riesgo) en TODOS los 56 ítems:
    // - en DIRECTA (5,4,3,2,1): "Siempre" (orden 5, puntaje 1)
    // - en INVERSA (1,2,3,4,5): "Nunca" (orden 1, puntaje 1)
    // Si el motor re-invirtiera INVERSA con (6-v), los 28 ítems INVERSA subirían a 5 -> total 168 (incorrecto).
    const respuestasBajoRiesgo = preguntas.map((p) => {
      const opt1 = p.alternativas.find((a) => a.puntaje === 1);
      return { idPregunta: p.idPregunta, idAlternativa: opt1.idAlternativa };
    });

    const resBajo = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-002", esLecturaRiesgo: true },
      preguntas,
      respuestas: respuestasBajoRiesgo,
      config: BASE_CONFIG,
    });

    assert.equal(resBajo.minPosible, 56);
    assert.equal(resBajo.maxPosible, 280);
    assert.equal(resBajo.puntajeObtenido, 56);
    assert.equal(resBajo.porcentajeNormalizado, 0);
    assert.equal(resBajo.porcentajeRiesgo, 0);
    assert.equal(resBajo.porcentajeFavorable, 100);
    assert.equal(resBajo.semaforo, "verde");
    assert.equal(resBajo.porDimension.length, 4);
    assert.equal(resBajo.porSubdimension.length, 3); // Rigidez al Cambio tiene subdimensión vacía

    // Riesgo alto: todos puntaje 5 -> 280 pts => riesgo 100%, favorable 0%, semáforo rojo
    const respuestasAltoRiesgo = preguntas.map((p) => {
      const opt5 = p.alternativas.find((a) => a.puntaje === 5);
      return { idPregunta: p.idPregunta, idAlternativa: opt5.idAlternativa };
    });

    const resAlto = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-002", esLecturaRiesgo: true },
      preguntas,
      respuestas: respuestasAltoRiesgo,
      config: BASE_CONFIG,
    });

    assert.equal(resAlto.puntajeObtenido, 280);
    assert.equal(resAlto.porcentajeRiesgo, 100);
    assert.equal(resAlto.porcentajeFavorable, 0);
    assert.equal(resAlto.semaforo, "rojo");
  });

  it("EVA-003: rango 0–28 con alerta crítica estricta cuando puntaje <= 0 (sin falsos positivos en 1)", () => {
    const preguntas = buildEva003();
    // 13 ítems con puntaje 2, 1 ítem (COM-005) con puntaje 1 -> NO alerta
    const respuestasSinAlerta = preguntas.map((p) => ({
      idPregunta: p.idPregunta,
      idAlternativa: p.idPregunta === "COM-005" ? `${p.idPregunta}-1` : `${p.idPregunta}-2`,
    }));

    const resOk = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-003", alertaCriticaUmbral: 0 },
      preguntas,
      respuestas: respuestasSinAlerta,
      config: BASE_CONFIG,
    });

    assert.equal(resOk.minPosible, 0);
    assert.equal(resOk.maxPosible, 28);
    assert.equal(resOk.puntajeObtenido, 27);
    assert.equal(resOk.porcentajeBruto, 96.43);
    assert.equal(resOk.porcentajeNormalizado, 96.43);
    assert.equal(resOk.tieneAlertaCritica, false);
    assert.equal(resOk.itemsEnAlerta.length, 0);
    assert.equal(resOk.semaforo, "verde");

    // Ahora COM-005 con puntaje 0 -> SÍ dispara alerta crítica
    const respuestasConAlerta = preguntas.map((p) => ({
      idPregunta: p.idPregunta,
      idAlternativa: p.idPregunta === "COM-005" ? `${p.idPregunta}-0` : `${p.idPregunta}-2`,
    }));

    const resAlerta = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-003", alertaCriticaUmbral: 0 },
      preguntas,
      respuestas: respuestasConAlerta,
      config: BASE_CONFIG,
    });

    assert.equal(resAlerta.tieneAlertaCritica, true);
    assert.equal(resAlerta.itemsEnAlerta.length, 1);
    assert.equal(resAlerta.itemsEnAlerta[0].idPregunta, "COM-005");
    assert.equal(resAlerta.itemsEnAlerta[0].puntaje, 0);
  });

  it("EVA-006: rango 4–12 con alerta crítica <= 1 únicamente en ítems críticos (DES-001, DES-003)", () => {
    const preguntas = buildEva006();
    // DES-001=3, DES-002=1 (NO crítico), DES-003=3, DES-004=3 => total 10/12
    const respuestasNoCrit = [
      { idPregunta: "DES-001", idAlternativa: "DES-001-3" },
      { idPregunta: "DES-002", idAlternativa: "DES-002-1" },
      { idPregunta: "DES-003", idAlternativa: "DES-003-3" },
      { idPregunta: "DES-004", idAlternativa: "DES-004-3" },
    ];

    const resNorm = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-006", alertaCriticaUmbral: 1 },
      preguntas,
      respuestas: respuestasNoCrit,
      config: BASE_CONFIG,
    });

    assert.equal(resNorm.minPosible, 4);
    assert.equal(resNorm.maxPosible, 12);
    assert.equal(resNorm.puntajeObtenido, 10);
    assert.equal(resNorm.porcentajeBruto, 83.33);
    assert.equal(resNorm.porcentajeNormalizado, 75); // (10-4)/(12-4)
    assert.equal(resNorm.porcentajeAplicado, 75);
    assert.equal(resNorm.tieneAlertaCritica, false);
    assert.equal(resNorm.semaforo, "ambar");

    // DES-001=1 (crítico) => alerta crítica + fórmula bruto
    const respuestasCrit = [
      { idPregunta: "DES-001", idAlternativa: "DES-001-1" },
      { idPregunta: "DES-002", idAlternativa: "DES-002-3" },
      { idPregunta: "DES-003", idAlternativa: "DES-003-2" },
      { idPregunta: "DES-004", idAlternativa: "DES-004-3" },
    ];

    const resCrit = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-006", alertaCriticaUmbral: 1 },
      preguntas,
      respuestas: respuestasCrit,
      config: { ...BASE_CONFIG, formula: "bruto" },
    });

    assert.equal(resCrit.puntajeObtenido, 9);
    assert.equal(resCrit.porcentajeBruto, 75);
    assert.equal(resCrit.porcentajeNormalizado, 62.5);
    assert.equal(resCrit.tieneAlertaCritica, true);
    assert.deepEqual(
      resCrit.itemsEnAlerta.map((x) => x.idPregunta),
      ["DES-001"],
    );
  });

  it("Orden visual de rúbrica (EVA-004/EVA-007): No Cumple=0 en orden 4 se reordena 0→3 o según orden Excel", () => {
    const alts = [
      { orden: 1, puntaje: 1, alternativa: "Básico" },
      { orden: 2, puntaje: 2, alternativa: "Óptimo" },
      { orden: 3, puntaje: 3, alternativa: "Trascendente" },
      { orden: 4, puntaje: 0, alternativa: "No Cumple" },
    ];

    assert.deepEqual(
      ordenarAlternativas(alts, "puntaje_asc").map((a) => a.puntaje),
      [0, 1, 2, 3],
    );
    assert.deepEqual(
      ordenarAlternativas(alts, "orden_excel").map((a) => a.orden),
      [1, 2, 3, 4],
    );
  });

  it("Consolidación Nine Box / Readiness / Brecha respeta pesos y umbrales configurables", () => {
    const consol = consolidarTalento({
      puntajesPorCodigo: {
        "EVA-001": 85,
        "EVA-003": 90,
        "EVA-004": 82,
        "EVA-005": 80,
        "EVA-006": 88,
      },
      riesgoBarrerasPct: 20,
      pesos: {
        potencial: { "EVA-001": 0.4, "EVA-004": 0.4, "EVA-003": 0.2 },
        desempeno: { "EVA-006": 0.7, "EVA-005": 0.3 },
      },
      cortesNineBox: {
        potencial: { bajo_max: 59.99, medio_max: 79.99 },
        desempeno: { bajo_max: 59.99, medio_max: 79.99 },
      },
      umbralesReadiness: {
        ready_now: { potencial_min: 80, desempeno_min: 80, eva_005_min: 75 },
        ready_soon: { potencial_min: 70, desempeno_min: 70 },
        ready_later: { potencial_min: 60, desempeno_min: 60 },
      },
      umbralesBrecha: { sin_brecha_min: 80, moderada_min: 60 },
    });

    assert.equal(consol.potencialPct, 84.8);
    assert.equal(consol.desempenoPct, 85.6);
    assert.equal(consol.riesgoBarrerasPct, 20);
    assert.equal(consol.cuadranteNineBox, "Estrella");
    assert.equal(consol.readiness, "ready_now");
    assert.equal(consol.brecha, "sin_brecha");
  });
});
