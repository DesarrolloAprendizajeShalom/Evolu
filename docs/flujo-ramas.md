# Flujo de ramas, despliegues y acceso inicial — EVOLU

## 1. Estrategia de ramas en Git

- **`main`**: rama protegida de producción. Todo cambio que entra a `main` se despliega en `evolu-shalom.vercel.app`. No se trabaja directamente sobre `main`.
- **`feature/<etapa-o-modulo>`**: ramas de trabajo para nuevas funcionalidades o etapas del plan (ej. `feature/base-evolu`, `feature/etapa-1-dominio`, `feature/etapa-2-motor-eva`).
- **`fix/<descripcion>`**: correcciones puntuales sobre errores detectados en preview o producción.

### Flujo estándar de trabajo

```bash
# 1. Crear rama desde main actualizado
git checkout main
git pull origin main
git checkout -b feature/<nombre>

# 2. Desarrollar, verificar localmente y hacer commits claros
npx next typegen && npx tsc --noEmit && npm run lint && npm run build
git add -A
git commit -m "feat(modulo): descripción breve del cambio"

# 3. Subir rama para generar Preview automático en Vercel y abrir Pull Request
git push -u origin feature/<nombre>
```

### Reglas antes de fusionar a `main`
1. `npx next typegen`, `npx tsc --noEmit`, `npm run lint` y `npm run build` sin errores.
2. Si hubo cambios en Supabase, sincronizar `supabase/schema.sql` y verificar **Security Advisor** y **Performance Advisor** en 0 errores/warnings.
3. Validar visualmente en la URL de **Preview** de Vercel antes de hacer merge.
4. Nunca incluir `.env.local` ni credenciales en el repositorio.

---

## 2. Desactivar el registro público en Supabase Dashboard

En el código ya se eliminó el formulario y el Server Action de registro (`signUp`). Como segunda capa de defensa, confirma en **Supabase → Authentication → Sign In / Providers → User Signups** que esté desactivada la opción **Allow new users to sign up**.

---

## 3. Alta del primer Administrador (sin registro público)

Con las rutas protegidas y el registro público cerrado, el primer usuario administrador se da de alta directamente en Supabase:

1. En **Supabase → Authentication → Users → Add user → Create new user** (o **Invite user**), crea la cuenta del primer administrador (marcando *Auto Confirm User* si usas contraseña directa).
2. Copia su **User UID** (`auth.users.id`) y ejecuta en el **SQL Editor**:

```sql
INSERT INTO public.usuarios_sistema (auth_user_id, email, nombre_completo, rol, activo)
VALUES (
  '<AUTH_USER_UUID>',
  'admin@shalom.com.pe',
  'Administrador de Desarrollo',
  'admin',
  true
)
ON CONFLICT (email) DO UPDATE
SET
  auth_user_id = EXCLUDED.auth_user_id,
  nombre_completo = EXCLUDED.nombre_completo,
  rol = 'admin',
  activo = true;
```

3. Inicia sesión en `/login` con esas credenciales. A partir de la Etapa 3, los siguientes usuarios (administradores, evaluadores y Counters) se gestionarán desde **Usuarios y Accesos** (`/usuarios`).
