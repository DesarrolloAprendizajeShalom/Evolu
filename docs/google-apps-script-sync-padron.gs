/**
 * ============================================================================
 * EVOLU - Sincronización de Planilla RR. HH. desde Google Sheets (~21,000 filas)
 * ============================================================================
 *
 * INSTRUCCIONES RÁPIDAS (COMPATIBLE CON OTROS SCRIPTS EN EL MISMO SHEET):
 * 1. Abre tu Google Sheet maestro de planilla -> Extensiones -> Apps Script.
 * 2. En "Archivos" (+ -> Secuencia de comandos), crea un archivo llamado `EvoluSync`
 *    y pega este código (NO borres ni mezcles tu script actual).
 * 3. Ve a Configuración del proyecto (ícono de engranaje) -> Propiedades del script
 *    y agrega:
 *      - EVOLU_SYNC_URL     = https://evolu-shalom.vercel.app/api/sync/padron
 *      - EVOLU_SYNC_SECRET  = <mismo valor que SYNC_PADRON_SECRET en Vercel/.env.local>
 *      - EVOLU_SHEET_NAME   = <nombre de la pestaña si no deseas usar la primera pestaña>
 * 4. Para evitar conflictos con tu `onOpen()` actual, este archivo NO define `onOpen()`.
 *    Si deseas un botón en el menú del Sheet, agrega `evoluAgregarMenu();` dentro de
 *    tu `onOpen()` existente.
 * 5. Ejecuta manualmente `evoluSincronizarMuestra()` primero y luego configura
 *    un activador diario para `evoluSincronizarPlanilla()`.
 */

var EVOLU_BATCH_SIZE = 500;
var EVOLU_MAX_RETRIES = 3;

/**
 * Opcional: llama a `evoluAgregarMenu();` dentro de tu función `onOpen()` existente.
 */
function evoluAgregarMenu() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("EVOLU RR. HH.")
      .addItem("Sincronizar planilla EVOLU", "evoluSincronizarPlanilla")
      .addItem("Prueba rápida EVOLU (25 filas)", "evoluSincronizarMuestra")
      .addToUi();
  } catch (e) {
    // Ignorar en ejecuciones sin contexto UI (activadores automáticos)
  }
}

function evoluSincronizarMuestra() {
  evoluEjecutarSincronizacion_({ maxRows: 25, origin: "apps_script_test_25" });
}

function evoluSincronizarPlanilla() {
  evoluEjecutarSincronizacion_({ origin: "google_apps_script" });
}

function evoluEjecutarSincronizacion_(options) {
  var opts = options || {};
  var props = PropertiesService.getScriptProperties();
  var syncUrl = (props.getProperty("EVOLU_SYNC_URL") || "").trim();
  var syncSecret = (props.getProperty("EVOLU_SYNC_SECRET") || "").trim();
  var sheetName = (props.getProperty("EVOLU_SHEET_NAME") || "").trim();

  if (!syncUrl || !syncSecret) {
    throw new Error(
      "Faltan propiedades del script EVOLU_SYNC_URL o EVOLU_SYNC_SECRET en Configuración del proyecto."
    );
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  if (!sheet) {
    throw new Error("No se encontró la hoja: " + (sheetName || "primera pestaña"));
  }

  var range = sheet.getDataRange();
  var displayValues = range.getDisplayValues();
  var rawValues = range.getValues();

  if (!displayValues || displayValues.length < 2) {
    Logger.log("La hoja no contiene filas de datos para sincronizar.");
    return;
  }

  var headers = displayValues[0];
  var colIndex = evoluMapHeaders_(headers);
  if (colIndex.passportNumber === -1 || colIndex.nombreCompleto === -1) {
    throw new Error(
      'Faltan las columnas obligatorias "Passport Number" o "Nombre Completo" en la pestaña.'
    );
  }
  var tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || "America/Lima";

  var rowsToSend = [];
  var totalDataRows = opts.maxRows
    ? Math.min(displayValues.length - 1, opts.maxRows)
    : displayValues.length - 1;

  for (var r = 1; r <= totalDataRows; r++) {
    var disp = displayValues[r];
    var raw = rawValues[r];

    var doc = evoluCleanDoc_(evoluGetCellDisplay_(disp, colIndex.passportNumber));
    var nombreCompleto = evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.nombreCompleto));

    // Saltar filas completamente vacías al final del Sheet
    if (!doc && !nombreCompleto) {
      continue;
    }

    var fechaRelevoIso = evoluFormatDate_(
      evoluGetCellRaw_(raw, colIndex.fechaRelevo),
      evoluGetCellDisplay_(disp, colIndex.fechaRelevo),
      tz
    );
    var statusCelda = evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.status));
    var statusErp = statusCelda || (fechaRelevoIso ? "inactive" : "active");

    rowsToSend.push({
      dni: doc,
      nombres_apellidos: nombreCompleto,
      primer_nombre: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.firstName)),
      segundo_nombre: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.middleName)),
      apellido_paterno: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.apellidoPaterno)),
      apellido_materno: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.apellidoMaterno)),
      puesto_actual: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.designation)),
      fecha_nacimiento: evoluFormatDate_(
        evoluGetCellRaw_(raw, colIndex.dateOfBirth),
        evoluGetCellDisplay_(disp, colIndex.dateOfBirth),
        tz
      ),
      fecha_ingreso: evoluFormatDate_(
        evoluGetCellRaw_(raw, colIndex.fechaIngresoReal),
        evoluGetCellDisplay_(disp, colIndex.fechaIngresoReal),
        tz
      ),
      telefono: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.mobile)),
      agencia_sede: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.branch)),
      fecha_relevo: fechaRelevoIso,
      status_erp: statusErp,
      departamento: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.department)),
      area: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.area)),
      remuneracion_mensual: evoluFormatNumber_(
        evoluGetCellRaw_(raw, colIndex.remuneracionMensual),
        evoluGetCellDisplay_(disp, colIndex.remuneracionMensual)
      ),
      genero: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.gender)),
      edad: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.edad)),
      tipo_relevo: evoluCleanText_(evoluGetCellDisplay_(disp, colIndex.tipoRelevo))
    });
  }

  if (rowsToSend.length === 0) {
    Logger.log("No se detectaron filas válidas para sincronizar.");
    return;
  }

  var batchId = Utilities.getUuid();
  var totalLotes = Math.ceil(rowsToSend.length / EVOLU_BATCH_SIZE);
  var resumen = {
    batch_id: batchId,
    total_filas: rowsToSend.length,
    total_lotes: totalLotes,
    insertados: 0,
    actualizados: 0,
    cesados_padron: 0,
    usuarios_desactivados: 0,
    errores: 0
  };

  for (var i = 0; i < totalLotes; i++) {
    var start = i * EVOLU_BATCH_SIZE;
    var chunk = rowsToSend.slice(start, start + EVOLU_BATCH_SIZE);

    var payload = {
      batch_id: batchId,
      origen: opts.origin || "google_apps_script",
      lote_numero: i + 1,
      total_lotes: totalLotes,
      rows: chunk
    };

    var resp = evoluPostWithRetry_(syncUrl, syncSecret, payload);
    resumen.insertados += resp.insertados || 0;
    resumen.actualizados += resp.actualizados || 0;
    resumen.cesados_padron += resp.cesados_padron || 0;
    resumen.usuarios_desactivados += resp.usuarios_desactivados || 0;
    resumen.errores += resp.errores_count || 0;

    Logger.log(
      "Lote " +
        (i + 1) +
        "/" +
        totalLotes +
        " OK | +" +
        (resp.insertados || 0) +
        " ins, " +
        (resp.actualizados || 0) +
        " upd, " +
        (resp.errores_count || 0) +
        " err"
    );
  }

  Logger.log("Sincronización EVOLU finalizada: " + JSON.stringify(resumen));

  try {
    SpreadsheetApp.getActiveSpreadsheet().toast(
      "EVOLU sincronizado: " +
        resumen.insertados +
        " nuevos, " +
        resumen.actualizados +
        " actualizados, " +
        resumen.errores +
        " errores.",
      "EVOLU RR. HH.",
      8
    );
  } catch (toastErr) {
    // Sin UI activa en activadores programados
  }

  return resumen;
}

function evoluPostWithRetry_(url, secret, payload) {
  var lastErr = null;
  for (var attempt = 1; attempt <= EVOLU_MAX_RETRIES; attempt++) {
    try {
      var res = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        headers: {
          Authorization: "Bearer " + secret
        },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });

      var code = res.getResponseCode();
      var text = res.getContentText();
      var parsed = {};
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        parsed = { raw: text };
      }

      if (code >= 200 && code < 300 && parsed.ok) {
        return parsed;
      }

      lastErr = new Error(
        "HTTP " + code + ": " + (parsed.error || text || "Respuesta inválida")
      );
      if (code === 400 || code === 401 || code === 413) {
        // Errores no recuperables por reintento
        throw lastErr;
      }
    } catch (err) {
      lastErr = err;
      if (err.message && err.message.indexOf("HTTP 401") !== -1) {
        throw err;
      }
    }
    Utilities.sleep(1000 * attempt);
  }

  throw lastErr || new Error("Falló el envío de lote a EVOLU.");
}

function evoluNormalizeHeader_(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function evoluMapHeaders_(headers) {
  var lookup = {};
  for (var i = 0; i < headers.length; i++) {
    lookup[evoluNormalizeHeader_(headers[i])] = i;
  }

  function findCol(candidates) {
    for (var j = 0; j < candidates.length; j++) {
      var key = evoluNormalizeHeader_(candidates[j]);
      if (lookup[key] !== undefined) return lookup[key];
    }
    return -1;
  }

  return {
    nombreCompleto: findCol(["Nombre Completo"]),
    passportNumber: findCol(["Passport Number", "DNI", "Documento"]),
    designation: findCol(["Designation", "Puesto Actual"]),
    dateOfBirth: findCol(["Date of Birth", "Fecha de Nacimiento"]),
    fechaIngresoReal: findCol(["Fecha de Ingreso Real", "Fecha Ingreso Real"]),
    mobile: findCol(["Mobile", "Celular"]),
    branch: findCol(["Branch", "Sede", "Agencia"]),
    fechaRelevo: findCol(["Fecha de Relevo"]),
    status: findCol(["Status", "Estado"]),
    department: findCol(["Department", "Departamento"]),
    area: findCol(["Área", "Area"]),
    remuneracionMensual: findCol(["Remuneracion Mensual", "Remuneración Mensual"]),
    gender: findCol(["Gender", "Genero", "Género"]),
    edad: findCol(["Edad del Trabajador", "Edad"]),
    tipoRelevo: findCol(["Tipo de Relevo"]),
    firstName: findCol(["First Name"]),
    middleName: findCol(["Middle Name"]),
    apellidoPaterno: findCol(["Apellido Paterno"]),
    apellidoMaterno: findCol(["Apellido Materno"])
  };
}

function evoluGetCellDisplay_(row, idx) {
  if (idx < 0 || idx >= row.length) return "";
  return row[idx];
}

function evoluGetCellRaw_(row, idx) {
  if (idx < 0 || idx >= row.length) return null;
  return row[idx];
}

function evoluCleanText_(val) {
  if (val === null || val === undefined) return null;
  var s = String(val).replace(/\s+/g, " ").trim();
  return s.length > 0 ? s : null;
}

/**
 * Conserva todos los ceros iniciales (ej. CE "001234567") eliminando solo espacios.
 */
function evoluCleanDoc_(val) {
  if (val === null || val === undefined) return "";
  return String(val).replace(/\s+/g, "").trim().toUpperCase();
}

function evoluFormatDate_(rawVal, displayVal, tz) {
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    return Utilities.formatDate(rawVal, tz, "yyyy-MM-dd");
  }
  var s = evoluCleanText_(displayVal);
  return s;
}

function evoluFormatNumber_(rawVal, displayVal) {
  if (typeof rawVal === "number" && isFinite(rawVal)) {
    return rawVal.toFixed(2);
  }
  return evoluCleanText_(displayVal);
}
