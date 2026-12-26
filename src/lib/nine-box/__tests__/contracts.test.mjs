import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Resuelve imports relativos sin extensión (.ts) dentro de src/lib/
// sin alterar tsconfig.json ni package.json.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.startsWith(".") &&
      !/\.[a-z]+$/i.test(specifier) &&
      context.parentURL &&
      context.parentURL.includes("/src/lib/")
    ) {
      const candidateUrl = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidateUrl))) {
        return {
          url: pathToFileURL(fileURLToPath(candidateUrl)).href,
          shortCircuit: true,
        };
      }
    }
    return nextResolve(specifier, context);
  },
});

const { calcularPuntajeEvaluacion } = await import(
  "../../evaluaciones/scoring.ts"
);
const {
  buildSubmitEvalResponseForRole,
  construirResumenScoring,
  extractControlResumen,
} = await import("../../evaluaciones/types.ts");
const { mapearAsignacionAResultadoInput } = await import("../mapping.ts");
const { calcularNineBoxParticipante } = await import("../engine.ts");

const BASE_SCORING_CONFIG = {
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

function makeAsigFromScoring(instrumentoId, result) {
  return {
    instrumento_id: instrumentoId,
    puntaje_bruto_obtenido: result.puntajeObtenido,
    min_posible: result.minPosible,
    max_posible: result.maxPosible,
    puntaje_bruto_pct: result.porcentajeBruto,
    puntaje_normalizado_pct: result.porcentajeNormalizado,
    puntaje_riesgo_pct: result.porcentajeRiesgo,
    puntaje_favorable_pct: result.porcentajeFavorable,
    tiene_alerta_critica: result.tieneAlertaCritica,
    resumen_scoring: construirResumenScoring(result),
  };
}

function buildEva001() {
  const preguntas = [];
  for (let i = 1; i <= 5; i += 1) {
    const idPregunta = `POT-00${i}`;
    preguntas.push({
      idPregunta,
      idEvaluacion: "EVA-001",
      orden: i,
      dimension: "Adaptabilidad",
      dimensionNormalizada: "ADAPTABILIDAD",
      subdimension: "Flexibilidad",
      pregunta: `Potencial ${i}`,
      esCritica: false,
      esControl: false,
      estado: "ACTIVA",
      direccionItem: "N/A",
      alternativas: [
        { idAlternativa: `${idPregunta}-2`, idPregunta, orden: 1, alternativa: "2", puntaje: 2, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-3`, idPregunta, orden: 2, alternativa: "3", puntaje: 3, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-4`, idPregunta, orden: 3, alternativa: "4", puntaje: 4, estado: "ACTIVA" },
      ],
    });
  }
  for (let i = 26; i <= 30; i += 1) {
    const idPregunta = `POT-0${i}`;
    preguntas.push({
      idPregunta,
      idEvaluacion: "EVA-001",
      orden: i,
      dimension: "Control",
      dimensionNormalizada: "CONTROL",
      subdimension: "Consistencia",
      pregunta: `Control ${i}`,
      esCritica: false,
      esControl: true,
      estado: "ACTIVA",
      direccionItem: "N/A",
      alternativas: [
        { idAlternativa: `${idPregunta}-2`, idPregunta, orden: 1, alternativa: "2", puntaje: 2, estado: "ACTIVA" },
        { idAlternativa: `${idPregunta}-4`, idPregunta, orden: 2, alternativa: "4", puntaje: 4, estado: "ACTIVA" },
      ],
    });
  }
  return preguntas;
}

describe("Contratos integrados scoring.ts -> mapping.ts -> engine.ts / UI", () => {
  it("1. Pipeline real completo alimenta detalle_por_competencia, brechas, control_items, alertas y riesgo EVA-002", () => {
    const eva001Preguntas = buildEva001();
    const res001 = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-001", nombre: "Potencial", esLecturaRiesgo: false },
      preguntas: eva001Preguntas,
      respuestas: eva001Preguntas.map((p) => ({
        idPregunta: p.idPregunta,
        idAlternativa: p.esControl ? `${p.idPregunta}-4` : `${p.idPregunta}-3`,
      })),
      config: BASE_SCORING_CONFIG,
    });

    // EVA-002: 2 ítems (1 DIRECTA + 1 INVERSA) ya pre-codificados como riesgo
    const eva002Preguntas = [
      {
        idPregunta: "BAR-001",
        idEvaluacion: "EVA-002",
        orden: 1,
        dimension: "Rigidez al Cambio",
        dimensionNormalizada: "RIGIDEZ AL CAMBIO",
        subdimension: null,
        pregunta: "Barrera directa",
        esCritica: false,
        esControl: false,
        estado: "ACTIVA",
        direccionItem: "DIRECTA",
        alternativas: [
          { idAlternativa: "BAR-001-1", idPregunta: "BAR-001", orden: 1, alternativa: "Nunca", puntaje: 5, estado: "ACTIVA" },
          { idAlternativa: "BAR-001-5", idPregunta: "BAR-001", orden: 2, alternativa: "Siempre", puntaje: 1, estado: "ACTIVA" },
        ],
      },
      {
        idPregunta: "BAR-002",
        idEvaluacion: "EVA-002",
        orden: 2,
        dimension: "Rigidez al Cambio",
        dimensionNormalizada: "RIGIDEZ AL CAMBIO",
        subdimension: null,
        pregunta: "Barrera inversa",
        esCritica: false,
        esControl: false,
        estado: "ACTIVA",
        direccionItem: "INVERSA",
        alternativas: [
          { idAlternativa: "BAR-002-1", idPregunta: "BAR-002", orden: 1, alternativa: "Nunca", puntaje: 1, estado: "ACTIVA" },
          { idAlternativa: "BAR-002-5", idPregunta: "BAR-002", orden: 2, alternativa: "Siempre", puntaje: 5, estado: "ACTIVA" },
        ],
      },
    ];
    // Elegimos 1 y 1 -> puntaje 2/min=2, max=10 -> riesgo normalizado 0%, bruto 20%
    const res002 = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-002", nombre: "Barreras", esLecturaRiesgo: true },
      preguntas: eva002Preguntas,
      respuestas: [
        { idPregunta: "BAR-001", idAlternativa: "BAR-001-5" }, // puntaje 1
        { idPregunta: "BAR-002", idAlternativa: "BAR-002-1" }, // puntaje 1 (sin re-invertir)
      ],
      config: BASE_SCORING_CONFIG,
    });

    // EVA-003: dos subdimensiones bajo ADAPTABILIDAD PRESION + 1 alerta crítica (<= 0)
    const eva003Preguntas = [
      {
        idPregunta: "COM-001",
        idEvaluacion: "EVA-003",
        orden: 1,
        dimension: "Adaptabilidad Presión",
        dimensionNormalizada: "ADAPTABILIDAD PRESION",
        subdimension: "Respuesta ante imprevistos",
        pregunta: "Imprevistos",
        esCritica: true,
        esControl: false,
        estado: "ACTIVA",
        direccionItem: "N/A",
        alternativas: [
          { idAlternativa: "COM-001-0", idPregunta: "COM-001", orden: 1, alternativa: "No", puntaje: 0, estado: "ACTIVA" },
          { idAlternativa: "COM-001-2", idPregunta: "COM-001", orden: 2, alternativa: "Sí", puntaje: 2, estado: "ACTIVA" },
        ],
      },
      {
        idPregunta: "COM-002",
        idEvaluacion: "EVA-003",
        orden: 2,
        dimension: "Adaptabilidad Presión",
        dimensionNormalizada: "ADAPTABILIDAD PRESION",
        subdimension: "Manejo de carga",
        pregunta: "Carga",
        esCritica: true,
        esControl: false,
        estado: "ACTIVA",
        direccionItem: "N/A",
        alternativas: [
          { idAlternativa: "COM-002-0", idPregunta: "COM-002", orden: 1, alternativa: "No", puntaje: 0, estado: "ACTIVA" },
          { idAlternativa: "COM-002-2", idPregunta: "COM-002", orden: 2, alternativa: "Sí", puntaje: 2, estado: "ACTIVA" },
        ],
      },
    ];
    const res003 = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-003", nombre: "Comportamientos", esLecturaRiesgo: false },
      preguntas: eva003Preguntas,
      respuestas: [
        { idPregunta: "COM-001", idAlternativa: "COM-001-2" }, // 100%
        { idPregunta: "COM-002", idAlternativa: "COM-002-0" }, // 0% -> alerta crítica
      ],
      config: BASE_SCORING_CONFIG,
    });

    // EVA-004: Competencias
    const eva004Preguntas = [
      {
        idPregunta: "ENT-001",
        idEvaluacion: "EVA-004",
        orden: 1,
        dimension: "Liderazgo",
        dimensionNormalizada: "LIDERAZGO",
        subdimension: null,
        pregunta: "Liderazgo de agencia",
        esCritica: false,
        esControl: false,
        estado: "ACTIVA",
        direccionItem: "N/A",
        alternativas: [
          { idAlternativa: "ENT-001-0", idPregunta: "ENT-001", orden: 1, alternativa: "No Cumple", puntaje: 0, estado: "ACTIVA" },
          { idAlternativa: "ENT-001-3", idPregunta: "ENT-001", orden: 2, alternativa: "Trascendente", puntaje: 3, estado: "ACTIVA" },
        ],
      },
    ];
    const res004 = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-004", nombre: "Competencias EA", esLecturaRiesgo: false },
      preguntas: eva004Preguntas,
      respuestas: [{ idPregunta: "ENT-001", idAlternativa: "ENT-001-3" }],
      config: BASE_SCORING_CONFIG,
    });

    // EVA-005: dimension y subdimension NULL
    const eva005Preguntas = [
      {
        idPregunta: "CON-001",
        idEvaluacion: "EVA-005",
        orden: null,
        dimension: null,
        dimensionNormalizada: null,
        subdimension: null,
        pregunta: "Dominio operativo",
        esCritica: false,
        esControl: false,
        estado: "ACTIVA",
        direccionItem: "N/A",
        alternativas: [
          { idAlternativa: "CON-001-1", idPregunta: "CON-001", orden: 1, alternativa: "Bajo", puntaje: 1, estado: "ACTIVA" },
          { idAlternativa: "CON-001-3", idPregunta: "CON-001", orden: 2, alternativa: "Alto", puntaje: 3, estado: "ACTIVA" },
        ],
      },
    ];
    const res005 = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-005", nombre: "Conocimientos", esLecturaRiesgo: false },
      preguntas: eva005Preguntas,
      respuestas: [{ idPregunta: "CON-001", idAlternativa: "CON-001-3" }],
      config: BASE_SCORING_CONFIG,
    });

    // EVA-006: Desempeño con alerta crítica (<= 1)
    const eva006Preguntas = [
      {
        idPregunta: "DES-001",
        idEvaluacion: "EVA-006",
        orden: 1,
        dimension: "Cumplimiento",
        dimensionNormalizada: "CUMPLIMIENTO",
        subdimension: null,
        pregunta: "Resultados",
        esCritica: true,
        esControl: false,
        estado: "ACTIVA",
        direccionItem: "N/A",
        alternativas: [
          { idAlternativa: "DES-001-1", idPregunta: "DES-001", orden: 1, alternativa: "Bajo", puntaje: 1, estado: "ACTIVA" },
          { idAlternativa: "DES-001-3", idPregunta: "DES-001", orden: 2, alternativa: "Alto", puntaje: 3, estado: "ACTIVA" },
        ],
      },
    ];
    const res006 = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-006", nombre: "Desempeño", esLecturaRiesgo: false },
      preguntas: eva006Preguntas,
      respuestas: [{ idPregunta: "DES-001", idAlternativa: "DES-001-1" }],
      config: BASE_SCORING_CONFIG,
    });

    const resultados = [
      mapearAsignacionAResultadoInput(makeAsigFromScoring("id-001", res001), { codigo: "EVA-001", es_lectura_riesgo: false }),
      mapearAsignacionAResultadoInput(makeAsigFromScoring("id-002", res002), { codigo: "EVA-002", es_lectura_riesgo: true }),
      mapearAsignacionAResultadoInput(makeAsigFromScoring("id-003", res003), { codigo: "EVA-003", es_lectura_riesgo: false }),
      mapearAsignacionAResultadoInput(makeAsigFromScoring("id-004", res004), { codigo: "EVA-004", es_lectura_riesgo: false }),
      mapearAsignacionAResultadoInput(makeAsigFromScoring("id-005", res005), { codigo: "EVA-005", es_lectura_riesgo: false }),
      mapearAsignacionAResultadoInput(makeAsigFromScoring("id-006", res006), { codigo: "EVA-006", es_lectura_riesgo: false }),
    ];

    const competencias = [
      { id: "c-adap", codigo: "ADAPTABILIDAD_CAMBIO", nombre: "Adaptabilidad al Cambio", descripcion: null, categoria: "potencial", activa: true, created_at: "", updated_at: "" },
      { id: "c-pres", codigo: "TOLERANCIA_PRESION", nombre: "Tolerancia a la Presión", descripcion: null, categoria: "potencial", activa: true, created_at: "", updated_at: "" },
      { id: "c-lid", codigo: "LIDERAZGO_GESTION", nombre: "Liderazgo y Gestión", descripcion: null, categoria: "potencial", activa: true, created_at: "", updated_at: "" },
      { id: "c-con", codigo: "CONOCIMIENTO_OPERATIVO", nombre: "Conocimiento Operativo", descripcion: null, categoria: "tecnica", activa: true, created_at: "", updated_at: "" },
      { id: "c-bar", codigo: "BAR_RIGIDEZ_CAMBIO", nombre: "Rigidez al Cambio", descripcion: null, categoria: "barrera", activa: true, created_at: "", updated_at: "" },
    ];

    const mapeos = [
      { id: "m1", competencia_id: "c-adap", instrumento_id: "id-001", dimension_normalizada: "ADAPTABILIDAD", subdimension_normalizada: null, peso_en_competencia: null, rol_aporte: "eje_y", activo: true, created_at: "", updated_at: "" },
      { id: "m2", competencia_id: "c-adap", instrumento_id: "id-003", dimension_normalizada: "ADAPTABILIDAD PRESION", subdimension_normalizada: "RESPUESTA ANTE IMPREVISTOS", peso_en_competencia: null, rol_aporte: "solo_brechas_pdi", activo: true, created_at: "", updated_at: "" },
      { id: "m3", competencia_id: "c-pres", instrumento_id: "id-003", dimension_normalizada: "ADAPTABILIDAD PRESION", subdimension_normalizada: "MANEJO DE CARGA", peso_en_competencia: null, rol_aporte: "solo_brechas_pdi", activo: true, created_at: "", updated_at: "" },
      { id: "m4", competencia_id: "c-lid", instrumento_id: "id-004", dimension_normalizada: "LIDERAZGO", subdimension_normalizada: null, peso_en_competencia: null, rol_aporte: "eje_y", activo: true, created_at: "", updated_at: "" },
      { id: "m5", competencia_id: "c-con", instrumento_id: "id-005", dimension_normalizada: null, subdimension_normalizada: null, peso_en_competencia: null, rol_aporte: "solo_brechas_pdi", activo: true, created_at: "", updated_at: "" },
      { id: "m6", competencia_id: "c-bar", instrumento_id: "id-002", dimension_normalizada: "RIGIDEZ AL CAMBIO", subdimension_normalizada: null, peso_en_competencia: null, rol_aporte: "alerta_riesgo", activo: true, created_at: "", updated_at: "" },
    ];

    const perfil = [
      { id: "p1", programa_id: "prog-1", competencia_id: "c-adap", nivel_esperado_pct: 75, criticidad: "alta", activo: true, created_at: "", updated_at: "" },
      { id: "p2", programa_id: "prog-1", competencia_id: "c-pres", nivel_esperado_pct: 70, criticidad: "media", activo: true, created_at: "", updated_at: "" },
      { id: "p3", programa_id: "prog-1", competencia_id: "c-con", nivel_esperado_pct: 70, criticidad: "alta", activo: true, created_at: "", updated_at: "" },
    ];

    // EVA-001 mapeado debe exponer 5 control_items y NO mezclarlos en el puntaje principal
    assert.equal(resultados[0].control_items.length, 5);
    assert.equal(resultados[0].puntaje_normalizado_pct, 50);

    // EVA-002 riesgo literal (0% norm / 20% bruto) sin re-invertir
    assert.equal(resultados[1].puntaje_riesgo_normalizado_pct, 0);
    assert.equal(resultados[1].puntaje_riesgo_bruto_pct, 20);
    assert.equal(resultados[1].puntaje_favorable_pct, 100);

    // EVA-003 debe mapear sus 2 subdimensiones (NO duplicar con porDimension)
    assert.equal(resultados[2].dimensiones.length, 2);
    assert.equal(resultados[2].items_en_alerta.length, 1);

    // EVA-005 debe normalizar SIN DIMENSION -> null
    assert.equal(resultados[4].dimensiones.length, 1);
    assert.equal(resultados[4].dimensiones[0].dimension_normalizada, null);
    assert.equal(resultados[4].dimensiones[0].subdimension_normalizada, null);

    // EVA-006 alerta crítica
    assert.equal(resultados[5].items_en_alerta.length, 1);

    const out = calcularNineBoxParticipante({
      programa_id: "prog-1",
      colaborador_id: "colab-1",
      config: {
        id: "cfg-test",
        programa_id: "prog-1",
        version: 1,
        estado_definicion: "validado",
        formula_escala: "normalizado",
        tratamiento_eva002: "solo_alerta",
        incluir_control_eva001: false,
        politica_datos_faltantes: "no_ubicar",
        min_completitud_eje_pct: 60,
        pesos_eje_x: { "EVA-006": 1 },
        pesos_eje_y: { "EVA-001": 0.4, "EVA-004": 0.6 },
        cortes_eje_x: { bajo_max: 49, medio_max: 74 },
        cortes_eje_y: { bajo_max: 49, medio_max: 74 },
        reglas_readiness: {
          alertas_criticas_bloquean_ready_now: true,
          ready_now: { potencial_min: 75, desempeno_min: 75 },
          ready_soon: { potencial_min: 60, desempeno_min: 60 },
          ready_later: { potencial_min: 45, desempeno_min: 45 },
        },
        reglas_brecha: { sin_brecha_max: 5, moderada_max: 20 },
      },
      instrumentos_config: [
        { instrumento_id: "id-001", codigo: "EVA-001", rol_en_modelo: "eje_y", peso: 0.4, obligatorio_para_ubicar: true },
        { instrumento_id: "id-002", codigo: "EVA-002", rol_en_modelo: "alerta_riesgo", peso: null, obligatorio_para_ubicar: false },
        { instrumento_id: "id-003", codigo: "EVA-003", rol_en_modelo: "solo_brechas_pdi", peso: null, obligatorio_para_ubicar: false },
        { instrumento_id: "id-004", codigo: "EVA-004", rol_en_modelo: "eje_y", peso: 0.6, obligatorio_para_ubicar: true },
        { instrumento_id: "id-005", codigo: "EVA-005", rol_en_modelo: "solo_brechas_pdi", peso: null, obligatorio_para_ubicar: false },
        { instrumento_id: "id-006", codigo: "EVA-006", rol_en_modelo: "eje_x", peso: 1, obligatorio_para_ubicar: true },
      ],
      resultados,
      competencias_maestras: competencias,
      mapeos_competencias: mapeos,
      perfil_objetivo: perfil,
    });

    assert.equal(out.estado_calculo, "calculado");
    assert.equal(out.riesgo_barreras_pct, 0);
    assert.equal(out.barreras_favorable_pct, 100);
    assert.equal(out.potencial_pct, 80); // 50 * 0.4 + 100 * 0.6
    assert.equal(out.desempeno_pct, 0);
    assert.ok(out.detalle_por_competencia["c-con"]);
    assert.equal(out.detalle_por_competencia["c-con"].nivel_actual_pct, 100);
    assert.equal(out.detalle_por_competencia["c-pres"].nivel_actual_pct, 0);
    assert.equal(out.detalle_por_competencia["c-adap"].nivel_actual_pct, 75); // avg(50, 100)
    assert.ok(out.brechas_competencias.length >= 3);
    assert.ok(out.control_eva001);
    assert.equal(out.control_eva001.tiene_control, true);
    assert.equal(out.control_eva001.incluido_en_eje, false);
    assert.equal(out.control_eva001.cantidad_items, 5);
    assert.equal(out.detalle_por_instrumento["EVA-003"].tiene_alerta_critica, true);
    assert.equal(out.detalle_por_instrumento["EVA-006"].tiene_alerta_critica, true);
    assert.equal(out.readiness_detalle.bloqueado_por_alerta, true);
  });

  it("2. extractControlResumen lee resumen_scoring.control (no el legacy controlResumen)", () => {
    const eva001Preguntas = buildEva001();
    const res001 = calcularPuntajeEvaluacion({
      instrumento: { codigo: "EVA-001", nombre: "Potencial", esLecturaRiesgo: false },
      preguntas: eva001Preguntas,
      respuestas: eva001Preguntas.map((p) => ({
        idPregunta: p.idPregunta,
        idAlternativa: p.esControl ? `${p.idPregunta}-4` : `${p.idPregunta}-3`,
      })),
      config: BASE_SCORING_CONFIG,
    });

    const resumen = construirResumenScoring(res001);
    const extracted = extractControlResumen(resumen);
    assert.ok(extracted);
    assert.equal(extracted.itemsTotal, 5);
    assert.equal(extracted.itemsRespondidos, 5);
    assert.equal(extracted.puntajeObtenido, 20);
    assert.equal(extracted.incluidoEnPuntajePrincipal, false);

    // Confirmar que la clave incorrecta legacy controlResumen devuelve null
    assert.equal(
      extractControlResumen({ controlResumen: { itemsTotal: 5 } }),
      null,
    );
  });

  it("3. buildSubmitEvalResponseForRole nunca filtra puntajeAplicado a postulante", () => {
    const postResp = buildSubmitEvalResponseForRole({
      rol: "postulante",
      instrumentoCodigo: "EVA-001",
      porcentajeAplicado: 82.5,
    });
    assert.equal("puntajeAplicado" in postResp, false);
    assert.equal(postResp.puntajeAplicado, undefined);
    assert.equal(postResp.message.includes("82.5"), false);

    for (const rol of ["evaluador", "desarrollador", "admin"]) {
      const resp = buildSubmitEvalResponseForRole({
        rol,
        instrumentoCodigo: "EVA-003",
        porcentajeAplicado: 75,
      });
      assert.equal(resp.puntajeAplicado, 75);
      assert.equal(resp.message.includes("75%"), true);
    }
  });
});
