# Pruebas en navegador (no corren en la CI)

Servir la raíz con `python3 -m http.server 8801 --bind 127.0.0.1` y correr con Playwright. Las variables son opcionales: `PLAYWRIGHT` (ruta del módulo) y `CHROMIUM` (ruta del navegador).

| Script | Cubre |
|---|---|
| `session.mjs` | Sesión completa, ±15 s, sin conexión, exportar y restaurar en un teléfono vacío |
| `concurrency.mjs` | IndexedDB real: dos acciones a la vez y dos pestañas |
| `rutinas.mjs` | P-18: generador, prioridades, plan semanal, Mis rutinas, biblioteca, ficha automática (wger simulado), sin conexión, respaldo |
| `cloud.mjs` | Nube con Supabase simulado: 2 cuentas, 3 teléfonos, rutinas desde la nube y teléfono compartido |

Todo con datos sintéticos. Ninguno reemplaza la prueba en un iPhone real.
