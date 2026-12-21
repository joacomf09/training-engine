# Nube de FORZA (opcional)

FORZA funciona sin cuenta y sin internet. La nube solo guarda **copias privadas y versionadas** para recuperar los datos en otro teléfono. No sincroniza en vivo; restaurar pasa por la misma revisión que un archivo de respaldo y nunca reemplaza nada sin confirmación.

## Qué hay
- `schema.sql`: tabla `backups` con Row Level Security. Cada cuenta lee, crea y borra solo sus copias. Nadie edita una copia. Sin acceso anónimo.
- `rls.test.mjs`: prueba el aislamiento con dos usuarios sintéticos sobre Postgres en memoria (PGlite). No corre en la CI porque necesita esa dependencia.
- `../cloud.js`: cliente sin dependencias. Inicio por **código de 6 dígitos por email** y **Google**. Subir, listar, restaurar, cerrar sesión.
- `../cloud.test.mjs`: pruebas del cliente con un servidor simulado (sí corre en la CI).

## Activar (lo hace Joaquín, sin tarjeta)
1. Crear un proyecto gratuito en supabase.com con la cuenta `joacomf09`, **región UE** (Frankfurt o París). El plan gratuito no pide tarjeta. Ojo: se **pausa tras 1 semana sin uso**; las copias no se pierden, se reactiva desde el panel.
2. SQL Editor → pegar `schema.sql` → Run.
3. Authentication → Providers → **Email**: activado. Para recibir un código en lugar de un enlace, en Email Templates → "Magic Link" usar `{{ .Token }}` en el cuerpo.
4. Authentication → URL Configuration → Site URL y Redirect URLs: `https://joacomf09.github.io/training-engine/`.
5. **Google** (opcional): crear un "OAuth client" en Google Cloud (gratis) y pegar su Client ID y Secret en Authentication → Providers → Google. El secreto queda en Supabase, nunca en este repo.
6. Pasarle a Claude solo dos valores **públicos**: la "Project URL" y la clave **anon / publishable**. Nunca la `service_role` ni contraseñas. Van en `CLOUD_CONFIG` de `cloud.js` en una PR.

Apple: requiere el Apple Developer Program (99 USD/año). Fuera de alcance mientras el presupuesto sea 0 €.

## Límites conocidos
- Las fotos no se suben (privacidad y tamaño). Siguen en el respaldo de archivo.
- Tamaño máximo por copia: ~5 MB.
- Es "respaldo y recuperación", no sincronización entre dos teléfonos usados a la vez.
