# FORZA · Borrador de política de privacidad y condiciones de uso

> BORRADOR basado en el funcionamiento real de FORZA 1.1.0. No es un texto legal revisado ni certifica el cumplimiento del RGPD. Requiere revisión de un abogado habilitado en la UE antes de comercializar.

## Quién trata los datos
El responsable es [nombre o razón social y contacto, a completar].

## Qué datos
- **Sin cuenta**: todo queda en el dispositivo (IndexedDB y almacenamiento local). FORZA no recibe nada.
- **Con cuenta**:
  - Correo y, si entrás con Google, el nombre y la foto que da Google.
  - Copias de tus entrenamientos: series, cargas, repeticiones, RIR, descansos, rutinas, ejercicios propios, preferencias, mediciones corporales y registros de natación.
- **Fotos**: nunca se suben.

Las mediciones corporales y otros datos pueden considerarse **datos relativos a la salud** (art. 9 RGPD).

## Para qué
Solo para guardar y recuperar tus copias en otro dispositivo. Sin publicidad, sin venta de datos y sin perfiles comerciales.

## Base legal
Tu consentimiento explícito al crear la cuenta y activar las copias (art. 6.1.a y 9.2.a). *Revisar.*

## Dónde
Supabase (servidor en Irlanda, UE). El correo de acceso se envía con Brevo (UE). Google Sign-In interviene solo para identificarte.

## Cuánto tiempo
- Se guardan las 50 copias más recientes por cuenta.
- Podés borrarlas cuando quieras desde Ajustes → Mi cuenta.
- La baja de la cuenta se pide por correo. *Pendiente de automatizar.*

## Tus derechos
Acceso, rectificación, supresión, portabilidad (exportación en JSON desde la app), oposición y retirada del consentimiento. Podés reclamar ante la AEPD.

## Seguridad
- Aislamiento por cuenta en el servidor (Row Level Security): ninguna cuenta puede leer, modificar ni borrar las copias de otra.
- Conexión cifrada (HTTPS).
- Sin claves privilegiadas en la app.

## Condiciones de uso (resumen)
- FORZA es una herramienta de registro. No reemplaza a un entrenador ni a un profesional de la salud.
- Usala bajo tu propio criterio.
- El servicio en la nube es gratuito y puede interrumpirse. Mantené un respaldo en archivo.

## Para revisar antes de comercializar
1. Identificar al responsable y al delegado de protección de datos, si corresponde.
2. Confirmar la base legal para datos de salud y la redacción del consentimiento.
3. Firmar contratos de encargado del tratamiento (DPA) con Supabase, Brevo y Google, y revisar las transferencias internacionales.
4. Hacer el registro de actividades de tratamiento y decidir si hace falta una evaluación de impacto (EIPD).
5. Definir el procedimiento de baja y de supresión total de la cuenta.
6. Revisar el aviso de cookies y almacenamiento local (ePrivacy).
7. Si hay usuarios menores, definir la edad mínima.
