# FORZA 1.1.0 · Cuentas, nube y respaldo

Estado al 28-12-2026. Sin secretos en este documento.

## Backend
- **Supabase**, proyecto `FORZA` (ref `clszxaexkbvugomindvs`), organización del dueño, **plan Free**, región **eu-west-1 (Irlanda)**. El proyecto viejo `n8ntest` no se tocó.
- Esquema: `supabase/schema.sql`. Tabla única `public.backups`: cada subida es una fila nueva (copia versionada e inmutable) con el respaldo completo de FORZA en `payload` (jsonb).
  - RLS activado y forzado. Políticas: leer, crear y borrar solo filas con `user_id = auth.uid()`. Sin UPDATE: nadie edita una copia.
  - `anon` sin ningún permiso. `authenticated` solo SELECT, INSERT y DELETE.
  - Restricciones: el payload tiene que ser un respaldo de FORZA y pesar menos de 5 MB.
  - Cuota: un trigger conserva las **50 copias más recientes por cuenta** y retira las más viejas de esa misma cuenta.
- `supabase/verify.sql` se ejecutó en el proyecto real con dos identidades sintéticas, en una transacción revertida: **"isolation passed"**.
- Security Advisor: 0 errores. Las 2 advertencias venían de la función interna `rls_auto_enable()`; se le quitó EXECUTE a `public`, `anon` y `authenticated`.
- Frontend (`cloud.js`, `FORZA_PROJECT`): solo la URL y la **clave publicable** (`sb_publishable_…`). Nunca `service_role` ni `sb_secret_`. Hay una prueba que lo verifica.

### Por qué copias completas y no tablas normalizadas
FORZA guarda todo como un registro de eventos local (IndexedDB) y reconstruye el estado al abrir. Una copia completa del registro conserva todo: series, RIR, descansos, rutinas, ejercicios propios, fichas, mediciones, natación y preferencias. No hubo que reescribir el motor. Normalizar en tablas queda para cuando haga falta sincronizar en vivo (1.1.1+).

## Acceso
| Método | Estado |
|---|---|
| Google | Cliente OAuth web "FORZA web" en el proyecto Google Cloud `forza-519122`. Pantalla de consentimiento externa, solo `openid email profile`, callback de Supabase. Falta que Joaquín pegue el secreto en Supabase y lo active (el secreto no lo maneja el agente). |
| Correo con código | El código está listo (`{{ .Token }}`). Sin SMTP propio, Supabase usa el remitente de prueba y su plantilla por defecto, que manda un enlace y no un código. Además solo llega a miembros del equipo del proyecto. Se creó la cuenta Brevo (gratis, 300/día). Falta completar el alta (dirección, plan Free) y conectar el SMTP. |
| Apple | Oculto (`SOCIAL_LOGIN.apple = false`). Requiere Apple Developer Program (99 USD/año) y un dominio propio verificado. No se contrató nada. |

Los proveedores se muestran solo si están en `true` en `SOCIAL_LOGIN`.

## App
- **Bienvenida**: solo la primera vez, sin cuenta, sin entrenamientos y sin sesión abierta. Ofrece Google (si está activo), correo, continuar sin cuenta y privacidad. Nunca bloquea una sesión deportiva.
- **Ajustes → Mi cuenta**: estado, subir copia, ver y restaurar copias, privacidad, borrar mis copias de la nube (doble toque) y cerrar sesión.
- **Respaldo automático**: al terminar cada entrenamiento con sesión iniciada se sube una copia nueva. Sin conexión queda pendiente (clave `cloudPending` con el prefijo de la cuenta) y se reintenta al volver la conexión o al abrir. Solo muestra "Sincronizado" después de releer la copia desde el servidor. Si la cuenta cambió durante la subida, no se marca nada.
- **Migración**: al entrar por primera vez a una cuenta vacía con datos sin cuenta en el teléfono, aparece un resumen (entrenamientos, series, rutinas, último registro) con estas opciones: Incorporar, Exportar una copia, Ahora no. Nunca es silenciosa. El original queda en el teléfono y los datos ya reclamados por otra cuenta no se ofrecen (trabajo de Codex, PR #10).
- **Cerrar sesión**: oculta los datos al instante y vuelve a "sin cuenta". No borra nada.

## No incluido en 1.1.0 (1.1.1)
- Sincronización bidireccional en vivo entre dos teléfonos usados a la vez. Hoy se hace respaldo y recuperación: en el teléfono nuevo se entra y se restaura la última copia.
- Eliminar la cuenta de Auth desde la app: necesita una función de servidor. Hoy el usuario puede borrar todas sus copias y pedir la baja.

## Vista previa aislada
`https://forza-preview.jmf09sj.workers.dev/` es un Cloudflare Worker (plan gratuito) que sirve la rama `claude/forza-1.1.0-auth-cloud` desde GitHub. Al ser **otro origen**, no comparte datos con la app real (joacomf09.github.io). Muestra la etiqueta "VISTA PREVIA". Se borra con el Worker `forza-preview`.

## Costes
| Servicio | Plan | Coste |
|---|---|---|
| Supabase | Free (500 MB de base de datos, 50.000 usuarios activos al mes; se pausa tras una semana sin uso) | 0 € |
| Google Auth Platform | Gratis | 0 € |
| Brevo SMTP | Free, 300 correos/día | 0 € |
| Cloudflare Worker de vista previa | Free | 0 € |
| Apple Sign in (opcional) | Developer Program | 99 USD/año |
| Dominio propio (opcional, mejora la entrega del correo) | — | ~10–12 USD/año |

Riesgo principal del plan Free: Supabase pausa los proyectos inactivos. La app sigue funcionando sin conexión; las copias se reanudan al reactivarlo desde el panel.

## Recuperación
- Código estable: rama `respaldo/1.0.1-estable`.
- La app no depende de la nube: si Supabase falla, todo sigue en el teléfono.
- El respaldo en archivo (Ajustes → Datos) sigue disponible.
