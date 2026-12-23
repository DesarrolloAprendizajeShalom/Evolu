# Sincronización de Planilla Google Sheets → EVOLU (~21,000 filas)

## Arquitectura implementada

1. **Google Apps Script** ([`docs/google-apps-script-sync-padron.gs`](google-apps-script-sync-padron.gs))
   - Lee la hoja usando `getDisplayValues()` (para preservar los ceros a la izquierda de los CE `00...` y teléfonos) y `getValues()` (para fechas exactas `Date`).
   - Envía lotes de **500 filas** con reintentos automáticos hacia `POST /api/sync/padron` autenticados con `Authorization: Bearer <SYNC_PADRON_SECRET>`.
2. **Endpoint Next.js** ([`src/app/api/sync/padron/route.ts`](../src/app/api/sync/padron/route.ts))
   - Valida el secreto de sincronización, normaliza los 19 encabezados del Sheet y ejecuta la función RPC transaccional `public.sync_padron_lote`.
   - Desactiva en `usuarios_sistema` y banea en Supabase Auth a colaboradores que dejen de estar `active` (protegiendo cuentas `admin`).
3. **Aislamiento de datos sensibles y acceso abierto JIT**
   - `Remuneracion Mensual` se almacena exclusivamente en `public.padron_compensaciones`, cuya política RLS permite lectura/escritura **únicamente al rol `admin`**.
   - Todo colaborador con `status_erp = 'active'` puede iniciar sesión en `/login` con su **DNI o Carnet de Extranjería (conservando los `00` iniciales)** como usuario y contraseña; en su primer acceso EVOLU crea su usuario (`rol = 'postulante'`) automáticamente.

## Pasos de configuración (una sola vez)

### 1. Configurar `SYNC_PADRON_SECRET`
Genera una clave aleatoria larga (mínimo 24 caracteres, p. ej. con `openssl rand -hex 32`) y agrégala en:
- `.env.local` (entorno local):
  ```env
  SYNC_PADRON_SECRET=tu_clave_larga_minimo_24_caracteres
  ```
- **Vercel** → Project Settings → Environment Variables (`Production` y `Preview`): `SYNC_PADRON_SECRET`.

### 2. Instalar el script en tu Google Sheet de planilla
1. Abre tu Google Sheet con las 19 columnas de planilla.
2. Ve a **Extensiones → Apps Script**.
3. En **Archivos (`+` → Secuencia de comandos)** crea un archivo nuevo llamado `EvoluSync` y pega el contenido de `docs/google-apps-script-sync-padron.gs` (sin borrar tu script actual; ya no define `onOpen()` para evitar colisiones).
4. *(Opcional)* Si quieres botón en el menú del Sheet, agrega `evoluAgregarMenu();` al final de tu `onOpen()` existente.
5. Ve a **Configuración del proyecto → Propiedades del script** y agrega:
   - `EVOLU_SYNC_URL`: `https://evolu-shalom.vercel.app/api/sync/padron`
   - `EVOLU_SYNC_SECRET`: el mismo valor de `SYNC_PADRON_SECRET`
   - `EVOLU_SHEET_NAME`: *(opcional)* nombre exacto de la pestaña si no deseas usar la primera pestaña.
6. Ejecuta **`evoluSincronizarMuestra`** (25 filas) la primera vez para otorgar permisos en Google y verificar el resultado en `/padron`.
7. Luego ejecuta **`evoluSincronizarPlanilla`** o programa un activador diario automático separado del activador de tu otro proyecto.

## Encabezados esperados en el Sheet

`Nombre Completo`, `Passport Number`, `Designation`, `Date of Birth`, `Fecha de Ingreso Real`, `Mobile`, `Branch`, `Fecha de Relevo`, `Status`, `Department`, `Área`, `Remuneracion Mensual`, `Gender`, `Edad del Trabajador`, `Tipo de Relevo`, `First Name`, `Middle Name`, `Apellido Paterno`, `Apellido Materno`.
