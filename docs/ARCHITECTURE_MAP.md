# Mapa de Arquitectura y Responsabilidades — Adonis Tracker (Coach V2)

> **Propósito:** Mapa único para humanos y agentes de IA. **Antes de crear cualquier archivo, hook, servicio o plugin nuevo, revisa este mapa** para editar el dueño existente y evitar código duplicado o piezas compitiendo entre sí.

---

## 1. Visión en 4 Capas

```mermaid
flowchart TB
  ENGINE["packages/adonis-engine (@adonis/engine)<br/>Única fuente de verdad matemática (JS puro, 0 React/Firebase)"]
  WEB["src/ (React 19 + Vite 8 + PWA)<br/>UI · Estado · Firestore persistentLocalCache"]
  NATIVE["android/ (Capacitor 7)<br/>MainActivity · RestTimerService · SystemTimerPlugin · OTA"]
  CLOUD["functions/ (Firebase Functions v2 · Node 22)<br/>adonisMcp (HTTPS MCP) · onHistorySessionArchived"]

  ENGINE --> WEB
  ENGINE -- "stageEngineForFunctions.js -> functions/vendor/" --> CLOUD
  WEB --> NATIVE
  WEB <--> FS[("Firebase Firestore (coachv2-app)<br/>users/{uid}/{history,store,meta,health,backups,diagnostics,private}")]
  CLOUD <--> FS
```

---

## 2. Dueños Únicos (REGLA ANTI-DUPLICACIÓN)

| Responsabilidad | Único archivo dueño | Prohibido crear / duplicar |
| :--- | :--- | :--- |
| **Lógica matemática / protocolo / matching / máquinas** | `packages/adonis-engine/src/` (`@adonis/engine`) | Nunca copiar archivos a `src/` ni `functions/shared/` |
| **Sync clave-valor Firestore (`users/{uid}/store`)** | `src/hooks/useSyncedStore.js` (Single-Store Registry + `dirtyKeys`) | No abrir `onSnapshot` manuales a `store/` ni usar `localStorage` para datos de negocio |
| **Historial de sesiones (`users/{uid}/history`)** | `src/hooks/useWorkoutHistory.js` | No mantener copias en `idb-keyval` ni `localStorage` |
| **Edición de series en vivo** | `src/hooks/workout/useSessionUpdater.js` (updater puro + refs) | No disparar `saveSession` dentro de `setState(prev => ...)` |
| **Archivado y poda de borradores (`>14d`)** | `src/hooks/workout/useSessionArchiver.js` + `pruneOldActiveWorkoutDrafts` en `src/utils/sessionDataHelper.js` | No acumular borradores sin poda |
| **Protección contra pérdida masiva** | `src/services/dataGuardian.js` | No saltarse `DataGuardian` salvo con `{ __approvedDrop: true }` explícito |
| **Persistencia de pestaña/ejercicio activo (UI)** | `src/utils/uiSessionPersistence.js` (expira >6h o cambio de día local) | No usar `toISOString()` UTC para "hoy" (usar siempre `getLocalTodayKey()`) |
| **Caja negra forense y logs remotos** | `src/services/diagnosticLogService.js` + `src/components/history/DiagnosticToolsSection.jsx` | No crear un segundo logger paralelo |
| **Temporizador de descanso (Web + Nativo)** | `src/contexts/GlobalTimerContext.jsx` + `src/services/nativeBridge.js` + `android/.../RestTimerService.java` + `SystemTimerPlugin.java` | No crear otro plugin de reloj ni abrir `ACTION_SET_TIMER` externo |
| **Actualizaciones OTA en APK** | `src/services/otaUpdater.js` + `scripts/buildOtaBundle.js` (`ota-staging/ota/`) | Nunca guardar zips OTA dentro de `public/` ni `dist/` antes de `cap sync` |
| **Reglas de seguridad Firestore** | `firestore.rules` (aislamiento estricto multi-tenant, sin comodines bajo `users/{uid}`) | Nunca exponer `users/{uid}/private` al cliente |

---

## 3. Mapa de Directorios

- **`packages/adonis-engine/src/`** *(única fuente de verdad, 7 módulos JS puros)*
  - `data/scientificProtocol.js` — Protocolo Adonis D1–D7, metas de series/reps/RPE.
  - `data/unifiedExerciseLibrary.js` — Catálogo maestro de ejercicios y códigos canónicos.
  - `utils/exerciseMatcher.js` — Resolución `unifiedCode`, `HISTORICAL_ID_TO_CANONICAL_MAP`, `LEGACY_CORE_ID_ALIASES` y matching histórico.
  - `utils/machineManager.js` — Perfiles y pasos de placas/mancuernas (100% puro, sin `localStorage`).
  - `hooks/useWorkoutCalculations.js` — e1RM (Epley), sobrecarga progresiva, volumen, fatiga/deload.
  - `utils/setLoggerHelpers.js` — Calentamientos C1/C2, helpers de aparato y vibración segura.
  - `utils/gamificationCalculations.js` — Composición corporal, nutrición, rangos y XP.
- **`src/`** *(App React 19 + Vite 8)*
  - `App.jsx` / `main.jsx` — Rutas (`HashRouter`), `ErrorBoundary`, banner de actualización SW controlada (`registerType: 'prompt'`).
  - `contexts/` — `AuthContext.jsx`, `GlobalTimerContext.jsx`, `ThemeContext.jsx`.
  - `hooks/workout/` — `useWorkoutDayState.js` (coordinador), `useWorkoutSession.js`, `useSessionUpdater.js`, `useSessionArchiver.js`, `useRoutineConfig.js`, `useDeloadManager.js`, `useCustomExerciseManager.js`, `useWorkoutAIAndExports.js`.
  - `services/` — `firebase.js`, `nativeBridge.js`, `otaUpdater.js`, `diagnosticLogService.js`, `dataGuardian.js`, `storeSyncHelper.js`, `backupService.js`, `cleanSlateService.js`, `migrationService.js`.
  - `components/` — `WorkoutDay.jsx`, `ExerciseRow.jsx`, `exercise/SetLogger.jsx`, `exercise/RestTimer.jsx`, `HistoryView.jsx`, `BodyWeightView.jsx`, `history/DiagnosticToolsSection.jsx`.
- **`android/app/src/main/java/com/donat/adonistracker/`** *(Capacitor 7 Nativo)*
  - `MainActivity.java` — Registra `SystemTimerPlugin` y activa `WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)`.
  - `SystemTimerPlugin.java` — Puente Capacitor (`startTimer`, `addSeconds`, `stopTimer`, evento `timerStateChanged`).
  - `RestTimerService.java` — `ForegroundService` con notificación cronómetro en vivo (`+15s` / `Detener`), escudo anti-cierres y **Audio Ducking** (`AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`) sin pausar música.
- **`functions/`** *(Firebase Cloud Functions v2, Node 22 ESM, fuera de `workspaces`)*
  - `index.js` — Exporta `adonisMcp` (HTTPS) y `onHistorySessionArchived` (trigger Firestore).
  - `lib/adonisCoachService.js`, `lib/exerciseStatsHelper.js`, `lib/googleHealthService.js`, `lib/mcpDefinition.js`.
  - `vendor/adonis-engine/` *(ignorado en Git; generado en `pretest` y `predeploy` por `scripts/stageEngineForFunctions.js`)*.
- **`scripts/`**
  - `stageEngineForFunctions.js` — Copia `packages/adonis-engine/src/` → `functions/vendor/adonis-engine/src/`.
  - `buildOtaBundle.js` — Empaqueta `dist/` → `ota-staging/ota/bundle-<ver>.zip` + `ota-manifest.json` (y limpia `dist/ota/` tras deploy).
  - `adonis-db.js` — CLI de auditoría/backup/sanitización con Admin SDK.

---

## 4. Comandos Oficiales de Flujo

| Acción | Comando |
| :--- | :--- |
| Verificar calidad completa | `npm run lint && npm test && npm run build` |
| Publicar cambio web + OTA (sin reinstalar APK) | `npm run deploy:ota` |
| Compilar APK nativo (solo si cambia Java/Android) | `npm run android:build` |
| Desplegar Cloud Functions (`adonisMcp`) | `npx firebase-tools deploy --only functions --project coachv2-app` |
| Desplegar Reglas Firestore | `npm run deploy:rules` |
