# AGENTS.md — GUÍA DE PROYECTO PARA AGENTES AUTÓNOMOS

> Lectura obligatoria al iniciar CUALQUIER chat/sesión, en este orden:
> 1. Este archivo (`AGENTS.md`)
> 2. [`docs/ARCHITECTURE_MAP.md`](./docs/ARCHITECTURE_MAP.md) — dueños únicos por capa (anti-duplicación)
> 3. [`docs/FILE_INDEX.md`](./docs/FILE_INDEX.md) — mapa automático archivo por archivo, conexiones (`import`/`usedBy`) y **Mapas de Rastreo por Síntoma**
> 4. [`docs/ROADMAP.md`](./docs/ROADMAP.md) — fase actual, qué está hecho y qué falta

## Resumen Operativo
- **Proyecto**: Adonis Tracker / Coach V2 (Clinical Hypertrophy & Progressive Overload Tracker).
- **Stack**: React 19, Vite 8, Firebase Firestore (`persistentLocalCache`), IndexedDB (`idb-keyval`), Recharts, Tailwind 4, PWA (`vite-plugin-pwa`), Capacitor 7 Android APK (`RestTimerService` + OTA `@capgo/capacitor-updater`).
- **Deploy oficial**: Firebase Hosting (`https://coachv2-app.web.app` vía `npm run deploy:ota`), Firebase Cloud Functions (`adonisMcp`, `onHistorySessionArchived`), GitHub Releases (`adonis-tracker.apk`). GitHub Actions (`.github/workflows/deploy.yml`) corre CI (`oxlint`, `vitest`, `vite build`).
- **Motores científicos compartidos (Única fuente de verdad)**: [`packages/adonis-engine/src/`](./packages/adonis-engine/src/) (`@adonis/engine` — `exerciseMatcher.js`, `progressionEngine.js`, `machineManager.js`, `gamificationCalculations.js`, `workoutCalculations.js`, `unifiedExerciseLibrary.js`, `scientificProtocol.js`). Nunca duplicar ni meter `localStorage`/`firebase` dentro de `@adonis/engine`.
- **Capa de datos (Dueños únicos)**:
  - `src/hooks/useSyncedStore.js` (Single-Store Registry + `dirtyKeys` merge + `DataGuardian`).
  - `src/hooks/useWorkoutHistory.js` (colección `users/{uid}/history`).
  - `src/services/dataGuardian.js`, `src/services/storeSyncHelper.js`, `src/services/backupService.js`, `src/services/cleanSlateService.js`.
  - `src/services/diagnosticLogService.js` (caja negra forense: 600 eventos locales + retención remota en `users/{uid}/diagnostics`).
- **Norma de Códigos**: `[GRUPO-MÁQUINA-ESPEC]` de 3 segmentos con aislamiento por estación.

## 🔍 Herramientas de Rastreo y Anti-Duplicación (Úsalas SIEMPRE)
- **Antes de diagnosticar un bug** (ej. "se borra un peso", "falla el tema oscuro", "falla el timer"):
  1. Consulta la tabla **Mapas de Rastreo por Síntoma** en [`docs/FILE_INDEX.md`](./docs/FILE_INDEX.md).
  2. Usa `npm run map:trace -- <nombre-de-archivo>` para ver al instante quién llama al archivo (upstream) y de qué depende (downstream).
- **Después de crear, mover o eliminar archivos**:
  1. Ejecuta `npm run map:update` para regenerar [`docs/FILE_INDEX.md`](./docs/FILE_INDEX.md).
  2. Ejecuta `npm run audit:deadcode` (`knip`) para verificar que no dejaste archivos huérfanos ni exports muertos.

## 🛡️ Reglas de Seguridad de Datos (NO NEGOCIABLES)
El usuario ha sufrido pérdidas de datos reales. Cualquier cambio debe respetar:
1. **Nunca** escribir en Firestore con `setDoc` **sin** `{ merge: true }` salvo en una función de borrado explícito aprobada por el usuario.
2. **Nunca** ejecutar código en el arranque de la app (`App.jsx`, `useEffect` globales) que escriba `{}`, `[]` o `null` sobre datos del usuario.
3. **Un valor vacío nunca gana** en una fusión local ↔ nube. Un borrado solo es válido si es explícito (marca `__cleared` / `deletedAt`).
4. **Nunca** persistir el `initialValue` de un hook antes de que termine la carga (`isLoading === true`).
5. Toda acción destructiva (reset, restore, clean slate) debe: (a) generar un backup JSON automático antes, (b) pedir confirmación fuerte.
6. Las banderas de migración/purga **no** deben vivir en `localStorage` con prefijo `coachv2_`.
7. **Nunca** commitear datos reales: `base de datos pruebas/`, `db-backups/`, `*Backup*.json`, `google-services.json` están en `.gitignore` y deben seguir ahí. Tampoco API keys.

## Validación obligatoria
- `npm run lint` (`oxlint` — 0 errores)
- `npm test` (`vitest run` + `pretest` staging de `@adonis/engine`)
- `npm run build` (`vite build`)
- `npm run audit:deadcode` (`knip` — revisar nuevos huérfanos/exports muertos)
- En Windows: usar Node.js UTF-8 (o herramientas de edición UTF-8), **nunca** `Get-Content`/`Set-Content` de PowerShell 5.1 sin `-Encoding UTF8`.
