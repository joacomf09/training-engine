# FORZA

[ Abrir FORZA ](https://joacomf09.github.io/training-engine/) · [Estado](STATUS.md) · [Arquitectura](ARCHITECTURE.md) · [Contribuir](AGENTS.md)

FORZA es una aplicación web instalable para registrar entrenamientos de fuerza. Recomienda dos ejercicios fijos por día y accesorios según el volumen semanal pendiente. Cuenta series duras por músculo, sugiere cargas por doble progresión y muestra estancamientos. También registra natación e InBody.

## Antes de cambiar de teléfono

Los datos quedan en el dispositivo. Guardá una copia desde Ajustes antes de borrar la app o los datos del navegador. Conservá el original hasta verificar la restauración. En 0.6.0 parte de las preferencias queda fuera del respaldo. Consultá las [limitaciones conocidas](STATUS.md).

## Desarrollo local

Desde la raíz, ejecutá `python3 -m http.server 8000 --bind 127.0.0.1` y abrí http://127.0.0.1:8000/ con datos ficticios. El sitio funciona sin compilación. Para validar los módulos usá Node 24.

```sh
node --check app.js &&
node engine.test.mjs &&
node body.test.mjs &&
node mobile.test.mjs &&
node sw.test.mjs
```

## Publicación

Prepará una rama por tarea y abrí una pull request con resultados de pruebas. Para versiones de la app, sincronizá versión y caché según [la guía](ARCHITECTURE.md). Esperá revisión independiente. El propietario fusiona en `main`, lo que activa GitHub Pages. Verificá el despliegue y probá Ajustes → Buscar actualización.

[Historial del rediseño 0.5.0](docs/0.5.0-revision.md)
