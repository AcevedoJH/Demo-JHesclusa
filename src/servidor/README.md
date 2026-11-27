# src/servidor — lógica de negocio

**Regla (ADR-022):** el código de esta carpeta **no importa nada de Next.js** (ni de `next/*` ni de
React). Así puede ejecutarse igual desde las rutas de Next, desde un proceso `worker` o desde un
servicio aparte si algún día hace falta. Las rutas de `src/app/` solo llaman a estas funciones.

Vacía por ahora: se llena en las fases de backend (doc 07, Fases 2 a 7).
