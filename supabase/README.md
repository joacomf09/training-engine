# Nube de FORZA (opcional)

FORZA funciona sin cuenta y sin internet. La nube solo guarda **copias privadas y versionadas** para recuperar los datos en otro teléfono. No sincroniza en vivo; restaurar pasa por la misma revisión que un archivo de respaldo y nunca reemplaza nada sin confirmación.

## Qué hay
- `schema.sql`: tabla `backups` con Row Level Security. Cada cuenta lee, crea y borra solo sus copias. Nadie edita una copia. Sin acceso anónimo.
- `rls.test.mjs`: prueba el aislamiento con dos usuarios sintéticos sobre Postgres en memoria (PGlite). No corre en la CI porque necesita esa dependencia.
- `../cloud.js`: cliente sin dependencias. Inicio por **código por correo**, **Google** y **Apple** (proveedores habilitables por separado). Subir, listar, restaurar, cerrar sesión.
- `../cloud.test.mjs`: pruebas del cliente con un servidor simulado (sí corre en la CI).

## Preparación del entorno de prueba

1. Usar un proyecto dedicado a FORZA en la UE. Comprobar el plan gratuito y no autorizar gastos.
2. Revisar y aplicar schema.sql. Verificar lectura, inserción y eliminación con dos cuentas de prueba separadas y denegación anónima antes de usar datos reales.
3. En Authentication habilitar Email y usar {{ .Token }} en las plantillas tanto de alta como de acceso por código. El remitente predeterminado se limita al equipo del proyecto. Para usuarios externos configurar SMTP propio, sin añadir usuarios finales como administradores.
4. Configurar el sitio https://joacomf09.github.io/training-engine/ y permitir el retorno a esa ruta con el parámetro fs de un solo uso. Comprobar el regreso del navegador y de la PWA instalada por separado.
5. Google y Apple usan el callback HTTPS de Supabase /auth/v1/callback. Registrar los clientes en los paneles de cada proveedor y guardar sus secretos solo en Supabase. Marcar cada proveedor en SOCIAL_LOGIN únicamente cuando esté operativo.
6. CLOUD_CONFIG solo admite la URL pública y la clave pública del proyecto. Nunca usar service_role, secretos de OAuth ni claves de servidor. Ensayar primero en un entorno aislado con datos ficticios.
7. Probar migración seguida de corte, posposición, exportación y reintento. Repetir con dos cuentas sobre un mismo teléfono y con restauración en un segundo dispositivo. La activación de cuentas no habilita la subida automática.

## Límites conocidos
- Las fotos no se suben (privacidad y tamaño). Siguen en el respaldo de archivo.
- Tamaño máximo por copia: ~5 MB.
- Es "respaldo y recuperación", no sincronización entre dos teléfonos usados a la vez.
