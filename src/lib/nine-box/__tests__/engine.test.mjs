import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Resuelve imports relativos sin extensión (.ts) dentro de src/lib/nine-box/
// sin alterar tsconfig.json ni los imports estándar de Next.js.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.startsWith(".") &&
      !/\.[a-z]+$/i.test(specifier) &&
      context.parentURL &&
      context.parentURL.includes("/src/lib/nine-box/")
    ) {
      const candidateUrl = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidateUrl))) {
        return { url: pathToFileURL(fileURLToPath(candidateUrl)).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

const {
  CLAVE_KPI_EXTERNOS_EJE_X,
  CUADRANTES_NINE_BOX,
  CUADRANTES_POR_EJES,
} = await import("../constants.ts");

const {
  agruparPorCompetenciaMaestra,
  calcularBrechasContraPerfil,
  calcularEje,
  calcularNineBoxParticipante,
  compararSnapshots,
  evaluarReadiness,
  obtenerPuntajeInstrumento,
} = await import("../engine.ts");

// Fixtures de instrumentos alineados al banco real EVA-001..EVA-007
const IDS = {
  progCounter: "prog-counter-encargado",
  progEncargado: "prog-encargado-supervisor",
  cfgCounter: "cfg-counter-v1",
  cfgEncargado: "cfg-encargado-v1",
  eva001: "inst-eva-001",
  eva002: "inst-eva-002",
  eva003: "inst-eva-003",
  eva004: "inst-eva-004",
  eva005: "inst-eva-005",
  eva006: "inst-eva-006",
  eva007: "inst-eva-007",
};

function makeInstrumentosCounter({ eva002Rol = "alerta_riesgo", obligatorios = [] } = {}) {
  const ob = new Set(obligatorios);
  return [
    { instrumento_id: IDS.eva001, codigo: "EVA-001", rol_en_modelo: "eje_y", peso: null, obligatorio_para_ubicar: ob.has("EVA-001") },
    { instrumento_id: IDS.eva002, codigo: "EVA-002", rol_en_modelo: eva002Rol, peso: null, obligatorio_para_ubicar: ob.has("EVA-002") },
    { instrumento_id: IDS.eva003, codigo: "EVA-003", rol_en_modelo: "solo_brechas_pdi", peso: null, obligatorio_para_ubicar: false },
    { instrumento_id: IDS.eva004, codigo: "EVA-004", rol_en_modelo: "eje_y", peso: null, obligatorio_para_ubicar: ob.has("EVA-004") },
    { instrumento_id: IDS.eva005, codigo: "EVA-005", rol_en_modelo: "solo_brechas_pdi", peso: null, obligatorio_para_ubicar: false },
    { instrumento_id: IDS.eva006, codigo: "EVA-006", rol_en_modelo: "eje_x", peso: null, obligatorio_para_ubicar: ob.has("EVA-006") },
    { instrumento_id: IDS.eva007, codigo: "EVA-007", rol_en_modelo: "excluido", peso: null, obligatorio_para_ubicar: false },
  ];
}

function makeInstrumentosSupervisor() {
  return [
    { instrumento_id: IDS.eva001, codigo: "EVA-001", rol_en_modelo: "eje_y", peso: null, obligatorio_para_ubicar: true },
    { instrumento_id: IDS.eva002, codigo: "EVA-002", rol_en_modelo: "alerta_riesgo", peso: null, obligatorio_para_ubicar: false },
    { instrumento_id: IDS.eva003, codigo: "EVA-003", rol_en_modelo: "solo_brechas_pdi", peso: null, obligatorio_para_ubicar: false },
    { instrumento_id: IDS.eva004, codigo: "EVA-004", rol_en_modelo: "excluido", peso: null, obligatorio_para_ubicar: false },
    { instrumento_id: IDS.eva005, codigo: "EVA-005", rol_en_modelo: "solo_brechas_pdi", peso: null, obligatorio_para_ubicar: false },
    { instrumento_id: IDS.eva006, codigo: "EVA-006", rol_en_modelo: "eje_x", peso: null, obligatorio_para_ubicar: true },
    { instrumento_id: IDS.eva007, codigo: "EVA-007", rol_en_modelo: "eje_y", peso: null, obligatorio_para_ubicar: true },
  ];
}

function makeValidConfig(overrides = {}) {
  // Parámetros sintéticos exclusivos para tests (NO representan aprobación metodológica D&A)
  return {
    id: IDS.cfgCounter,
    programa_id: IDS.progCounter,
    version: 1,
    estado_definicion: "validado",
    formula_escala: "normalizado",
    tratamiento_eva002: "solo_alerta",
    incluir_control_eva001: false,
    politica_datos_faltantes: "no_ubicar",
    min_completitud_eje_pct: 60,
    pesos_eje_x: { "EVA-006": 1 },
    pesos_eje_y: { "EVA-001": 0.5, "EVA-004": 0.5 },
    cortes_eje_x: { bajo_max: 50, medio_max: 75 },
    cortes_eje_y: { bajo_max: 50, medio_max: 75 },
    reglas_readiness: null,
    reglas_brecha: null,
    ...overrides,
  };
}

describe("Motor puro Nine Box v2 (src/lib/nine-box/engine.ts)", () => {
  it("0. Catálogo canónico define los 9 cuadrantes sin duplicados", () => {
    assert.equal(CUADRANTES_NINE_BOX.length, 9);
    assert.equal(CUADRANTES_POR_EJES.alto.alto.etiqueta, "Estrella");
    assert.equal(CUADRANTES_POR_EJES.alto.bajo.etiqueta, "Enigma");
    assert.equal(CUADRANTES_POR_EJES.bajo.alto.etiqueta, "Experto Confiable");
    assert.equal(CUADRANTES_POR_EJES.bajo.bajo.etiqueta, "Bajo Desempeño");
  });

  it("1. Normalización uniforme en las 5 escalas reales (bruto vs normalizado, cero mezcla en eje)", () => {
    const casos = [
      // EVA-001 base: 25 ítems 2..4 -> 50..100; puntaje 75 -> norm 50%, bruto 75%
      { input: { instrumento_id: IDS.eva001, codigo: "EVA-001", es_lectura_riesgo: false, puntaje_obtenido: 75, min_posible: 50, max_posible: 100 }, norm: 50, bruto: 75 },
      // EVA-002: 56 ítems 1..5 -> 56..280; puntaje 112 -> riesgo norm 25%, bruto 40%
      { input: { instrumento_id: IDS.eva002, codigo: "EVA-002", es_lectura_riesgo: true, puntaje_obtenido: 112, min_posible: 56, max_posible: 280 }, norm: 25, bruto: 40 },
      // EVA-003: 14 ítems 0..2 -> 0..28; puntaje 21 -> norm 75%, bruto 75%
      { input: { instrumento_id: IDS.eva003, codigo: "EVA-003", es_lectura_riesgo: false, puntaje_obtenido: 21, min_posible: 0, max_posible: 28 }, norm: 75, bruto: 75 },
      // EVA-004: 13 ítems 0..3 -> 0..39; puntaje 26 -> norm 66.67%, bruto 66.67%
      { input: { instrumento_id: IDS.eva004, codigo: "EVA-004", es_lectura_riesgo: false, puntaje_obtenido: 26, min_posible: 0, max_posible: 39 }, norm: 66.67, bruto: 66.67 },
      // EVA-007: 8 ítems 0..3 -> 0..24; puntaje 18 -> norm 75%, bruto 75%
      { input: { instrumento_id: IDS.eva007, codigo: "EVA-007", es_lectura_riesgo: false, puntaje_obtenido: 18, min_posible: 0, max_posible: 24 }, norm: 75, bruto: 75 },
      // EVA-005: 5 ítems 1..3 -> 5..15; puntaje 10 -> norm 50%, bruto 66.67%
      { input: { instrumento_id: IDS.eva005, codigo: "EVA-005", es_lectura_riesgo: false, puntaje_obtenido: 10, min_posible: 5, max_posible: 15 }, norm: 50, bruto: 66.67 },
      // EVA-006: 4 ítems 1..3 -> 4..12; puntaje 8 -> norm 50%, bruto 66.67%
      { input: { instrumento_id: IDS.eva006, codigo: "EVA-006", es_lectura_riesgo: false, puntaje_obtenido: 8, min_posible: 4, max_posible: 12 }, norm: 50, bruto: 66.67 },
    ];

    for (const c of casos) {
      const rNorm = obtenerPuntajeInstrumento(c.input, "normalizado");
      const rBruto = obtenerPuntajeInstrumento(c.input, "bruto");
      assert.equal(rNorm.puntaje_aplicado_pct, c.norm, `${c.input.codigo} normalizado`);
      assert.equal(rBruto.puntaje_aplicado_pct, c.bruto, `${c.input.codigo} bruto`);
    }

    // Garantizar cero mezcla: si falta puntaje_normalizado_pct, NO cae a puntaje_bruto_pct
    const soloBruto = obtenerPuntajeInstrumento(
      {
        instrumento_id: IDS.eva001,
        codigo: "EVA-001",
        es_lectura_riesgo: false,
        puntaje_bruto_pct: 80,
        puntaje_normalizado_pct: null,
      },
      "normalizado",
    );
    assert.equal(soloBruto.puntaje_aplicado_pct, null);
  });

  it("2. EVA-002 literal (sin doble inversión) en los 3 modos + sin fallback silencioso", () => {
    const eva001 = { instrumento_id: IDS.eva001, codigo: "EVA-001", es_lectura_riesgo: false, puntaje_obtenido: 80, min_posible: 50, max_posible: 100 }; // norm 60%
    const eva004 = { instrumento_id: IDS.eva004, codigo: "EVA-004", es_lectura_riesgo: false, puntaje_obtenido: 31.2, min_posible: 0, max_posible: 39 }; // norm 80%
    // Riesgo literal = 20% -> favorable = 80% (NO se vuelve a invertir INVERSA)
    const eva002 = { instrumento_id: IDS.eva002, codigo: "EVA-002", es_lectura_riesgo: true, puntaje_riesgo_normalizado_pct: 20 };
    const eva006 = { instrumento_id: IDS.eva006, codigo: "EVA-006", es_lectura_riesgo: false, puntaje_obtenido: 10, min_posible: 4, max_posible: 12 }; // norm 75%

    // a) solo_alerta: Eje Y = 0.5*60 + 0.5*80 = 70
    const resAlerta = calcularNineBoxParticipante({
      programa_id: IDS.progCounter,
      colaborador_id: "col-1",
      config: makeValidConfig({ tratamiento_eva002: "solo_alerta", pesos_eje_y: { "EVA-001": 0.5, "EVA-004": 0.5, "EVA-002": 0.2 } }),
      instrumentos_config: makeInstrumentosCounter(),
      resultados: [eva001, eva002, eva004, eva006],
    });
    assert.equal(resAlerta.potencial_pct, 70);
    assert.equal(resAlerta.riesgo_barreras_pct, 20);
    assert.equal(resAlerta.barreras_favorable_pct, 80);

    // b) modificador_riesgo: NO altera el valor numérico de Y (70), solo alimenta riesgo/readiness
    const resMod = calcularNineBoxParticipante({
      programa_id: IDS.progCounter,
      colaborador_id: "col-1",
      config: makeValidConfig({ tratamiento_eva002: "modificador_riesgo", pesos_eje_y: { "EVA-001": 0.5, "EVA-004": 0.5 } }),
      instrumentos_config: makeInstrumentosCounter(),
      resultados: [eva001, eva002, eva004, eva006],
    });
    assert.equal(resMod.potencial_pct, 70);
    assert.equal(resMod.riesgo_barreras_pct, 20);

    // c) complemento_en_potencial: integra ÚNICAMENTE barreras_favorable_pct (80), NO 20
    // 0.4*60 + 0.4*80 + 0.2*80 = 24 + 32 + 16 = 72
    const resComp = calcularNineBoxParticipante({
      programa_id: IDS.progCounter,
      colaborador_id: "col-1",
      config: makeValidConfig({ tratamiento_eva002: "complemento_en_potencial", pesos_eje_y: { "EVA-001": 0.4, "EVA-004": 0.4, "EVA-002": 0.2 } }),
      instrumentos_config: makeInstrumentosCounter(),
      resultados: [eva001, eva002, eva004, eva006],
    });
    assert.equal(resComp.potencial_pct, 72);
    assert.equal(resComp.eje_y.componentes_usados.find((c) => c.clave === "EVA-002")?.usa_complemento_favorable, true);

    // d) Sin fallback silencioso cuando falta puntaje_riesgo_pct en EVA-002
    const eva002SinRiesgo = obtenerPuntajeInstrumento(
      { instrumento_id: IDS.eva002, codigo: "EVA-002", es_lectura_riesgo: true, puntaje_normalizado_pct: 99 },
      "normalizado",
    );
    assert.equal(eva002SinRiesgo.dato_riesgo_faltante, true);
    assert.equal(eva002SinRiesgo.riesgo_barreras_pct, null);
    assert.equal(eva002SinRiesgo.barreras_favorable_pct, null);
  });

  it("3. Anti-duplicación de competencias + tolerancia a dimension_normalizada=null (EVA-005) y subdimension=null (Rigidez al Cambio)", () => {
    const compLid = { id: "comp-lid", codigo: "COMP-LID", nombre: "Liderazgo", descripcion: null, categoria: "potencial", activa: true, created_at: "", updated_at: "" };
    const compTec = { id: "comp-tec", codigo: "COMP-TEC", nombre: "Conocimiento Técnico", descripcion: null, categoria: "tecnica", activa: true, created_at: "", updated_at: "" };
    const compRig = { id: "comp-rig", codigo: "COMP-RIG", nombre: "Flexibilidad al Cambio", descripcion: null, categoria: "barrera", activa: true, created_at: "", updated_at: "" };

    const mapeos = [
      // Mapeo repetido de Liderazgo entre EVA-001 y EVA-004 -> debe consolidarse UNA sola vez
      { id: "m1", competencia_id: "comp-lid", instrumento_id: IDS.eva001, dimension_normalizada: "LIDERAZGO POTENCIAL", subdimension_normalizada: null, peso_en_competencia: 0.4, rol_aporte: "eje_y", activo: true, created_at: "", updated_at: "" },
      { id: "m2", competencia_id: "comp-lid", instrumento_id: IDS.eva004, dimension_normalizada: "LIDERAZGO", subdimension_normalizada: null, peso_en_competencia: 0.6, rol_aporte: "eje_y", activo: true, created_at: "", updated_at: "" },
      // EVA-005 con dimension_normalizada = null y subdimension_normalizada = null
      { id: "m3", competencia_id: "comp-tec", instrumento_id: IDS.eva005, dimension_normalizada: null, subdimension_normalizada: null, peso_en_competencia: null, rol_aporte: "brecha_pdi", activo: true, created_at: "", updated_at: "" },
      // Rigidez al Cambio (EVA-002) con subdimension_normalizada = null
      { id: "m4", competencia_id: "comp-rig", instrumento_id: IDS.eva002, dimension_normalizada: "RIGIDEZ AL CAMBIO", subdimension_normalizada: null, peso_en_competencia: null, rol_aporte: "control_riesgo", activo: true, created_at: "", updated_at: "" },
    ];

    const resultados = [
      {
        instrumento_id: IDS.eva001,
        codigo: "EVA-001",
        es_lectura_riesgo: false,
        dimensiones: [{ dimension: "Liderazgo Potencial", subdimension: null, puntaje_normalizado_pct: 60 }],
      },
      {
        instrumento_id: IDS.eva004,
        codigo: "EVA-004",
        es_lectura_riesgo: false,
        dimensiones: [{ dimension: "Liderazgo", subdimension: null, puntaje_normalizado_pct: 90 }],
      },
      {
        instrumento_id: IDS.eva005,
        codigo: "EVA-005",
        es_lectura_riesgo: false,
        puntaje_obtenido: 11,
        min_posible: 5,
        max_posible: 15, // norm 60%
      },
      {
        instrumento_id: IDS.eva002,
        codigo: "EVA-002",
        es_lectura_riesgo: true,
        dimensiones: [{ dimension: "Rigidez al Cambio", subdimension: null, puntaje_riesgo_pct: 30 }], // favorable 70%
      },
    ];

    const agrup = agruparPorCompetenciaMaestra(resultados, mapeos, "normalizado", {
      competencias: [compLid, compTec, compRig],
    });

    assert.equal(agrup.competenciasLista.length, 3);
    // 0.4 * 60 + 0.6 * 90 = 24 + 54 = 78 (consolidada una sola vez en comp-lid)
    assert.equal(agrup.porCompetencia["comp-lid"].nivel_actual_pct, 78);
    assert.equal(agrup.porCompetencia["comp-lid"].fuentes.length, 2);
    // EVA-005 sin dimensión preservado
    assert.equal(agrup.porCompetencia["comp-tec"].nivel_actual_pct, 60);
    assert.equal(agrup.porCompetencia["comp-tec"].uso_peso_igualitario, true);
    // Rigidez al Cambio con subdimensión null convertido a sentido favorable (100 - 30 = 70)
    assert.equal(agrup.porCompetencia["comp-rig"].nivel_actual_pct, 70);
    assert.equal(agrup.porCompetencia["comp-rig"].fuentes[0].es_riesgo_invertido, true);
  });

  it("4. Separación estricta por programa: COUNTER_A_ENCARGADO ignora EVA-007 y ENCARGADO_A_SUPERVISOR ignora EVA-004", () => {
    const baseResultados = [
      { instrumento_id: IDS.eva001, codigo: "EVA-001", es_lectura_riesgo: false, puntaje_normalizado_pct: 60 },
      { instrumento_id: IDS.eva004, codigo: "EVA-004", es_lectura_riesgo: false, puntaje_normalizado_pct: 90 },
      { instrumento_id: IDS.eva006, codigo: "EVA-006", es_lectura_riesgo: false, puntaje_normalizado_pct: 80 },
      { instrumento_id: IDS.eva007, codigo: "EVA-007", es_lectura_riesgo: false, puntaje_normalizado_pct: 20 },
    ];

    const resCounter = calcularNineBoxParticipante({
      programa_id: IDS.progCounter,
      colaborador_id: "col-sep",
      config: makeValidConfig({ pesos_eje_y: { "EVA-001": 0.5, "EVA-004": 0.5, "EVA-007": 0.5 } }),
      instrumentos_config: makeInstrumentosCounter(),
      resultados: baseResultados,
    });
    assert.equal(resCounter.potencial_pct, 75); // (60 + 90) / 2; EVA-007 excluido
    assert.equal(resCounter.detalle_por_instrumento["EVA-007"], undefined);

    const resSup = calcularNineBoxParticipante({
      programa_id: IDS.progEncargado,
      colaborador_id: "col-sep",
      config: makeValidConfig({
        id: IDS.cfgEncargado,
        programa_id: IDS.progEncargado,
        pesos_eje_y: { "EVA-001": 0.5, "EVA-004": 0.5, "EVA-007": 0.5 },
      }),
      instrumentos_config: makeInstrumentosSupervisor(),
      resultados: baseResultados,
    });
    assert.equal(resSup.potencial_pct, 40); // (60 + 20) / 2; EVA-004 excluido
    assert.equal(resSup.detalle_por_instrumento["EVA-004"], undefined);
  });

  it("5. Configuración pendiente_definicion (valores null) no inventa números y devuelve razones_pendientes", () => {
    const configPendiente = {
      id: IDS.cfgCounter,
      programa_id: IDS.progCounter,
      version: 1,
      estado_definicion: "pendiente_definicion",
      formula_escala: null,
      tratamiento_eva002: null,
      incluir_control_eva001: false,
      politica_datos_faltantes: null,
      min_completitud_eje_pct: null,
      pesos_eje_x: null,
      pesos_eje_y: null,
      cortes_eje_x: null,
      cortes_eje_y: null,
      reglas_readiness: null,
      reglas_brecha: null,
    };

    const res = calcularNineBoxParticipante({
      programa_id: IDS.progCounter,
      colaborador_id: "col-pend",
      config: configPendiente,
      instrumentos_config: makeInstrumentosCounter(),
      resultados: [
        { instrumento_id: IDS.eva001, codigo: "EVA-001", es_lectura_riesgo: false, puntaje_normalizado_pct: 90 },
        { instrumento_id: IDS.eva006, codigo: "EVA-006", es_lectura_riesgo: false, puntaje_normalizado_pct: 90 },
      ],
    });

    assert.equal(res.estado_calculo, "pendiente_definicion");
    assert.equal(res.cuadrante_calculado, null);
    assert.equal(res.desempeno_pct, null);
    assert.equal(res.potencial_pct, null);
    assert.equal(res.readiness_calculado, "pendiente_definicion");
    assert.ok(res.razones_pendientes.length >= 6);
  });

  it("6. Datos faltantes bajo las 3 políticas (cero renormalización silenciosa)", () => {
    const evaluados = {
      "EVA-001": obtenerPuntajeInstrumento(
        { instrumento_id: IDS.eva001, codigo: "EVA-001", es_lectura_riesgo: false, puntaje_normalizado_pct: 80 },
        "normalizado",
      ),
    };
    const insts = makeInstrumentosCounter({ obligatorios: ["EVA-001", "EVA-004"] });

    // a) no_ubicar
    const rNoUbicar = calcularEje("eje_y", { evaluados }, makeValidConfig({ politica_datos_faltantes: "no_ubicar" }), insts);
    assert.equal(rNoUbicar.valor_pct, null);
    assert.equal(rNoUbicar.estado_completitud, "incompleto");
    assert.deepEqual(rNoUbicar.faltantes, ["EVA-004"]);
    assert.equal(rNoUbicar.renormalizado_explicito, false);

    // b) ubicar_con_bandera
    const rBandera = calcularEje("eje_y", { evaluados }, makeValidConfig({ politica_datos_faltantes: "ubicar_con_bandera" }), insts);
    assert.equal(rBandera.valor_pct, 80);
    assert.equal(rBandera.estado_completitud, "incompleto");
    assert.equal(rBandera.confianza_evidencia_pct, 50);
    assert.equal(rBandera.renormalizado_explicito, true);
    assert.ok(rBandera.banderas.length > 0);

    // c) renormalizar_si_minimo (50% < 60% -> bloqueado; 50% >= 50% -> renormalizado explícito)
    const instsOpcionales = makeInstrumentosCounter({ obligatorios: [] });
    const rMinFail = calcularEje(
      "eje_y",
      { evaluados },
      makeValidConfig({ politica_datos_faltantes: "renormalizar_si_minimo", min_completitud_eje_pct: 60 }),
      instsOpcionales,
    );
    assert.equal(rMinFail.valor_pct, null);
    assert.equal(rMinFail.estado_completitud, "incompleto");

    const rMinOk = calcularEje(
      "eje_y",
      { evaluados },
      makeValidConfig({ politica_datos_faltantes: "renormalizar_si_minimo", min_completitud_eje_pct: 50 }),
      instsOpcionales,
    );
    assert.equal(rMinOk.valor_pct, 80);
    assert.equal(rMinOk.estado_completitud, "incompleto");
    assert.equal(rMinOk.renormalizado_explicito, true);
  });

  it("7. EVA-006 sin KPIs externos emite bandera explícita y KPI 135.50% no causa NaN ni crash", () => {
    const evaluados = {
      "EVA-006": obtenerPuntajeInstrumento(
        { instrumento_id: IDS.eva006, codigo: "EVA-006", es_lectura_riesgo: false, puntaje_obtenido: 10, min_posible: 4, max_posible: 12 }, // norm 75%
        "normalizado",
      ),
    };
    const cfg = makeValidConfig({ pesos_eje_x: { "EVA-006": 0.6, [CLAVE_KPI_EXTERNOS_EJE_X]: 0.4 } });

    // Sin KPIs externos
    const sinKpi = calcularEje("eje_x", { evaluados, kpis_operativos: [] }, cfg, makeInstrumentosCounter());
    assert.equal(sinKpi.valor_pct, 75);
    assert.ok(sinKpi.banderas.includes("Basado solo en EVA-006 (sin KPIs externos)"));

    // Con sobrecumplimiento 135.50% (sin porcentaje_normalizado)
    const conSobrecump = calcularEje(
      "eje_x",
      {
        evaluados,
        kpis_operativos: [{ codigo_kpi: "cumplimiento", nombre_kpi: "Meta agencia", porcentaje_cumplimiento: 135.5, porcentaje_normalizado: null }],
      },
      cfg,
      makeInstrumentosCounter(),
    );
    assert.equal(Number.isNaN(conSobrecump.valor_pct), false);
    assert.equal(conSobrecump.valor_pct, 85); // 0.6*75 + 0.4*100 = 85
    assert.equal(conSobrecump.kpis_detalle[0].porcentaje_cumplimiento_raw, 135.5);
    assert.equal(conSobrecump.kpis_detalle[0].porcentaje_proyectado_eje, 100);
    assert.equal(conSobrecump.kpis_detalle[0].fue_topado_en_100, true);
  });

  it("8. ES_CONTROL (POT-026..POT-030 en EVA-001) excluido por defecto del Eje Y y reportado aparte", () => {
    const eva001 = {
      instrumento_id: IDS.eva001,
      codigo: "EVA-001",
      es_lectura_riesgo: false,
      puntaje_obtenido: 75, // base 25 ítems (50..100) -> norm 50%
      min_posible: 50,
      max_posible: 100,
      control_items: [
        { id_pregunta: "POT-026", puntaje: 4, min_pregunta: 2, max_pregunta: 4 },
        { id_pregunta: "POT-027", puntaje: 4, min_pregunta: 2, max_pregunta: 4 },
        { id_pregunta: "POT-028", puntaje: 4, min_pregunta: 2, max_pregunta: 4 },
        { id_pregunta: "POT-029", puntaje: 4, min_pregunta: 2, max_pregunta: 4 },
        { id_pregunta: "POT-030", puntaje: 4, min_pregunta: 2, max_pregunta: 4 },
      ], // 20/20 (norm 100%)
    };

    const excl = obtenerPuntajeInstrumento(eva001, "normalizado", { incluirControlEva001: false });
    assert.equal(excl.puntaje_aplicado_pct, 50);
    assert.equal(excl.control_resumen.tiene_control, true);
    assert.equal(excl.control_resumen.incluido_en_eje, false);
    assert.equal(excl.control_resumen.cantidad_items, 5);
    assert.equal(excl.control_resumen.porcentaje_normalizado, 100);

    const incl = obtenerPuntajeInstrumento(eva001, "normalizado", { incluirControlEva001: true });
    // (75+20 - 60) / (120 - 60) = 35 / 60 = 58.33%
    assert.equal(incl.puntaje_aplicado_pct, 58.33);
    assert.equal(incl.control_resumen.incluido_en_eje, true);
  });

  it("9. Desacoplamiento Potencial vs Readiness (alerta crítica o EVA-005 faltante bloquean ready_now)", () => {
    const reglas = {
      ready_now: { potencial_min: 80, desempeno_min: 80 },
      ready_soon: { potencial_min: 65, desempeno_min: 65 },
      ready_later: { potencial_min: 50, desempeno_min: 50 },
      min_por_instrumento_ready_now: { "EVA-005": 75 },
      alertas_criticas_bloquean_ready_now: true,
      max_riesgo_barreras_ready_now: 40,
      readiness_si_alerta_critica: "not_ready",
    };

    // Sin reglas -> pendiente_definicion
    const rPend = evaluarReadiness(
      { potencial_pct: 95, desempeno_pct: 95, riesgo_barreras_pct: 10, puntajes_por_codigo: { "EVA-005": 90 }, alertas_criticas_codigos: [], tratamiento_eva002: "modificador_riesgo" },
      null,
    );
    assert.equal(rPend.readiness, "pendiente_definicion");

    // Alto potencial con alerta crítica en EVA-003 (<=0) o EVA-006 (<=1) -> NO ready_now
    const rAlerta = evaluarReadiness(
      { potencial_pct: 95, desempeno_pct: 92, riesgo_barreras_pct: 15, puntajes_por_codigo: { "EVA-005": 90 }, alertas_criticas_codigos: ["EVA-003"], tratamiento_eva002: "modificador_riesgo" },
      reglas,
    );
    assert.equal(rAlerta.readiness, "not_ready");
    assert.equal(rAlerta.bloqueado_por_alerta, true);

    // Alto potencial con EVA-005 faltante (null) -> NO ready_now (nunca se asume aprobado)
    const rFaltante = evaluarReadiness(
      { potencial_pct: 95, desempeno_pct: 92, riesgo_barreras_pct: 15, puntajes_por_codigo: { "EVA-005": null }, alertas_criticas_codigos: [], tratamiento_eva002: "modificador_riesgo" },
      reglas,
    );
    assert.notEqual(rFaltante.readiness, "ready_now");
    assert.equal(rFaltante.bloqueado_por_faltantes, true);

    // Todo cumplido + EVA-005 >= 75 + riesgo <= 40 -> ready_now
    const rOk = evaluarReadiness(
      { potencial_pct: 90, desempeno_pct: 88, riesgo_barreras_pct: 25, puntajes_por_codigo: { "EVA-005": 80 }, alertas_criticas_codigos: [], tratamiento_eva002: "modificador_riesgo" },
      reglas,
    );
    assert.equal(rOk.readiness, "ready_now");
  });

  it("10. Brechas calculadas contra perfiles_objetivo_competencias (incluye solo_brechas_pdi y nivel_esperado_pct=null)", () => {
    const niveles = {
      "comp-eva3": { competencia_id: "comp-eva3", codigo_competencia: "COMP-COND", nombre_competencia: "Conductual", nivel_actual_pct: 55, uso_peso_igualitario: true, roles_aporte: ["brecha_pdi"], fuentes: [] },
      "comp-eva5": { competencia_id: "comp-eva5", codigo_competencia: "COMP-TEC", nombre_competencia: "Técnica", nivel_actual_pct: 80, uso_peso_igualitario: true, roles_aporte: ["brecha_pdi"], fuentes: [] },
      "comp-sin-meta": { competencia_id: "comp-sin-meta", codigo_competencia: "COMP-X", nombre_competencia: "Sin Meta", nivel_actual_pct: 70, uso_peso_igualitario: true, roles_aporte: ["informativo"], fuentes: [] },
    };
    const perfil = [
      { id: "p1", programa_id: IDS.progCounter, competencia_id: "comp-eva3", nivel_esperado_pct: 85, es_critica: true, prioridad: "alta", activo: true, created_at: "", updated_at: "" },
      { id: "p2", programa_id: IDS.progCounter, competencia_id: "comp-eva5", nivel_esperado_pct: 75, es_critica: false, prioridad: "media", activo: true, created_at: "", updated_at: "" },
      { id: "p3", programa_id: IDS.progCounter, competencia_id: "comp-sin-meta", nivel_esperado_pct: null, es_critica: false, prioridad: "baja", activo: true, created_at: "", updated_at: "" },
    ];

    // Sin reglasBrecha -> calcula delta numérico sin inventar severidad
    const sinReglas = calcularBrechasContraPerfil(niveles, perfil, null);
    assert.equal(sinReglas[0].brecha_pct, 30);
    assert.equal(sinReglas[0].severidad, "pendiente_definicion");
    assert.equal(sinReglas[2].estado, "sin_perfil_esperado");
    assert.equal(sinReglas[2].brecha_pct, null);

    // Con reglas explícitas
    const conReglas = calcularBrechasContraPerfil(niveles, perfil, {
      sin_brecha_max_pct: 0,
      moderada_max_pct: 15,
    });
    assert.equal(conReglas[0].severidad, "critica"); // 30 > 15
    assert.equal(conReglas[1].brecha_pct, -5);
    assert.equal(conReglas[1].severidad, "sin_brecha"); // -5 <= 0
    assert.equal(conReglas[2].estado, "sin_perfil_esperado");
  });

  it("11. compararSnapshots calcula deltas exactos y detecta cambio de cuadrante y Readiness", () => {
    const cmp = compararSnapshots(
      {
        ciclo_id: "ciclo-1",
        desempeno_pct: 58.25,
        potencial_pct: 64.5,
        riesgo_barreras_pct: 48.0,
        confianza_evidencia_pct: 80.0,
        cuadrante_calculado: "colaborador_clave",
        cuadrante_ajustado: null,
        readiness_calculado: "ready_later",
        readiness_ajustado: null,
      },
      {
        ciclo_id: "ciclo-2",
        desempeno_pct: 82.75,
        potencial_pct: 84.0,
        riesgo_barreras_pct: 22.5,
        confianza_evidencia_pct: 100.0,
        cuadrante_calculado: "estrella",
        cuadrante_ajustado: null,
        readiness_calculado: "ready_now",
        readiness_ajustado: null,
      },
    );

    assert.equal(cmp.delta_desempeno_pct, 24.5);
    assert.equal(cmp.delta_potencial_pct, 19.5);
    assert.equal(cmp.delta_riesgo_barreras_pct, -25.5);
    assert.equal(cmp.delta_confianza_evidencia_pct, 20);
    assert.equal(cmp.cambio_cuadrante, true);
    assert.equal(cmp.cuadrante_anterior, "colaborador_clave");
    assert.equal(cmp.cuadrante_actual, "estrella");
    assert.equal(cmp.cambio_readiness, true);
    assert.equal(cmp.readiness_anterior, "ready_later");
    assert.equal(cmp.readiness_actual, "ready_now");
    assert.equal(cmp.direccion_progreso, "mejora");
  });
});
