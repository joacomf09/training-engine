# FORZA · instrucciones del repositorio

Al empezar, consultá el último commit remoto de main, este archivo, STATUS.md, las PR e issues abiertas y la última entrega pertinente. Con Git usá git fetch y git status. Con un conector leé por SHA. Conservá los cambios locales. Si falta acceso, registrá el límite.

## Coordinación

- Una tarea por rama. Usá codex/tema o claude/tema y enlazá la issue si existe. Revisá las PR ajenas sin modificar sus ramas. Una transferencia de autoría debe quedar explícita.
- SYNC FORZA actualiza el contexto. STATUS FORZA resume versión, PR, pruebas y pendientes. TAKE OVER FORZA recupera la entrega, verifica el estado y continúa dentro del alcance autorizado.
- CONTINUE FORZA retoma trabajo propio. AUDIT FORZA revisa el diff y registra hallazgos con archivo, impacto y reproducción. HANDOFF FORZA completa la descripción de la PR. CLOSE SESSION FORZA registra pendientes y versión exacta revisada.
- ROADMAP FORZA consulta issues e hitos. COST FORZA usa solo información autorizada en privado. RELEASE FORZA prepara la revisión y deja la fusión al propietario.
- Indicá el agente real al final del commit con Agent: Codex, Agent: Claude o Agent: ChatGPT. Actualizá STATUS.md cuando cambie el estado consolidado. Separá refactorizaciones y funciones.

## Code Review Rules

- Protegé la compatibilidad descrita en ARCHITECTURE.md. Exigí migración y pruebas de restauración si cambia el esquema. Los datos duraderos nuevos deben entrar en el registro de eventos y el respaldo. Diferenciá estado transitorio.
- Exigí explicación y prueba para fórmulas, unidades y reglas de progresión. Las molestias repetidas deben permitir bajar la carga.
- Comprobá coherencia entre versión, caché y recursos offline en cada lanzamiento. Las revisiones documentales conservan la versión.
- Ejecutá las cuatro suites del README y probá en navegador con datos sintéticos. Indicá pruebas bloqueadas o pendientes. Revisá el último SHA tras cambios.
- Excluí datos personales, respaldos reales, documentos privados, secretos y materiales de terceros sin autorización de publicación.
- Revisión cruzada antes de integrar. Solo el propietario fusiona. Nunca publiques directamente en main.
