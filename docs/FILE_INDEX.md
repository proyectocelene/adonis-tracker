# Índice Completo Archivo por Archivo (`docs/FILE_INDEX.md`)

> **Generado automáticamente** por `npm run map:update` (`scripts/generateCodeMap.js`). No editar a mano.
> Para rastrear cualquier archivo al instante en consola: `npm run map:trace -- <nombre>`
> Para detectar código muerto/exports sin usar: `npm run audit:deadcode` (Knip)

## 1. Resumen del Repositorio
- **Archivos analizados:** 166 (48,076 líneas totales)
- **Archivos grandes (≥ 450 líneas):** 28
- **Posibles huérfanos (0 imports internos y no son entrypoint):** 11

### ⚠️ Posibles archivos huérfanos detectados
- `src/components/CompactExerciseRow.jsx` (447L) — Componente de interfaz (CompactExerciseRow)
- `src/components/cardio/BikeSection.jsx` (135L) — Componente de interfaz (BikeSection)
- `src/components/cardio/CardioMachineSelector.jsx` (89L) — Componente de interfaz (CardioMachineSelector)
- `src/components/cardio/CardioScienceTab.jsx` (136L) — Componente de interfaz (CardioScienceTab)
- `src/components/cardio/CardioTimerTab.jsx` (87L) — Componente de interfaz (CardioTimerTab)
- `src/components/cardio/EllipticalSection.jsx` (103L) — Componente de interfaz (EllipticalSection)
- `src/components/cardio/RowerSection.jsx` (363L) — Componente de interfaz (RowerSection)
- `src/components/cardio/TreadmillDualPhase.jsx` (303L) — Componente de interfaz (TreadmillDualPhase)
- `src/components/health/GoogleHealthConnectCard.jsx` (140L) — Componente de interfaz (GoogleHealthConnectCard)
- `src/components/workout/WeekHeader.jsx` (98L) — Componente de interfaz (WeekHeader)
- `src/hooks/useIndexedDB.js` (6L) — Retrocompatibilidad: Re-exportar useSyncedStore como useIndexedDB

### 📦 Archivos más grandes (vigilar si crecen)
- `packages/adonis-engine/src/data/unifiedExerciseLibrary.js` — **2725 líneas** (9 consumidores)
- `packages/adonis-engine/src/utils/exerciseMatcher.js` — **1742 líneas** (21 consumidores)
- `packages/adonis-engine/src/hooks/useWorkoutCalculations.js` — **1237 líneas** (19 consumidores)
- `src/components/exercise/MachineConfigModal.jsx` — **1186 líneas** (1 consumidores)
- `functions/lib/adonisCoachService.js` — **1141 líneas** (2 consumidores)
- `src/services/diagnosticLogService.js` — **794 líneas** (8 consumidores)
- `packages/adonis-engine/src/data/scientificProtocol.js` — **750 líneas** (13 consumidores)
- `src/components/bodyweight/BodyCompositionCard.jsx` — **743 líneas** (1 consumidores)
- `src/components/gamification/BodyCompositionModal.jsx` — **724 líneas** (2 consumidores)
- `src/utils/adaptiveRoutineEngine.js` — **716 líneas** (3 consumidores)
- `src/components/workout/WorkoutFooterControls.jsx` — **685 líneas** (1 consumidores)
- `src/services/backupService.js` — **679 líneas** (2 consumidores)

## 2. Mapas de Rastreo por Síntoma (Cuándo falla algo, empieza aquí)

| Síntoma reportado por el usuario | Cadena exacta de archivos implicados (orden de ejecución) |
|---|---|
| **Escribo un peso/reps/RPE y se borra o se pisa** | `SetRowInputs.jsx` → `SetLogger.jsx` → `useSessionUpdater.js` → `useSyncedStore.js` (Single-Store Registry + `dirtyKeys`) → `dataGuardian.js` → `storeSyncHelper.js` → `diagnosticLogService.js` (`recordFieldTransition`) |
| **El tema oscuro, colores, teclado o layout móvil se ven mal** | `index.html` (`viewport`) → `src/index.css` (variables CSS, `dvh`, `safe-area`) → `ThemeContext.jsx` → componente afectado (`App.jsx`, `WorkoutDay.jsx`, `SetRowInputs.jsx`, modales) → `AndroidManifest.xml` (`adjustResize`) |
| **El temporizador de descanso no suena, se pausa o abre otra app** | `RestTimer.jsx` / `FloatingRestTimer.jsx` → `GlobalTimerContext.jsx` → `nativeBridge.js` → `SystemTimerPlugin.java` → `RestTimerService.java` (`ForegroundService` + Audio Ducking) |
| **Al volver a la app me regresa al inicio o al Calendario** | `uiSessionPersistence.js` → `App.jsx` → `WorkoutDay.jsx` (`showMonthlyCalendar`, `expandedExerciseId`) → `main.jsx` (`vite:preloadError`) |
| **Cálculos de progresión, e1RM, placas o gráficas incorrectos** | `packages/adonis-engine/src/hooks/useWorkoutCalculations.js`, `exerciseMatcher.js`, `machineManager.js`, `gamificationCalculations.js` → `src/hooks/progressionEngine.js` → `useWorkoutSession.js` / `useProgressionAnalytics.js` → `ExerciseProgressionChart.jsx` |
| **Sincronización, offline, pérdida de datos o backups** | `firebase.js` (`persistentLocalCache`) → `useSyncedStore.js` + `useWorkoutHistory.js` → `dataGuardian.js` → `backupService.js` → `firestore.rules` |
| **Actualización OTA, PWA o botón de APK** | `otaUpdater.js` + `scripts/buildOtaBundle.js` + `vite.config.js` (`VitePWA`) + `firebase.json` + `DiagnosticToolsSection.jsx` |
| **Caja negra / logs forenses / errores en producción** | `diagnosticLogService.js` → `ErrorBoundary.jsx` / `main.jsx` → `DiagnosticToolsSection.jsx` → Firestore `users/{uid}/diagnostics` |
| **IA externa (`adonisMcp`) o Google Health** | `functions/index.js` → `functions/lib/adonisCoachService.js` + `functions/lib/googleHealthService.js` + `functions/lib/mcpDefinition.js` → `functions/vendor/adonis-engine/src/` (empaquetado por `scripts/stageEngineForFunctions.js`) |

## 3. Catálogo Detallado Archivo por Archivo

### 📁 `android/app/src/main/java/com/donat/adonistracker/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `MainActivity.java` | 16 | Componente nativo Android (MainActivity) | `SystemTimerPlugin.java` | `RestTimerService.java` |
| `RestTimerService.java` | 281 | Componente nativo Android (RestTimerService) | `MainActivity.java` | `SystemTimerPlugin.java` |
| `SystemTimerPlugin.java` | 114 | Componente nativo Android (SystemTimerPlugin) | `RestTimerService.java` | `MainActivity.java` |

### 📁 `functions/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `index.js` | 293 | Cloud Function / backend Firebase (index) | `adonisCoachService.js`, `exerciseStatsHelper.js`, `googleHealthService.js`, `mcpDefinition.js` | *(entrypoint)* |

### 📁 `functions/lib/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `adonisCoachService.js` 🔴 | 1141 | Cloud Function / backend Firebase (adonisCoachService) | `scientificProtocol.js`, `useWorkoutCalculations.js`, `exerciseMatcher.js`, `gamificationCalculations.js`, `machineManager.js`, `setLoggerHelpers.js` | `index.js`, `googleHealthService.js` |
| `exerciseStatsHelper.js` | 86 | Cloud Function / backend Firebase (exerciseStatsHelper) | `useWorkoutCalculations.js`, `exerciseMatcher.js` | `index.js`, `sanitizeAndEnrichProductionDb.js` |
| `googleHealthService.js` | 324 | Google Health API v4 (health.googleapis.com/v4) — Servicio Bidireccional Documentación oficial: | `adonisCoachService.js` | `index.js` |
| `mcpDefinition.js` | 314 | Cloud Function / backend Firebase (mcpDefinition) | — | `index.js` |

### 📁 `mcp/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `adonis-mcp-server.js` | 191 | Adonis Tracker — Servidor MCP Local (stdio) para Antigravity y Gemini CLI. Permite auditar, respaldar, consultar, editar y sanitizar Firestore (`coachv2-app`) | `adminFirestore.js` | *(entrypoint)* |

### 📁 `packages/adonis-engine/src/data/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `scientificProtocol.js` 🔴 | 750 | PROTOCOLO ADONIS v4.5.1 - RUTINA DEFINITIVA Y UNIFICADA (96 SERIES DE FUERZA + CARDIO ZONA 2) Actualizada con Familias de Carga, Equivalencias Directas, Motor de Matching, Biomecán | — | `adonisCoachService.js`, `exerciseMatcher.js`, `sanitizeAndEnrichProductionDb.js`, `HistoryView.jsx`, `WorkoutDay.jsx`, `RoutineManagerModal.jsx`, `SmartRescheduleModal.jsx`, `WorkoutModals.jsx` (+5) |
| `unifiedExerciseLibrary.js` 🔴 | 2725 | BASE DE DATOS UNIFICADA DE EJERCICIOS Y MÁQUINAS (COACH V2 ADONIS) Catálogo clínico y deportivo con Biomecánica e IAP y Conexión Mente-Músculo individual | — | `exerciseMatcher.js`, `sanitizeAndEnrichProductionDb.js`, `ExerciseRow.jsx`, `ExerciseSwap.jsx`, `ExerciseConsistencyAudit.jsx`, `AddCustomExerciseModal.jsx`, `useCustomExerciseManager.js`, `backupService.js` (+1) |

### 📁 `packages/adonis-engine/src/hooks/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `useWorkoutCalculations.js` 🔴 | 1237 | Motor científico puro compartido (useWorkoutCalculations) | `machineManager.js` | `adonisCoachService.js`, `exerciseStatsHelper.js`, `exerciseMatcher.js`, `setLoggerHelpers.js`, `sanitizeAndEnrichProductionDb.js`, `ExerciseRow.jsx`, `HistoryView.jsx`, `ExerciseStrengthProgressModal.jsx` (+11) |

### 📁 `packages/adonis-engine/src/utils/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `exerciseMatcher.js` 🔴 | 1742 | MOTOR DE MATCHING INTELIGENTE Y CÓDIGO UNIFICADO DE 3 SEGMENTOS Arquitectura clínica: [GRUPO-MÁQUINA-ESPEC_UBIC] | `scientificProtocol.js`, `unifiedExerciseLibrary.js`, `useWorkoutCalculations.js` | `adonisCoachService.js`, `exerciseStatsHelper.js`, `machineManager.js`, `adminFirestore.js`, `sanitizeAndEnrichProductionDb.js`, `ExerciseRow.jsx`, `HistoryView.jsx`, `ExerciseProgressionChart.jsx` (+13) |
| `gamificationCalculations.js` | 298 | MOTOR CIENTÍFICO DE GAMIFICACIÓN, COMPOSICIÓN CORPORAL Y PREDICTOR ADONIS Integra datos reales de báscula de bioimpedancia (peso, grasa %, grasa kg, músculo esquelético %, | — | `adonisCoachService.js`, `BodyWeightView.jsx`, `BodyCompositionCard.jsx`, `useGamification.js` |
| `machineManager.js` 🔴 | 558 | GESTOR MAESTRO DE MÁQUINAS Y CALIBRACIONES (Planta Alta / Planta Baja / Multi-Perfiles) Garantiza: | `exerciseMatcher.js` | `adonisCoachService.js`, `useWorkoutCalculations.js`, `adminFirestore.js`, `ExerciseProgressionChart.jsx`, `SetRowInputs.jsx`, `useRoutineConfig.js`, `progressionStatsHelper.js` |
| `setLoggerHelpers.js` | 261 | Motor científico puro compartido (setLoggerHelpers) | `useWorkoutCalculations.js` | `adonisCoachService.js`, `SetLogger.jsx`, `SetLoggerModals.jsx`, `SetLoggerWarmup.jsx`, `SetRow.jsx`, `SetRowHeader.jsx`, `SetRowInputs.jsx` |

### 📁 `scripts/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `adonis-db.js` | 86 | Adonis Tracker — CLI de administración segura de Firestore. Uso: | `adminFirestore.js` | *(entrypoint)* |
| `buildOtaBundle.js` | 111 | Empaqueta `dist/` (excluyendo cualquier carpeta `ota/`) en `ota-staging/ota/bundle-<version>.zip` y genera `ota-staging/ota/ota-manifest.json` con checksum SHA-256 en hexadecimal m | — | *(entrypoint)* |
| `cleanSyntheticSessions.js` | 100 | UTILIDAD DE MANTENIMIENTO: PURGA SEGURA DE SESIONES SINTÉTICAS DE PRUEBA ⚠️ ATENCIÓN: Este script NO se ejecuta automáticamente. | — | *(entrypoint)* |
| `generateCodeMap.js` | 391 | Generador automático del Índice Completo Archivo-por-Archivo (docs/FILE_INDEX.md) y herramienta de rastreo de dependencias (--trace <archivo>). | — | *(entrypoint)* |
| `sanitizeAndEnrichProductionDb.js` | 179 | Script de Sanitización y Enriquecimiento de Firestore en Producción (Fase 6B). - Por defecto corre en modo `--dry-run` (solo reporta). | `exerciseStatsHelper.js`, `scientificProtocol.js`, `unifiedExerciseLibrary.js`, `useWorkoutCalculations.js`, `exerciseMatcher.js`, `adminFirestore.js` | *(entrypoint)* |
| `stageEngineForFunctions.js` | 37 | Copia la única fuente de verdad (`packages/adonis-engine/src/`) hacia `functions/vendor/adonis-engine/src/` (carpeta ignorada en Git) antes de | — | *(entrypoint)* |

### 📁 `scripts/lib/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `adminFirestore.js` 🔴 | 517 | Script CLI de automatización/build (adminFirestore) | `exerciseMatcher.js`, `machineManager.js` | `adonis-mcp-server.js`, `adonis-db.js`, `sanitizeAndEnrichProductionDb.js` |

### 📁 `src/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `App.jsx` | 221 | Módulo (App) | `BodyWeightView.jsx`, `BottomNav.jsx`, `HistoryView.jsx`, `LoginScreen.jsx`, `WorkoutDay.jsx`, `ErrorBoundary.jsx`, `UIComponents.jsx`, `AuthContext.jsx`, `GlobalTimerContext.jsx`, `ThemeContext.jsx`, `diagnosticLogService.js`, `migrationService.js`, `nativeBridge.js` | `main.jsx` |
| `index.css` 🔴 | 511 | Estilos globales/base (index) | — | `main.jsx` |
| `main.jsx` | 111 | Módulo (main) | `scientificProtocol.js`, `App.jsx`, `index.css`, `diagnosticLogService.js` | *(entrypoint)* |

### 📁 `src/components/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `BodyWeightView.jsx` 🔴 | 508 | Componente de interfaz (BodyWeightView) | `gamificationCalculations.js`, `BodyCompositionCard.jsx`, `WeightChartSection.jsx`, `WeightEntryModal.jsx`, `WeightHistoryList.jsx`, `WeightMetricsSummary.jsx`, `constants.js`, `GymMembershipReminder.jsx`, `UIComponents.jsx`, `BodyCompositionModal.jsx`, `useSyncedStore.js`, `useWorkoutHistory.js`, `uiSessionPersistence.js` | `App.jsx` |
| `BottomNav.jsx` | 41 | Componente de interfaz (BottomNav) | — | `App.jsx` |
| `CardioLogger.jsx` | 271 | Componente de interfaz (CardioLogger) | `CardioHeader.jsx`, `TreadmillSection.jsx`, `WatchCalibrationSection.jsx`, `useCardioState.js`, `useCardioTimer.js` | `WorkoutExerciseList.jsx` |
| `CompactExerciseRow.jsx` ⚠️ HUÉRFANO | 447 | Componente de interfaz (CompactExerciseRow) | — | **⚠️ 0 usos** |
| `ConsistencyHeatmap.jsx` 🔴 | 472 | Componente de interfaz (ConsistencyHeatmap) | `UIComponents.jsx` | `HistoryChartsView.jsx` |
| `ExerciseRow.jsx` 🔴 | 646 | Componente de interfaz (ExerciseRow) | `unifiedExerciseLibrary.js`, `useWorkoutCalculations.js`, `exerciseMatcher.js`, `UIComponents.jsx`, `ExerciseBiomechanics.jsx`, `ExerciseHeader.jsx`, `ExerciseNotes.jsx`, `ExerciseSwap.jsx`, `RestTimer.jsx`, `SetLogger.jsx`, `GlobalTimerContext.jsx`, `useSyncedStore.js`, `uiSessionPersistence.js` | `WorkoutExerciseList.jsx` |
| `HistoryView.jsx` 🔴 | 613 | Componente de interfaz (HistoryView) | `scientificProtocol.js`, `useWorkoutCalculations.js`, `exerciseMatcher.js`, `UIComponents.jsx`, `DataBackupModal.jsx`, `HistoryChartsView.jsx`, `HistoryProgressionView.jsx`, `HistorySessionCard.jsx`, `RoutineManagerModal.jsx`, `AuthContext.jsx`, `useSyncedStore.js`, `useWorkoutHistory.js`, `backupService.js`, `sessionDataHelper.js` | `App.jsx` |
| `LoginScreen.jsx` | 77 | Componente de interfaz (LoginScreen) | `AuthContext.jsx` | `App.jsx` |
| `WorkoutDay.jsx` | 423 | Componente de interfaz (WorkoutDay) | `scientificProtocol.js`, `UIComponents.jsx`, `GamificationDashboard.jsx`, `AIAnalysisCard.jsx`, `DeloadMonitoringCard.jsx`, `GeneralWarmupBanner.jsx`, `MonthlyCalendar.jsx`, `MorningCardioBanner.jsx`, `PendingExercisesBanner.jsx`, `SundayRecoveryDashboard.jsx`, `WorkoutExerciseList.jsx`, `WorkoutFooterControls.jsx`, `WorkoutHeader.jsx`, `WorkoutLiveStats.jsx`, `WorkoutModals.jsx`, `AuthContext.jsx`, `useWorkoutDayState.js`, `uiSessionPersistence.js` | `App.jsx` |

### 📁 `src/components/bodyweight/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `BodyCompositionCard.jsx` 🔴 | 743 | Componente de interfaz (BodyCompositionCard) | `gamificationCalculations.js` | `BodyWeightView.jsx` |
| `WeightChartSection.jsx` | 198 | Componente de interfaz (WeightChartSection) | `constants.js`, `ErrorBoundary.jsx` | `BodyWeightView.jsx` |
| `WeightEntryModal.jsx` | 424 | Componente de interfaz (WeightEntryModal) | `constants.js` | `BodyWeightView.jsx` |
| `WeightHistoryList.jsx` | 108 | Componente de interfaz (WeightHistoryList) | `constants.js` | `BodyWeightView.jsx` |
| `WeightMetricsSummary.jsx` | 75 | Componente de interfaz (WeightMetricsSummary) | — | `BodyWeightView.jsx` |
| `constants.js` | 20 | Componente de interfaz (constants) | — | `BodyWeightView.jsx`, `WeightChartSection.jsx`, `WeightEntryModal.jsx`, `WeightHistoryList.jsx` |

### 📁 `src/components/cardio/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `BikeSection.jsx` ⚠️ HUÉRFANO | 135 | Componente de interfaz (BikeSection) | `useCardioState.js` | **⚠️ 0 usos** |
| `CardioHeader.jsx` | 105 | Componente de interfaz (CardioHeader) | — | `CardioLogger.jsx` |
| `CardioMachineSelector.jsx` ⚠️ HUÉRFANO | 89 | Componente de interfaz (CardioMachineSelector) | — | **⚠️ 0 usos** |
| `CardioScienceTab.jsx` ⚠️ HUÉRFANO | 136 | Componente de interfaz (CardioScienceTab) | — | **⚠️ 0 usos** |
| `CardioTimerTab.jsx` ⚠️ HUÉRFANO | 87 | Componente de interfaz (CardioTimerTab) | — | **⚠️ 0 usos** |
| `EllipticalSection.jsx` ⚠️ HUÉRFANO | 103 | Componente de interfaz (EllipticalSection) | `useCardioState.js` | **⚠️ 0 usos** |
| `RowerSection.jsx` ⚠️ HUÉRFANO | 363 | Componente de interfaz (RowerSection) | `useCardioState.js` | **⚠️ 0 usos** |
| `TreadmillDualPhase.jsx` ⚠️ HUÉRFANO | 303 | Componente de interfaz (TreadmillDualPhase) | `cardioStateHelper.js` | **⚠️ 0 usos** |
| `TreadmillSection.jsx` | 185 | Componente de interfaz (TreadmillSection) | `cardioStateHelper.js` | `CardioLogger.jsx` |
| `WatchCalibrationSection.jsx` | 184 | Componente de interfaz (WatchCalibrationSection) | `cardioStateHelper.js` | `CardioLogger.jsx` |

### 📁 `src/components/common/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `ErrorBoundary.jsx` | 191 | Componente de interfaz (ErrorBoundary) | `diagnosticLogService.js` | `App.jsx`, `WeightChartSection.jsx`, `HistoryChartsView.jsx` |
| `GlosarioModal.jsx` | 166 | Componente de interfaz (GlosarioModal) | — | `WorkoutModals.jsx` |
| `GymMembershipReminder.jsx` | 383 | Componente de interfaz (GymMembershipReminder) | `UIComponents.jsx`, `useSyncedStore.js` | `BodyWeightView.jsx` |
| `UIComponents.jsx` 🔴 | 606 | Componente de interfaz (UIComponents) | — | `App.jsx`, `BodyWeightView.jsx`, `ConsistencyHeatmap.jsx`, `ExerciseRow.jsx`, `HistoryView.jsx`, `WorkoutDay.jsx`, `GymMembershipReminder.jsx`, `GamifiedHeatmap.jsx` (+3) |

### 📁 `src/components/exercise/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `ExerciseBiomechanics.jsx` | 362 | Componente de interfaz (ExerciseBiomechanics) | `ExerciseNotes.jsx`, `ExerciseProgressionChart.jsx`, `ExerciseStrengthProgressModal.jsx` | `ExerciseRow.jsx` |
| `ExerciseFeedbackModal.jsx` | 344 | Componente de interfaz (ExerciseFeedbackModal) | — | `SetLoggerModals.jsx` |
| `ExerciseHeader.jsx` | 277 | Componente de interfaz (ExerciseHeader) | — | `ExerciseRow.jsx` |
| `ExerciseNotes.jsx` | 120 | Componente de interfaz (ExerciseNotes) | — | `ExerciseRow.jsx`, `ExerciseBiomechanics.jsx` |
| `ExerciseProgressionChart.jsx` | 195 | Componente de interfaz (ExerciseProgressionChart) | `exerciseMatcher.js`, `machineManager.js`, `ChartEmptyState.jsx`, `ChartFooter.jsx`, `ChartHeaderControls.jsx`, `ChartLegendAndBanners.jsx`, `NextSessionHighlightCard.jsx`, `PeriodStatsSummary.jsx`, `ProgressionChartGraph.jsx`, `SessionAuditCard.jsx`, `TimeframeSelector.jsx`, `useProgressionChartData.js`, `useProgressionChartState.js`, `chartConstants.js`, `progressionScales.js`, `progressionStatsHelper.js` | `ExerciseBiomechanics.jsx`, `ExerciseStrengthProgressModal.jsx`, `HistoryChartsView.jsx` |
| `ExerciseStrengthProgressModal.jsx` 🔴 | 561 | Componente de interfaz (ExerciseStrengthProgressModal) | `useWorkoutCalculations.js`, `exerciseMatcher.js`, `ExerciseProgressionChart.jsx` | `ExerciseBiomechanics.jsx` |
| `ExerciseSwap.jsx` | 118 | Componente de interfaz (ExerciseSwap) | `unifiedExerciseLibrary.js`, `useSyncedStore.js` | `ExerciseRow.jsx` |
| `MachineConfigModal.jsx` 🔴 | 1186 | Componente de interfaz (MachineConfigModal) | `machineNotesHelper.js` | `SetLoggerModals.jsx` |
| `OverloadScienceModal.jsx` | 346 | Componente de interfaz (OverloadScienceModal) | `useWorkoutCalculations.js` | `SetLoggerModals.jsx` |
| `PlateCalculatorModal.jsx` 🔴 | 606 | Componente de interfaz (PlateCalculatorModal) | — | `SetLoggerModals.jsx` |
| `RestTimer.jsx` | 129 | Componente de interfaz (RestTimer) | `GlobalTimerContext.jsx` | `ExerciseRow.jsx` |
| `SetLogger.jsx` | 244 | Componente de interfaz (SetLogger) | `useWorkoutCalculations.js`, `exerciseMatcher.js`, `setLoggerHelpers.js`, `QuickMachineNoteBar.jsx`, `SetLoggerFooter.jsx`, `SetLoggerHeader.jsx`, `SetLoggerModals.jsx`, `SetLoggerTargetBanners.jsx`, `SetLoggerWarmup.jsx`, `SetRow.jsx`, `useSetLoggerMachineConfig.js` | `ExerciseRow.jsx` |

### 📁 `src/components/exercise/progression/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `ChartEmptyState.jsx` | 24 | Componente de interfaz (ChartEmptyState) | — | `ExerciseProgressionChart.jsx` |
| `ChartFooter.jsx` | 38 | Componente de interfaz (ChartFooter) | `chartConstants.js` | `ExerciseProgressionChart.jsx` |
| `ChartHeaderControls.jsx` | 333 | Componente de interfaz (ChartHeaderControls) | `chartConstants.js` | `ExerciseProgressionChart.jsx` |
| `ChartLegendAndBanners.jsx` | 153 | Componente de interfaz (ChartLegendAndBanners) | `chartConstants.js` | `ExerciseProgressionChart.jsx` |
| `NextSessionHighlightCard.jsx` | 100 | Componente de interfaz (NextSessionHighlightCard) | — | `ExerciseProgressionChart.jsx` |
| `PeriodStatsSummary.jsx` | 76 | Componente de interfaz (PeriodStatsSummary) | — | `ExerciseProgressionChart.jsx` |
| `ProgressionChartGraph.jsx` | 394 | Componente de interfaz (ProgressionChartGraph) | `StationDot.jsx`, `chartConstants.js` | `ExerciseProgressionChart.jsx` |
| `SessionAuditCard.jsx` | 241 | Componente de interfaz (SessionAuditCard) | `chartConstants.js` | `ExerciseProgressionChart.jsx` |
| `StationDot.jsx` | 79 | Componente de interfaz (StationDot) | `chartConstants.js` | `ProgressionChartGraph.jsx` |
| `TimeframeSelector.jsx` | 64 | Componente de interfaz (TimeframeSelector) | `chartConstants.js` | `ExerciseProgressionChart.jsx` |

### 📁 `src/components/exercise/setlogger/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `QuickMachineNoteBar.jsx` | 201 | Componente de interfaz (QuickMachineNoteBar) | `useSyncedStore.js`, `machineNotesHelper.js` | `SetLogger.jsx` |
| `SetLoggerFooter.jsx` | 83 | Componente de interfaz (SetLoggerFooter) | — | `SetLogger.jsx` |
| `SetLoggerHeader.jsx` | 179 | Componente de interfaz (SetLoggerHeader) | — | `SetLogger.jsx` |
| `SetLoggerModals.jsx` | 95 | Componente de interfaz (SetLoggerModals) | `setLoggerHelpers.js`, `ExerciseFeedbackModal.jsx`, `MachineConfigModal.jsx`, `OverloadScienceModal.jsx`, `PlateCalculatorModal.jsx` | `SetLogger.jsx` |
| `SetLoggerTargetBanners.jsx` | 145 | Componente de interfaz (SetLoggerTargetBanners) | — | `SetLogger.jsx` |
| `SetLoggerWarmup.jsx` | 215 | Componente de interfaz (SetLoggerWarmup) | `setLoggerHelpers.js` | `SetLogger.jsx` |
| `SetRow.jsx` | 178 | Componente de interfaz (SetRow) | `useWorkoutCalculations.js`, `setLoggerHelpers.js`, `SetRowHeader.jsx`, `SetRowInputs.jsx` | `SetLogger.jsx` |
| `SetRowHeader.jsx` | 154 | Componente de interfaz (SetRowHeader) | `setLoggerHelpers.js` | `SetRow.jsx` |
| `SetRowInputs.jsx` | 362 | Componente de interfaz (SetRowInputs) | `machineManager.js`, `setLoggerHelpers.js` | `SetRow.jsx` |

### 📁 `src/components/gamification/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `BodyCompositionModal.jsx` 🔴 | 724 | Componente de interfaz (BodyCompositionModal) | — | `BodyWeightView.jsx`, `PhysiquePredictorCard.jsx` |
| `GamificationDashboard.jsx` | 86 | Componente de interfaz (GamificationDashboard) | `GamifiedHeatmap.jsx`, `PhysiquePredictorCard.jsx`, `StreakAndMetricsCard.jsx`, `XPLevelCard.jsx`, `useGamification.js` | `WorkoutDay.jsx` |
| `GamifiedHeatmap.jsx` | 425 | Componente de interfaz (GamifiedHeatmap) | `UIComponents.jsx` | `GamificationDashboard.jsx` |
| `PhysiquePredictorCard.jsx` | 382 | Componente de interfaz (PhysiquePredictorCard) | `BodyCompositionModal.jsx` | `GamificationDashboard.jsx` |
| `StreakAndMetricsCard.jsx` | 167 | Componente de interfaz (StreakAndMetricsCard) | — | `GamificationDashboard.jsx` |
| `XPLevelCard.jsx` | 158 | Componente de interfaz (XPLevelCard) | — | `GamificationDashboard.jsx` |

### 📁 `src/components/health/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `GoogleHealthConnectCard.jsx` ⚠️ HUÉRFANO | 140 | Componente de interfaz (GoogleHealthConnectCard) | — | **⚠️ 0 usos** |

### 📁 `src/components/history/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `DataBackupModal.jsx` | 214 | Componente de interfaz (DataBackupModal) | `DiagnosticToolsSection.jsx` | `HistoryView.jsx` |
| `DiagnosticToolsSection.jsx` 🔴 | 540 | Componente de interfaz (DiagnosticToolsSection) | `UIComponents.jsx`, `diagnosticLogService.js`, `nativeBridge.js` | `DataBackupModal.jsx` |
| `ExerciseConsistencyAudit.jsx` | 289 | Componente de interfaz (ExerciseConsistencyAudit) | `unifiedExerciseLibrary.js`, `exerciseMatcher.js` | `HistoryChartsView.jsx` |
| `HistoryChartsView.jsx` | 427 | Componente de interfaz (HistoryChartsView) | `ConsistencyHeatmap.jsx`, `ErrorBoundary.jsx`, `UIComponents.jsx`, `ExerciseProgressionChart.jsx`, `ExerciseConsistencyAudit.jsx`, `calorieCalculations.js` | `HistoryView.jsx` |
| `HistoryProgressionView.jsx` | 343 | Componente de interfaz (HistoryProgressionView) | — | `HistoryView.jsx` |
| `HistorySessionCard.jsx` | 150 | Componente de interfaz (HistorySessionCard) | `workoutExportService.js`, `calorieCalculations.js` | `HistoryView.jsx` |

### 📁 `src/components/workout/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `AIAnalysisCard.jsx` | 93 | Componente de interfaz (AIAnalysisCard) | — | `WorkoutDay.jsx` |
| `AddCustomExerciseModal.jsx` | 225 | Componente de interfaz (AddCustomExerciseModal) | `unifiedExerciseLibrary.js` | `WorkoutModals.jsx` |
| `CalendarAdherenceStats.jsx` | 80 | Componente de interfaz (CalendarAdherenceStats) | — | `MonthlyCalendar.jsx` |
| `CalendarDayDetailModal.jsx` | 202 | Componente de interfaz (CalendarDayDetailModal) | — | `MonthlyCalendar.jsx` |
| `CalendarGrid.jsx` | 144 | Componente de interfaz (CalendarGrid) | — | `MonthlyCalendar.jsx` |
| `DeloadMonitoringCard.jsx` | 140 | Componente de interfaz (DeloadMonitoringCard) | — | `WorkoutDay.jsx` |
| `GeneralWarmupBanner.jsx` | 63 | Componente de interfaz (GeneralWarmupBanner) | — | `WorkoutDay.jsx` |
| `MonthlyCalendar.jsx` | 311 | Componente de interfaz (MonthlyCalendar) | `CalendarAdherenceStats.jsx`, `CalendarDayDetailModal.jsx`, `CalendarGrid.jsx`, `useSyncedStore.js` | `WorkoutDay.jsx` |
| `MorningCardioBanner.jsx` | 80 | Componente de interfaz (MorningCardioBanner) | — | `WorkoutDay.jsx` |
| `PendingExercisesBanner.jsx` | 245 | Componente de interfaz (PendingExercisesBanner) | — | `WorkoutDay.jsx` |
| `RoutineActiveView.jsx` | 100 | Componente de interfaz (RoutineActiveView) | — | `RoutineManagerModal.jsx` |
| `RoutineManagerModal.jsx` | 253 | Componente de interfaz (RoutineManagerModal) | `scientificProtocol.js`, `UIComponents.jsx`, `RoutineActiveView.jsx`, `RoutineTextParserView.jsx`, `routineParser.js` | `HistoryView.jsx`, `WorkoutModals.jsx` |
| `RoutineTextParserView.jsx` | 136 | Componente de interfaz (RoutineTextParserView) | — | `RoutineManagerModal.jsx` |
| `SmartRescheduleModal.jsx` 🔴 | 575 | Componente de interfaz (SmartRescheduleModal) | `scientificProtocol.js`, `adaptiveRoutineEngine.js` | `WorkoutModals.jsx` |
| `SundayRecoveryDashboard.jsx` | 287 | Componente de interfaz (SundayRecoveryDashboard) | — | `WorkoutDay.jsx` |
| `TimelineSelector.jsx` | 321 | Componente de interfaz (TimelineSelector) | — | `WorkoutHeader.jsx` |
| `WeekHeader.jsx` ⚠️ HUÉRFANO | 98 | Componente de interfaz (WeekHeader) | — | **⚠️ 0 usos** |
| `WorkoutExerciseList.jsx` | 224 | Componente de interfaz (WorkoutExerciseList) | `exerciseMatcher.js`, `CardioLogger.jsx`, `ExerciseRow.jsx` | `WorkoutDay.jsx` |
| `WorkoutFooterControls.jsx` 🔴 | 685 | Componente de interfaz (WorkoutFooterControls) | — | `WorkoutDay.jsx` |
| `WorkoutHeader.jsx` | 294 | Componente de interfaz (WorkoutHeader) | `exerciseMatcher.js`, `TimelineSelector.jsx`, `ThemeContext.jsx` | `WorkoutDay.jsx` |
| `WorkoutLiveStats.jsx` | 96 | Componente de interfaz (WorkoutLiveStats) | — | `WorkoutDay.jsx` |
| `WorkoutModals.jsx` | 115 | Componente de interfaz (WorkoutModals) | `scientificProtocol.js`, `GlosarioModal.jsx`, `AddCustomExerciseModal.jsx`, `RoutineManagerModal.jsx`, `SmartRescheduleModal.jsx` | `WorkoutDay.jsx` |

### 📁 `src/contexts/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `AuthContext.jsx` | 36 | Contexto global de estado (AuthContext) | `firebase.js` | `App.jsx`, `HistoryView.jsx`, `LoginScreen.jsx`, `WorkoutDay.jsx`, `useSyncedStore.js`, `useWorkoutHistory.js` |
| `GlobalTimerContext.jsx` | 200 | Contexto global de estado (GlobalTimerContext) | `nativeBridge.js` | `App.jsx`, `ExerciseRow.jsx`, `RestTimer.jsx` |
| `ThemeContext.jsx` | 68 | Contexto global de estado (ThemeContext) | — | `App.jsx`, `WorkoutHeader.jsx` |

### 📁 `src/hooks/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `useGamification.js` | 210 | Hook de React (useGamification) | `gamificationCalculations.js`, `useSyncedStore.js` | `GamificationDashboard.jsx` |
| `useIndexedDB.js` ⚠️ HUÉRFANO | 6 | Retrocompatibilidad: Re-exportar useSyncedStore como useIndexedDB | `useSyncedStore.js` | **⚠️ 0 usos** |
| `useSyncedStore.js` 🔴 | 545 | Hook de React (useSyncedStore) | `AuthContext.jsx`, `dataGuardian.js`, `diagnosticLogService.js`, `firebase.js`, `storeSyncHelper.js` | `BodyWeightView.jsx`, `ExerciseRow.jsx`, `HistoryView.jsx`, `GymMembershipReminder.jsx`, `ExerciseSwap.jsx`, `QuickMachineNoteBar.jsx`, `MonthlyCalendar.jsx`, `useSetLoggerMachineConfig.js` (+7) |
| `useWorkoutHistory.js` | 166 | Hook de React (useWorkoutHistory) | `AuthContext.jsx`, `dataGuardian.js`, `firebase.js` | `BodyWeightView.jsx`, `HistoryView.jsx`, `useWorkoutDayState.js` |

### 📁 `src/hooks/cardio/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `cardioStateHelper.js` | 171 | Hook de React (cardioStateHelper) | — | `TreadmillDualPhase.jsx`, `TreadmillSection.jsx`, `WatchCalibrationSection.jsx`, `useCardioState.js` |
| `useCardioState.js` 🔴 | 457 | Hook de React (useCardioState) | `cardioStateHelper.js`, `calorieCalculations.js` | `CardioLogger.jsx`, `BikeSection.jsx`, `EllipticalSection.jsx`, `RowerSection.jsx` |
| `useCardioTimer.js` | 87 | Hook de React (useCardioTimer) | — | `CardioLogger.jsx` |

### 📁 `src/hooks/charts/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `useProgressionChartData.js` | 158 | Hook de React (useProgressionChartData) | `exerciseMatcher.js`, `chartConstants.js`, `progressionDataHelper.js`, `progressionProjections.js` | `ExerciseProgressionChart.jsx` |
| `useProgressionChartState.js` | 97 | Hook de React (useProgressionChartState) | — | `ExerciseProgressionChart.jsx` |

### 📁 `src/hooks/exercise/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `useSetLoggerMachineConfig.js` | 109 | Hook de React (useSetLoggerMachineConfig) | `useWorkoutCalculations.js`, `useSyncedStore.js` | `SetLogger.jsx` |

### 📁 `src/hooks/workout/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `useCustomExerciseManager.js` | 233 | Hook de React (useCustomExerciseManager) | `unifiedExerciseLibrary.js` | `useWorkoutDayState.js` |
| `useDeloadManager.js` | 97 | Hook de React (useDeloadManager) | `useSyncedStore.js`, `adaptiveRoutineEngine.js` | `useWorkoutDayState.js` |
| `useRoutineConfig.js` 🔴 | 495 | Hook de React (useRoutineConfig) | `scientificProtocol.js`, `machineManager.js`, `useSyncedStore.js`, `cleanSlateService.js`, `adaptiveRoutineEngine.js`, `pendingExercisesDetector.js`, `skippedExercisesHelper.js` | `useWorkoutDayState.js` |
| `useSessionArchiver.js` | 319 | Hook de React (useSessionArchiver) | `useWorkoutCalculations.js`, `exerciseMatcher.js`, `sessionDataHelper.js` | `useWorkoutSession.js` |
| `useSessionUpdater.js` | 209 | Hook de React (useSessionUpdater) | `diagnosticLogService.js` | `useWorkoutSession.js` |
| `useWorkoutAIAndExports.js` | 397 | Hook de React (useWorkoutAIAndExports) | `useWorkoutCalculations.js`, `exerciseMatcher.js`, `workoutExportService.js`, `aiPromptGenerator.js` | `useWorkoutDayState.js` |
| `useWorkoutDayState.js` | 133 | Hook de React (useWorkoutDayState) | `useSyncedStore.js`, `useWorkoutHistory.js`, `useCustomExerciseManager.js`, `useDeloadManager.js`, `useRoutineConfig.js`, `useWorkoutAIAndExports.js`, `useWorkoutSession.js`, `sessionDataHelper.js` | `WorkoutDay.jsx` |
| `useWorkoutSession.js` | 385 | Hook de React (useWorkoutSession) | `exerciseMatcher.js`, `useSyncedStore.js`, `useSessionArchiver.js`, `useSessionUpdater.js`, `calorieCalculations.js`, `sessionDataHelper.js` | `useWorkoutDayState.js` |

### 📁 `src/services/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `backupService.js` 🔴 | 679 | Servicio de infraestructura/persistencia (backupService) | `scientificProtocol.js`, `unifiedExerciseLibrary.js`, `firebase.js`, `storeSyncHelper.js` | `HistoryView.jsx`, `cleanSlateService.js` |
| `cleanSlateService.js` | 59 | SERVICIO CLEAN SLATE & PURGA DE CONFIGURACIONES OBSOLETAS Elimina residuos de órdenes antiguos, rutinas desfasadas y swaps huérfanos | `backupService.js`, `firebase.js` | `useRoutineConfig.js` |
| `dataGuardian.js` | 112 | SERVICIO DATA GUARDIAN — PROTECCIÓN ACTIVA CONTRA PÉRDIDA MASIVA DE DATOS Intercepta y bloquea cualquier intento anómalo de reducir datasets críticos en >50%, | — | `useSyncedStore.js`, `useWorkoutHistory.js` |
| `diagnosticLogService.js` 🔴 | 794 | Servicio de infraestructura/persistencia (diagnosticLogService) | `scientificProtocol.js`, `firebase.js` | `App.jsx`, `ErrorBoundary.jsx`, `DiagnosticToolsSection.jsx`, `useSyncedStore.js`, `useSessionUpdater.js`, `main.jsx`, `nativeBridge.js`, `otaUpdater.js` |
| `firebase.js` | 69 | Servicio de infraestructura/persistencia (firebase) | `nativeBridge.js` | `AuthContext.jsx`, `useSyncedStore.js`, `useWorkoutHistory.js`, `backupService.js`, `cleanSlateService.js`, `diagnosticLogService.js`, `migrationService.js` |
| `migrationService.js` | 360 | SERVICIO DE MIGRACIÓN CENTRALIZADA (FASE 2: FUENTE ÚNICA DE VERDAD) Registra el estado de migraciones en Firestore (users/{uid}/meta/migrations), | `firebase.js`, `storeSyncHelper.js` | `App.jsx` |
| `nativeBridge.js` | 254 | Servicio de infraestructura/persistencia (nativeBridge) | `useSyncedStore.js`, `diagnosticLogService.js`, `otaUpdater.js` | `App.jsx`, `DiagnosticToolsSection.jsx`, `GlobalTimerContext.jsx`, `firebase.js` |
| `otaUpdater.js` | 146 | Servicio de infraestructura/persistencia (otaUpdater) | `diagnosticLogService.js` | `nativeBridge.js` |
| `storeSyncHelper.js` | 347 | Determina si un valor es un objeto plano editable (no null, array ni Date). | — | `useSyncedStore.js`, `backupService.js`, `migrationService.js` |
| `workoutExportService.js` | 227 | Servicio de Exportación y Sincronización de Entrenamientos Soporta: | — | `HistorySessionCard.jsx`, `useWorkoutAIAndExports.js` |

### 📁 `src/utils/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `adaptiveRoutineEngine.js` 🔴 | 716 | MOTOR DE RUTINAS ADAPTATIVAS Y DELOAD CLÍNICO Adonis Tracker / Coach V2 (Schoenfeld, Israetel, Helms) | `scientificProtocol.js` | `SmartRescheduleModal.jsx`, `useDeloadManager.js`, `useRoutineConfig.js` |
| `aiPromptGenerator.js` | 263 | Módulo (aiPromptGenerator) | `useWorkoutCalculations.js`, `exerciseMatcher.js` | `useWorkoutAIAndExports.js` |
| `calorieCalculations.js` 🔴 | 509 | Motor Fisiológico Científico de Gasto Energético (Kcal) para Entrenamiento de Fuerza y Cardio Basado en: | — | `HistoryChartsView.jsx`, `HistorySessionCard.jsx`, `useCardioState.js`, `useWorkoutSession.js` |
| `machineNotesHelper.js` | 95 | Módulo (machineNotesHelper) | `exerciseMatcher.js` | `MachineConfigModal.jsx`, `QuickMachineNoteBar.jsx` |
| `pendingExercisesDetector.js` | 213 | DETECTOR Y RECUPERADOR DE EJERCICIOS PENDIENTES / INCOMPLETOS Adonis Tracker / Coach V2 (Clinical Hypertrophy & Volume Balance) | — | `useRoutineConfig.js` |
| `routineParser.js` | 218 | Módulo (routineParser) | `unifiedExerciseLibrary.js` | `RoutineManagerModal.jsx` |
| `sessionDataHelper.js` | 285 | Módulo (sessionDataHelper) | `useWorkoutCalculations.js` | `HistoryView.jsx`, `useSessionArchiver.js`, `useWorkoutDayState.js`, `useWorkoutSession.js` |
| `skippedExercisesHelper.js` | 59 | Utilidades puras para gestionar omisiones temporales de ejercicios (`skippedExercises`) acotadas al día calendario (`YYYY-MM-DD`) sin bloquear semanas posteriores. | — | `useRoutineConfig.js` |
| `uiSessionPersistence.js` | 72 | Módulo (uiSessionPersistence) | — | `BodyWeightView.jsx`, `ExerciseRow.jsx`, `WorkoutDay.jsx` |

### 📁 `src/utils/charts/`

| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |
|---|---:|---|---|---|
| `chartConstants.js` | 39 | PALETA DE ALTO CONTRASTE CON TONOS TOTALMENTE DIFERENCIADOS (SIN VARIANTES CLARAS/OSCURAS CONFUSAS) | — | `ExerciseProgressionChart.jsx`, `ChartFooter.jsx`, `ChartHeaderControls.jsx`, `ChartLegendAndBanners.jsx`, `ProgressionChartGraph.jsx`, `SessionAuditCard.jsx`, `StationDot.jsx`, `TimeframeSelector.jsx` (+1) |
| `progressionDataHelper.js` | 402 | Módulo (progressionDataHelper) | `useWorkoutCalculations.js`, `exerciseMatcher.js` | `useProgressionChartData.js` |
| `progressionProjections.js` | 156 | Módulo (progressionProjections) | `useWorkoutCalculations.js` | `useProgressionChartData.js` |
| `progressionScales.js` | 57 | Dominios dinámicos según la escala vertical seleccionada para el Eje Y de Cargas (lbs) | — | `ExerciseProgressionChart.jsx` |
| `progressionStatsHelper.js` | 256 | Módulo (progressionStatsHelper) | `useWorkoutCalculations.js`, `exerciseMatcher.js`, `machineManager.js` | `ExerciseProgressionChart.jsx` |
