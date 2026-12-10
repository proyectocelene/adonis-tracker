# 🗺️ ROADMAP — Optimización Adonis Tracker / Coach V2

> Documento vivo. **Cada chat de IA lo lee al iniciar y lo actualiza al terminar.**
> Regla: 1 chat = 1 fase = 1 rama git. Nunca pegar el JSON de backup en el chat.

| Fase | Objetivo | Herramienta | Modo | Rama | Estado |
|---|---|---|---|---|---|
| 0 | Auditoría, backup, docs para IA | Quick | Smart | — | ✅ Hecha (2026-11-22) · ⏳ falta backup fresco + commit del usuario |
| 1 | Detener pérdida de datos | Antigravity | Planning + modelo más potente, razonamiento alto | `fix/perdida-datos` | ✅ Hecha (2026-11-22) |
| 2 | Fuente única de verdad de datos | Antigravity | Planning + alto | `refactor/fuente-unica-datos` | ✅ Hecha (2026-11-22) |
| 3 | Tests, CI, Firestore rules | Antigravity | Planning + medio | `chore/estabilidad` | ✅ Hecha (2026-11-22) |
| 4 | Dividir archivos gigantes (1 archivo por chat) | Antigravity | Planning + alto | `refactor/<archivo>` | ✅ Hecha (4a: ✅, 4b: ✅, 4c: ✅, 4d: ✅) |
| 5 | UI para uso en el gym | Quick (mockup) → Antigravity (implementación) | Balanced / Fast | `ui/<pantalla>` | ✅ Hecha (2026-12-10) |
| ✔ | Revisión al cierre de cada fase | Quick, chat "Revisor Adonis" | Smart | — | — |

---

## FASE 0 — Resultados de la auditoría (2026-11-22)

### Estado del repositorio
- Rama `main`. Último commit: 2026-11-18 20:41 — *"feat(ui/pwa): optimizaciones mobile-native en Android…"*.
- ~39,000 líneas de código propio. Archivos más grandes: `unifiedExerciseLibrary.js` (2,724), `WorkoutDay.jsx` (2,306), `scientificProtocol.js` (2,143), `CardioLogger.jsx` (2,110), `ExerciseProgressionChart.jsx` (1,885), `exerciseMatcher.js` (1,723), `SetLogger.jsx` (1,463).
- `.gitignore` ✅ ya excluye `base de datos pruebas/` y `*Backup*.json`.
- Docs para IA corregidos: `AGENTS.md` (rutas rotas `Dr. Donato/...` → relativas, + reglas de seguridad de datos + flujo por chat), `GEMINI.md` (rutas, React 19, orden de lectura), `AI_INSTRUCTIONS_PROJECT_CONTEXT.md` (React 19).

### Auditoría del único backup encontrado
Archivo: `base de datos pruebas/COACH_V2_Backup_Total_Firebase_2026-09-17.json` (1.1 MB)

| Métrica | Valor |
|---|---|
| Fecha de exportación | **2026-09-17** → ⚠️ **más de 2 meses de antigüedad** |
| Cuenta | `donato.mp3@gmail.com` (uid `6TZZ3E…`) |
| Sesiones totales | 60 (IDs únicos, sin duplicados fecha+día ✅) |
| Sesiones reales con ejercicios | **32** (2026-08-12 → 2026-09-15), 743 series, 668,390 de volumen |
| Sesiones sintéticas de prueba | **22** (jul-13 → ago-10, 1 serie @ 1000, sin ejercicios) — basura de pruebas |
| Días descanso / perdidos | 3 / 3 |
| Peso corporal | 10 registros · composición corporal 25 campos · machineConfigs 30 |

### 🔴 Hallazgos nuevos de la Fase 0
1. **Prueba directa del bug de purga:** el backup contiene en IndexedDB las banderas `coachv2_protocol_adonis_2026_09_07_clean_guest` y `coachv2_purge_active_v7_guest`. Las banderas se calculan con `currentUser?.uid || 'guest'` → la bandera de *guest* no protege al usuario logueado (y viceversa), así que las purgas de `App.jsx` **se ejecutan de nuevo** al cambiar de estado de sesión, en cada dispositivo/navegador nuevo y tras cualquier limpieza de localStorage. `PURGE_ACTIVE_V7` escribe `{}` en Firestore **sin merge** sobre `coachv2_active_workouts` → **borra el entrenamiento en curso en la nube**.
2. **El backup está incompleto:** el backup de septiembre no trae `coachv2_machine_profiles` (el exportador actual ya lo incluye, `backupService.js:177`), y el exportador actual **sigue sin incluir** `coachv2_deload_active`, `coachv2_deload_cycle_config`, `coachv2_week_split_override` ni `coachv2_dismissed_pending_alerts`. Un "restore" (que borra todo primero) **pierde esos datos para siempre**.
3. **API key expuesta:** `coachv2_deepseek_api_key` se guarda en Firestore y viaja dentro de los backups JSON. Debe excluirse del backup y, idealmente, rotarse.
4. Hay dos nombres de clave para la API key: los datos guardados usan `coachv2_deepseek_api_key`, pero el código actual (`WorkoutDay.jsx:56`) lee `coachv2_deepseek_apikey` → la key guardada antes quedó huérfana (la app no la encuentra).

### ⏳ Pendiente del usuario para cerrar la Fase 0
- [ ] Abrir la app (con la cuenta correcta) → Historial → Exportar **backup total nuevo** → guardarlo en `base de datos pruebas/`.
- [ ] Commit de seguridad: `git add . && git commit -m "docs: fase 0 - auditoria, reglas de seguridad y roadmap"`.
- [ ] (Opcional) Pedir a Quick que audite el backup nuevo y lo compare con el de septiembre para medir cuántos datos se han perdido.
- [ ] Rotar la API key de DeepSeek.

---

## FASE 1 — Detener la pérdida de datos (✅ Hecha 2026-11-22)
**Dónde:** Antigravity · chat `01-perdida-datos` · Planning · Rama: `fix/perdida-datos`.

### Resultados y Cambios Implementados:
- [x] **Tarea A:** Purgas de arranque eliminadas de `App.jsx` (`PROTOCOL_V3_FLAG` y `PURGE_ACTIVE_V7` removidos al 100%). Ningún código de arranque escribe en Firestore sin `{ merge: true }`.
- [x] **Tarea B:** `mergeStoreValues` en `storeSyncHelper.js` reescrito. Un valor vacío (`{}`, `[]`, `null`) NUNCA borra datos poblados. Borrado explícito controlado con marca `{ __cleared: true, clearedAt }` comparado contra timestamps. Los metadatos internos son purgados con `stripInternalMetadata` para que jamás contaminen `Object.keys()` en el estado de React. Soporta metadatos de documentos de Firestore (`extractMetadataFromDoc`) para propagación segura de Clean Slate entre dispositivos.
- [x] **Tarea C:** `useIndexedDB.js` implementa `isLoadedRef` y cola `pendingQueueRef`. `setValue` se encola mientras `isLoading === true`; `initialValue` nunca se persiste automáticamente ni en IndexedDB ni en Firestore. `initialValueRef` utilizado para desacoplar el hook y evitar ciclos infinitos de renderizado en React 19. Las escrituras normales registran explícitamente `__cleared: false` con `{ merge: true }`.
- [x] **Tarea D:** `backupService.js` exporta todas las claves `coachv2_*` (`deload_*`, `machine_profiles`, `week_split_override`, `dismissed_pending_alerts`, etc.) y purga credenciales de API (`stripSensitiveBackupKeys`). `restoreFullDatabase` centraliza la creación de un auto-backup de seguridad previo (sin contaminar IndexedDB), valida que el archivo no esté vacío antes de tocar Firestore, realiza upsert por lotes con `writeBatch` (lotes de 400 con `{ merge: true, __cleared: false }`) SIN borrar previamente la base de datos, y solo depura huérfanos si se restauraron registros y tras verificar que las escrituras fueron exitosas (excluyendo estrictamente claves sensibles/locales).
- [x] **Tarea E:** `ModalProvider` en `UIComponents.jsx` soporta `requireWord: 'BORRAR'`. Acciones destructivas ("Reset Total" en `HistoryView.jsx`, "Clean Slate" y "Restablecer a Oficial" en `cleanSlateService.js` / `WorkoutDay.jsx`, "Restaurar Backup") descargan backup previo y bloquean el botón de confirmación hasta escribir exactamente `BORRAR`.
- [x] **Tarea F:** `navigator.storage.persist()` activado en `App.jsx` para solicitar persistencia de almacenamiento al navegador y prevenir desalojo de IndexedDB.
- [x] **Tarea G:** `dataGuardian.js` creado e integrado en `useIndexedDB.js` y `useWorkoutHistory.js`. Intercepta y bloquea de forma segura cualquier reducción anómala >50% o vaciado total de datasets críticos (`coachv2_history`, configuraciones, métricas), sin lanzar excepciones no capturadas que congelen React. Escucha activa de `adonis_guardian_blocked` en `App.jsx` para alertar al usuario de forma no intrusiva.
- [x] **Tarea H:** API key de DeepSeek unificada a `coachv2_deepseek_api_key`. Migración automática en `App.jsx`, clave local exclusiva en IndexedDB (excluida de la sincronización de Firestore en `syncService.js` y de los backups en `backupService.js`).

---

## FASE 2 — Fuente única de verdad (✅ Hecha 2026-11-22)
**Dónde:** Antigravity · chat `02-arquitectura-datos` · Planning + alto · Rama: `refactor/fuente-unica-datos`.

### Resultados y Cambios Implementados:
- [x] **Capa offline/online consolidada:** Firestore configurado con `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` como ÚNICA fuente de verdad. Se eliminaron el espejo paralelo en `idb-keyval` y las colas outbox manuales (`coachv2_outbox_${uid}`, `coachv2_store_outbox_${uid}`).
- [x] **Soft-delete universal en `history`:** Borrado de sesiones implementado mediante marca `{ deletedAt: nowIso, updatedAt: nowIso }` con `{ merge: true }`. Las sesiones eliminadas en un dispositivo jamás resucitan en otro que sincronice offline posteriormente.
- [x] **Aislamiento estricto de credenciales:** API key de DeepSeek aislada exclusivamente en `idb-keyval` local con namespace por usuario (`coachv2_${uid}_deepseek_api_key`), excluida 100% de Firestore y de los backups. `coachv2_theme` preservado en `localStorage` para prevenir FOUC.
- [x] **Registro de migraciones en Firestore (`users/{uid}/meta/migrations`):** Se eliminaron las banderas volátiles en `localStorage`. La migración `v2_single_source_of_truth` se registra en la nube y se ejecuta solo con conexión verificada en el servidor sin sobreescribir datos más nuevos (`mergeStoreValues`).
- [x] **Drenado multi-dispositivo y limpieza de espejos:** `migrationService.js` drena colas outbox remanentes en cada dispositivo antes de purgar claves espejo obsoletas en `idb-keyval`.
- [x] **Hook unificado `useSyncedStore(key, initialValue)`:** Creado en `src/hooks/useSyncedStore.js` con suscripción directa `onSnapshot` a `users/{uid}/store/{key}`. Mantiene `initialValueRef`, cola de carga `isLoadedRef`, y `dataGuardian`. Maneja transparentemente Clean Slate persistiendo `__cleared: true` y `clearedAt` mientras entrega el valor limpio a React.
- [x] **Retrocompatibilidad total:** `useIndexedDB.js` y `useLocalStorage.js` re-exportan `useSyncedStore`. Los 8 componentes consumidores (`BodyWeightView`, `ExerciseRow`, `HistoryView`, `WorkoutDay`, `GymMembershipReminder`, `SetLogger`, `MonthlyCalendar`, `useGamification`) fueron migrados directamente a `useSyncedStore`.
- [x] **Logout limpio:** En `useWorkoutHistory.js`, cuando `currentUser` pasa a `null`, el estado en memoria se reinicia a `[]` sin disparar falsas alertas de DataGuardian.
- [x] **`backupService.js` como fuente única:** `exportFullDatabase` y `exportWorkoutHistory` leen directamente de Firestore (filtrando `!s.deletedAt`) sin mezclar volcados locales antiguos. `restoreFullDatabase` aplica upsert con `deletedAt: null`, soft-delete a sesiones huérfanas y elimina escrituras espejo a `idb-keyval`.
- [x] **Validación y compilación:** Script temporal de verificación ejecutado con éxito total contra el backup maestro del 2026-11-22 (113 sesiones, 171 machineConfigs, 146 profiles, 9 pesos, 25 bioimpedancia, soft-delete, DataGuardian y exclusión de API keys). `npm run build` limpio y optimizado con PWA.

## FASE 3 — Estabilidad (✅ Hecha 2026-11-22)
**Dónde:** Antigravity · chat `03-estabilidad` · Planning + medio · Rama: `chore/estabilidad`.

### Resultados y Cambios Implementados:
- [x] **Linting Funcional (`package.json`):** Script corregido a `"lint": "oxlint"` aprovechando la configuración de `.oxlintrc.json`. Ejecución limpia sobre 99 archivos en ~40ms con 0 errores.
- [x] **Vitest y Suite de Pruebas Unitarias (57 tests en 6 suites):**
  - `vitest.config.js` y `tests/setup.js` configurados con aislamiento 100% de Node.js mockeando `firebase.js` y `idb-keyval` (sin dependencias de red ni fugas de disco).
  - `storeSyncHelper.test.js`: Validación de `mergeStoreValues` (el vacío nunca sobreescribe datos poblados), borrado explícito con `__cleared: true` y timestamps, y purga de metadatos con `stripInternalMetadata` y `extractMetadataFromDoc`.
  - `dataGuardian.test.js`: Bloqueo preventivo de reducciones anómalas >50%, bloqueo de vaciado total, bypass controlado con `__approvedDrop` / `__cleared`, conteo seguro y emisión de alertas de evento.
  - `backupService.test.js`: Purga recursiva de credenciales y API keys (`stripSensitiveBackupKeys`) y saneamiento cronológico/fechas de sesiones (`sanitizeWorkoutHistory`).
  - `exerciseMatcher.test.js`: Resolución de códigos canónicos de 3 segmentos (`[GRUPO-MÁQUINA-ESPEC]`), mapeo de retrocompatibilidad desde códigos legados, aislamiento biomecánico estricto (no mezcla de variantes de máquinas vs libres) y extracción de récords históricos (`getHistoricalRecordsForExercise`).
  - `workoutCalculations.test.js`: Fórmula de Epley de 1RM, tonelaje acumulado de volumen (bilateral y unilateral por extremidad con conversión de kg a lbs), clasificación unilateral y cálculo de RPE promedio.
  - `cleanSyntheticSessions.test.js`: Detección clínica de sesiones sintéticas de prueba de julio/agosto sin ejercicios reales.
- [x] **CI/CD Blindado en GitHub Actions (`.github/workflows/deploy.yml`):**
  - Pipeline en 2 etapas: Job `build` obligatorio que ejecuta secuencialmente `npm ci`, `npm run lint`, `npm test` y `npm run build`.
  - Si cualquiera de los 3 pasos falla, el job falla y el despliegue queda completamente cancelado.
  - Soporte para `pull_request` hacia `main` ejecutando validaciones de CI; despliegue a GitHub Pages restringido exclusivamente a eventos que no sean PR (`push` a `main` o `workflow_dispatch`).
- [x] **Reglas de Seguridad de Cloud Firestore (`firestore.rules` y `firebase.json`):**
  - Autoradas mediante el subagente mandatorio `firestore-rules-author`.
  - Default deny absoluto en la raíz (`match /{document=**} { allow read, write: if false; }`).
  - Aislamiento multi-tenant estricto: cada usuario autenticado SOLO puede leer/escribir sus propios documentos y subcolecciones bajo `users/{userId}/**` validando `request.auth != null && request.auth.uid == userId`.
- [x] **Preservación Segura de Sesiones Sintéticas (`scripts/cleanSyntheticSessions.js`):**
  - Utilidad opcional aislada sin credenciales hardcodeadas, limpia ante `oxlint` y configurada en modo `--dry-run` por defecto. No se ejecutó ningún borrado automático en la base de datos de producción.
- [x] **Validación 100% en verde:**
  - `npm run lint`: 0 errores.
  - `npm test`: 57 tests superados (6 archivos, ~0.5s).
  - `npm run build`: Compilación limpia de producción en 1.1s con Service Worker PWA generado.

## FASE 4 — Dividir archivos gigantes (un chat por archivo)
**Dónde:** Antigravity · `04a-workoutday`, `04b-cardiologger`, `04c-progressionchart`, `04d-setlogger` · Planning + alto.

### FASE 4a — Dividir `WorkoutDay.jsx` (✅ Hecha 2026-11-22)
**Rama:** `refactor/workoutday`
- **Resultados de arquitectura:**
  - `WorkoutDay.jsx` reducido de **2,291 líneas a 373 líneas** como un orquestador declarativo y liviano.
  - Ningún archivo nuevo o modificado supera las 400 líneas (todos entre 55 y 382 líneas).
  - Cero duplicación de listeners: cada clave `coachv2_*` vive en un único hook dueño y se inyecta limpiamente a hooks hermanos.
- **Módulos creados en `src/hooks/workout/`:**
  - `useWorkoutDayState.js` (120 líneas): Coordinador maestro de estado.
  - `useDeloadManager.js` (115 líneas): Manejo clínico del ciclo de 7 días de descarga, alertas y fatiga.
  - `useRoutineConfig.js` (382 líneas): Rutina activa, semana del mesociclo, orden, swaps y resets protegidos con `"BORRAR"`.
  - `useWorkoutSession.js` (319 líneas): Fusión profunda segura de borrador e historial, reloj reactivo y cálculo metabólico.
  - `useSessionUpdater.js` (168 líneas): Mutaciones en caliente de series, cardio y metadatos con auto-detección de inicio.
  - `useSessionArchiver.js` (237 líneas): Lógica de finalización, limpieza, guardado de descansos/faltas y domingos NEAT.
  - `useCustomExerciseManager.js` (229 líneas): Formulario y lógica de ejercicios personalizados (temporales de hoy vs fijos).
  - `useWorkoutAIAndExports.js` (363 líneas): Análisis matemático Epley, exportaciones TCX/JSON y Workout Card.
- **Módulos auxiliares creados:**
  - `src/utils/sessionDataHelper.js` (137 líneas): Funciones puras de cálculo de volumen, 1RM, peso y matching de historial.
  - `src/components/workout/MorningCardioBanner.jsx` (79 líneas): Acceso rápido al protocolo matutino de remo/cardio.
  - `src/components/workout/GeneralWarmupBanner.jsx` (55 líneas): Paso 0 de calentamiento general interactivo.
  - `src/components/workout/AIAnalysisCard.jsx` (78 líneas): Tarjeta de resultados de sobrecarga/descarga.
  - `src/components/workout/WorkoutModals.jsx` (115 líneas): Reagrupación de modales secundarios.
- **Calidad y estabilidad:**
  - `oxlint`: **0 warnings y 0 errores** en todos los 14 archivos tocados (warnings globales del proyecto reducidos de 246 a 208).
  - `vitest`: 57 tests unitarios en verde (6 suites, ~2s).
  - `vite build`: Compilación limpia de producción en 3.08s con Service Worker PWA generado.

### FASE 4b — Dividir `CardioLogger.jsx` (✅ Hecha 2026-11-22)
**Rama:** `refactor/cardiologger`
- **Resultados de arquitectura:**
  - `CardioLogger.jsx` reducido de **2,110 líneas a 382 líneas** como un orquestador declarativo y liviano.
  - Ningún archivo nuevo o modificado supera las 400 líneas (todos entre 47 y 388 líneas).
  - Estabilidad de `exerciseData`: uso de constante de módulo `EMPTY_EXERCISE_DATA = {}` para evitar re-disparos innecesarios del `useEffect`.
  - Preservación estricta de `rpe`: variable `rowRpe` conectada al ciclo de `notifyChange` sin sobreescribir datos existentes y eliminando variables muertas.
- **Módulos creados en `src/hooks/cardio/`:**
  - `cardioStateHelper.js` (61 líneas): Funciones puras de resolución de máquina (`resolveInitialMachineType`), etiquetas legibles, saneamiento de inputs y duración efectiva.
  - `useCardioTimer.js` (47 líneas): Cronómetro integrado con intervalo reactivo, formateo MM:SS, pausa, reinicio e inyección al registro oficial.
  - `useCardioState.js` (388 líneas): Estado completo de cardio (remo, caminadora, bici, elíptica, reloj, consenso y setup), sincronización reactiva y cómputo de métricas ACSM en vivo.
- **Módulos creados en `src/components/cardio/`:**
  - `CardioHeader.jsx` (116 líneas): Cabecera vibrante del acordeón, badges de estado/energía, toggle completado y chevron.
  - `CardioMachineSelector.jsx` (89 líneas): Selector segmentado de 4 aparatos aeróbicos.
  - `RowerSection.jsx` (363 líneas): Panel de remo: ventana matutina (regla 6h), Opción A (HIIT + sprints) vs B (NEAT), Damper, SPM, Metros, Split /500m.
  - `TreadmillSection.jsx` (219 líneas): Panel de caminadora: selector de modo bifásico vs simple y modo simple con accesos rápidos.
  - `TreadmillDualPhase.jsx` (303 líneas): Protocolo bifásico: Fase A inclinada, Fase B plano y resumen consolidado con desnivel.
  - `BikeSection.jsx` (135 líneas): Bicicleta estática ergómetro: RPM, resistencia, velocidad, distancia y cálculo en vivo de Watts.
  - `EllipticalSection.jsx` (103 líneas): Elíptica sólo piernas: banner explicativo, zancadas SPM, resistencia y distancia.
  - `WatchCalibrationSection.jsx` (323 líneas): Pulsaciones (promedio/máxima), diagnóstico Zona 2 (FATmax), calibración tripartita (ACSM, Reloj, Máquina, Consenso) y notas/setup.
  - `CardioTimerTab.jsx` (87 líneas): Subpestaña 2 del cronómetro con reloj digital grande, controles e inyección oficial.
  - `CardioScienceTab.jsx` (136 líneas): Subpestaña 3 con guía fisiológica clínica (AMPK vs mTOR, protocolo bifásico, ecuaciones ACSM).
- **Calidad y estabilidad:**
  - `oxlint`: **0 warnings y 0 errores** en todos los 14 archivos tocados (warnings globales del proyecto reducidos de 208 a 185).
  - `vitest`: 57 tests unitarios en verde (6 suites, ~0.5s).
  - `vite build`: Compilación limpia de producción en 1.04s con Service Worker PWA generado.

### FASE 4c — Dividir `ExerciseProgressionChart.jsx` (✅ Hecha 2026-11-22)
**Rama:** `refactor/progressionchart`
- **Resultados de arquitectura:**
  - `ExerciseProgressionChart.jsx` reducido de **1,885 líneas a 148 líneas** (~92% reducción) como un orquestador declarativo y liviano.
  - Ningún archivo nuevo o modificado supera las 400 líneas (todos entre 23 y 393 líneas).
  - Estabilidad referencial en props por defecto con `EMPTY_ARRAY = []` y `EMPTY_OBJECT = {}`.
  - Preservación exacta de la interactividad de hover (`hoveredPoint`) y fijado (`pinnedPoint`), y las alturas de `ResponsiveContainer` para prevenir colapsos.
- **Módulos creados en `src/utils/charts/`:**
  - `chartConstants.js` (38 líneas): Paleta `PROGRESSION_COLORS`, opciones de timeframe, modos de carga y objetos vacíos congelados.
  - `progressionScales.js` (56 líneas): Dominios dinámicos YAxis (cargas y tonelaje) con holguras fisiológicas del 15% y 20%.
  - `progressionProjections.js` (147 líneas): Cálculo científico de tasa miofibrilar y proyección a +1 ses, +2 ses, +1m, +3m, +6m con microcargas.
  - `progressionDataHelper.js` (383 líneas): Parsing de reps, detección de estaciones, formato de fechas, normalización de series de hoy, ventanas continuas de Deload y filtro temporal.
- **Módulos creados en `src/hooks/charts/`:**
  - `useProgressionChartState.js` (89 líneas): Estado de filtros, visibilidad de curvas, persistencia segura en `localStorage` y puntos fijados/hover.
  - `useProgressionChartData.js` (156 líneas): Pipeline memoizado de datos reales y proyecciones miofibrilares.
- **Módulos creados en `src/components/exercise/progression/`:**
  - `StationDot.jsx` (78 líneas): Glifos SVG diferenciados por estación (mancuerna, polea, Smith, discos, máquina) y aura de Deload.
  - `ChartEmptyState.jsx` (23 líneas): Estado visual cuando el ejercicio no tiene historial previo.
  - `ChartHeaderControls.jsx` (332 líneas): Cabecera con título dinámico, meta de reps, alcance (Familia vs Máquina), Cargas vs Tonelaje y toggles de curvas.
  - `TimeframeSelector.jsx` (63 líneas): Barra de pastillas para resolución temporal del Eje X (`5 Ses` a `Siempre`) con conteo de sesiones.
  - `ChartLegendAndBanners.jsx` (152 líneas): Banner de consolidación de familia biomecánica y guía de colores/hipertrofia.
  - `ProgressionChartGraph.jsx` (393 líneas): Gráfica Recharts `ComposedChart` con doble eje Y, 7 gradientes SVG, `ReferenceArea` y `CustomTooltipReceiver`.
  - `SessionAuditCard.jsx` (253 líneas): Tarjeta de auditoría inferior con 4 KPIs (Carga Pico, Prom Ponderado, Reps Top/Prom, Tonelaje/1RM), desglose de series y notas.
  - `ChartFooter.jsx` (37 líneas): Resumen de último pico, récord histórico y último promedio ponderado.
- **Calidad y estabilidad:**
  - `oxlint`: **0 warnings y 0 errores** en todos los 15 archivos tocados (warnings globales del repo bajan de 185 a 171 tras eliminar 14 warnings históricos).
  - `vitest`: 82 tests unitarios en verde (7 suites, ~0.5s), incluyendo 25 nuevos tests en `tests/progressionChart.test.js`.
  - `vite build`: Compilación limpia de producción en 1.01s con Service Worker PWA generado.

- [x] **Fase 4b:** Dividir `CardioLogger.jsx` (2,110 líneas) · Rama `refactor/cardiologger`.
- [x] **Fase 4c:** Dividir `ExerciseProgressionChart.jsx` (1,885 líneas) · Rama `refactor/progressionchart`.
- [x] **Fase 4d:** Dividir `SetLogger.jsx` (1,463 líneas) · Rama `refactor/setlogger`.

### FASE 4d — Dividir `SetLogger.jsx` (✅ Hecha 2026-11-22)
**Rama:** `refactor/setlogger`
- **Resultados de arquitectura:**
  - `SetLogger.jsx` reducido de **1,463 líneas a 204 líneas** (~86% de reducción) como un orquestador declarativo y liviano.
  - Ningún archivo nuevo o modificado supera las ~400 líneas (todos entre 83 y 352 líneas).
  - Estabilidad referencial en defaults: uso de `EMPTY_OBJECT = {}` y `EMPTY_ARRAY = []` para que `useMemo` y `useEffect` no se disparen innecesariamente.
  - Preservación estricta de la compatibilidad de props, interactividad táctil (`tactile-btn`, `safeVibrate`) y estilos visuales idénticos.
- **Módulos creados en `src/utils/`:**
  - `setLoggerHelpers.js` (228 líneas): Funciones puras de fisiología de calentamiento (`getWarmupPlan`), vibración háptica segura (`safeVibrate`), tipo de aparato (`getApparatusType`), chequeo bilateral estricto (`isStrictlyBilateralExercise`), insignia delta-aware (`getSetCompletedBadge`) y paleta semántica de RPE (`getRpeColorStyle`).
- **Módulos creados en `src/hooks/exercise/`:**
  - `useSetLoggerMachineConfig.js` (102 líneas): Hook enfocado en `useSyncedStore` para `coachv2_machine_configs` y `coachv2_machine_profiles` (sin duplicar listeners), resolución de máquina activa y sincronización con `exerciseData` y `onUpdateExerciseMeta`.
- **Módulos creados en `src/components/exercise/setlogger/`:**
  - `SetLoggerHeader.jsx` (212 líneas): Barra superior compacta con toggle bilateral/por lado, selector de perfiles de máquina, chips de calibración y botón de sobrecarga.
  - `SetLoggerWarmup.jsx` (202 líneas): Alerta de cambio de piso/ubicación, tarjetas de series de calentamiento (C1, C2) y botón de calentamiento manual.
  - `SetLoggerTargetBanners.jsx` (92 líneas): Banners de meta del coach y modo Deload.
  - `SetRow.jsx` (177 líneas): Orquestador de fila de serie con soporte de deload omitido y desbloqueo.
  - `SetRowHeader.jsx` (152 líneas): Cabecera de serie S{setNum}, botón de autollenado anterior ("Prev:"), meta de sobrecarga táctil y badge de completado.
  - `SetRowInputs.jsx` (352 líneas): Steppers de peso (-/+), inputs con calculadora de discos, reps bilateral vs unilateral (Izq/Der con promedio automático), selector RPE semántico y botón de check.
  - `SetLoggerFooter.jsx` (83 líneas): Botones de acción inferior (+ Serie, Quitar y Sensaciones).
  - `SetLoggerModals.jsx` (90 líneas): Agrupación declarativa de los 4 modales de soporte (discos, ciencia, máquina, sensaciones).
- **Pruebas unitarias (`tests/setLoggerHelpers.test.js`):**
  - 23 nuevos tests unitarios (suite completa en verde) validando `getWarmupPlan`, `getApparatusType`, `isStrictlyBilateralExercise`, `getSetCompletedBadge`, `getRpeColorStyle` y `safeVibrate`.
- **Calidad y estabilidad:**
  - `oxlint`: **0 warnings y 0 errores** en todos los 12 archivos tocados (warnings globales del repo bajan de 171 a 154 tras eliminar 17 warnings en `SetLogger`).
  - `vitest`: 105 tests unitarios en verde (8 suites, ~2.9s).
  - `vite build`: Compilación limpia de producción en 2.45s con Service Worker PWA generado.

## FASE 5 — UI para el gym
- **Quick (Balanced):** "Hazme un mockup HTML de la pantalla de registro de series para usar con una mano en el gym: registrar una serie en ≤2 toques, indicador de Guardado ✓ / Pendiente ⟳, modo oscuro."
- **Antigravity (Fast), un chat por pantalla:** "Implementa este mockup [adjunto] en SetLogger.jsx sin tocar la lógica de datos."

## ✔ Revisión al cierre de cada fase (Quick, chat "Revisor Adonis", Smart)
```
Revisa la fase X del proyecto adonis-tracker-main. Lee docs/ROADMAP.md y los
archivos modificados (git diff main...<rama>). Busca: riesgos de pérdida de datos,
regresiones, setDoc sin merge, código muerto. Veredicto: aprobar / corregir.
```

---

## 📒 Bitácora de decisiones
- 2026-11-22 · Fase 0 · Se adoptan las Reglas de Seguridad de Datos en `AGENTS.md`. Se decide implementar en Antigravity (puede ejecutar build/dev server) y revisar en Quick.
- 2026-11-22 · Fase 1 · Se completan las tareas A-H para eliminar todas las causas de pérdida de datos. Se blindan `mergeStoreValues`, `useIndexedDB`, `useWorkoutHistory`, `syncService` y `backupService` (upsert sin wipe previo). Las acciones destructivas ahora requieren confirmación escribiendo `BORRAR` y generan backup previo automático. Se crea `dataGuardian.js` para bloquear caídas anómalas >50%. Build y pruebas de integridad 100% exitosas.
- 2026-11-22 · Fase 2 · Fuente única de verdad con Firestore `persistentLocalCache`, soft-delete universal (`deletedAt`), drenado de outboxes, eliminación de espejos duales en `idb-keyval` y creación del hook universal `useSyncedStore`.
- 2026-11-22 · Fase 3 · Se configuran oxlint, Vitest con 57 tests unitarios en 6 suites (Firebase e IndexedDB aislados con mocks), CI estricto en GitHub Actions y Cloud Firestore Security Rules multi-tenant con default deny.
- 2026-11-22 · Fase 4a · Se divide `WorkoutDay.jsx` (de 2,291 líneas a 373 líneas) en 8 hooks en `src/hooks/workout/`, 4 componentes en `src/components/workout/` y 1 helper puro `sessionDataHelper.js`. Ningún archivo supera ~380 líneas. Cero listeners duplicados en `useSyncedStore`. 0 errores y 0 warnings de `oxlint` en los archivos tocados (warnings globales del repo bajan de 246 a 208). 57 tests en verde y build limpio.
- 2026-11-22 · Fase 4b · Se divide `CardioLogger.jsx` (de 2,110 líneas a 382 líneas) en 3 hooks/helpers en `src/hooks/cardio/` y 8 componentes en `src/components/cardio/`. Ningún archivo supera ~388 líneas. Estabilidad garantizada con `EMPTY_EXERCISE_DATA = {}` por defecto y preservación exacta de `rpe`. 0 errores y 0 warnings de `oxlint` en los archivos tocados (warnings globales del repo bajan de 208 a 185). 57 tests en verde y build limpio.
- 2026-11-22 · Fase 4c · Se divide `ExerciseProgressionChart.jsx` (de 1,885 líneas a 148 líneas) en 4 utilidades en `src/utils/charts/`, 2 hooks en `src/hooks/charts/`, 8 componentes en `src/components/exercise/progression/` y 1 suite de tests (`tests/progressionChart.test.js`). Ningún archivo supera ~393 líneas. Estabilidad referencial con `EMPTY_ARRAY` y `EMPTY_OBJECT`. Se eliminaron 14 warnings de `oxlint` (warnings globales bajan de 185 a 171). 82 tests en verde y build limpio.
- 2026-11-22 · Fase 4d · Se divide `SetLogger.jsx` (de 1,463 líneas a 204 líneas) en 1 módulo de helpers puros `src/utils/setLoggerHelpers.js`, 1 hook enfocado `src/hooks/exercise/useSetLoggerMachineConfig.js`, 8 subcomponentes visuales en `src/components/exercise/setlogger/` y 1 suite de pruebas unitarias `tests/setLoggerHelpers.test.js`. Ningún archivo supera ~352 líneas. Estabilidad referencial garantizada con `EMPTY_OBJECT` y `EMPTY_ARRAY`. Se eliminaron 17 warnings de `oxlint` (warnings globales bajan de 171 a 154). 105 tests unitarios en verde y build limpio. Fase 4 concluida exitosamente al 100%.
- 2026-11-22 · Fix CI/Deploy · Se robustecen las pruebas unitarias en `tests/setup.js` y `tests/setLoggerHelpers.test.js` ante entornos sin `navigator` nativo y se actualiza el workflow de GitHub Actions a Node 22 (Active LTS), blindando el pipeline de CI y garantizando el despliegue automático a GitHub Pages.
- 2026-11-28 · v4.5.1 ULTRAGYM · Calibración exacta de `DEFAULT_ULTRAGYM_MACHINES` (`[PECH-CHEST_PRESS-CONV_01]` +15 lb, `[HOMB-LAT_RAISE-MAQ_01]` 10 + 20 lb con microWeight 5, `[PECH-INC_PRESS-NITRO_01]` +15 lb), `d4_e2` actualizado a `[HOMB-LAT_RAISE-MAQ_01]`, `PROTOCOL_VERSION = '4.5.1'`, purga segura de `coachv2_custom_routine`, `custom_day_exercises`, `swapped_exercises`, `exercise_orders`, `week_split_override` y perfiles/configs heredados sin `v44Verified: true` o posicionales sin tocar `users/{uid}/history`, corrección de steppers en `SetRowInputs`, banner de cardio Z2, filtros `1M/3M/6M` y `showProjections: false` por defecto, más actualización automática de Service Worker en producción.
- 2026-11-28 · Diagnóstico PWA · Se agrega `diagnosticLogService.js` (ring buffer en `idb-keyval` sanitizado contra credenciales, captura global de `ErrorBoundary`, `window.onerror`, `unhandledrejection`, `DataGuardian` y `vite:preloadError`) y `DiagnosticToolsSection.jsx` en `DataBackupModal.jsx` con botón seguro para forzar limpieza de caché PWA / Service Worker / `localStorage` (preservando `coachv2_theme`, Firestore e `idb-keyval`) y visor/exportador de logs.
- 2026-11-28 · Fix Skipped & Recomposición (`fix/skipped-y-recomposicion`) · Se añade `buildFirestoreMergeValue()` en `storeSyncHelper.js` y `cloudBaselineRef` + `deleteField()` en `useSyncedStore.js` manteniendo `{ merge: true }` para eliminar subclaves borradas en Firestore sin resurrección; se crea `skippedExercisesHelper.js` para acotar omisiones por `selectedDateKey` (evitando bloqueos heredados de sesiones previas); se alinea la prescripción nutricional y meta de recomposición en `gamificationCalculations.js`, `BodyCompositionCard.jsx`, `BodyWeightView.jsx`, `useGamification.js` y `BodyCompositionModal.jsx` (`170 g` proteína, déficit `-500 kcal` sobre piso BMR `1,665 kcal`, meta `66.5 kg / 12%` e intermedia `71.0 kg / 15%`), y se sincroniza la bóveda Bartolo Obsidian (`PROTOCOLO_ADONIS_CIENTIFICO.md` v4.5.1 96 series, `00_DASHBOARD_ENTRENAMIENTO.md` Z2 35–45 min, `COMPOSICION_CORPORAL_Y_METAS.md`). 145 tests en 15 suites y build limpio.
- 2026-12-09 · Fase A Swaps, Calentamientos y Tope Mancuernas (`fix/swaps-warmups-ceilings`) · Se fija `referenceDate` en `progressionEngine.v44.test.js` (evitando expiración por >21 días); se corrige el bug de gráficas al sustituir ejercicios pasando `unifiedCode` canónico en `ExerciseRow.jsx` y `useWorkoutSession.js`, aislando claves de máquina en `machineManager.js` (`isSwapped`) y reseteando `pinnedPoint`/`hoveredPoint` en `useProgressionChartState.js`; se blindan calentamientos (`getWarmupPlan` + `roundToAttainableWeight` con micro-pesos y `C1 < C2 < workingWeight` + autollenado en 1 toque en `SetLoggerWarmup.jsx`); se añade `maxWeight: 100` (`50 lb/lado`) para mancuernas ULTRAGYM y estrategia `ceiling_progression` en `getUnifiedExerciseTarget`. 152 tests en 16 suites, 0 errores en `oxlint` y build limpio. Pendiente: Fase B (MCP + CLI Firestore) y Fase C (UI notas rápidas de máquinas).
- 2026-12-09 · Fase B MCP + CLI Firestore Admin (`feat/adonis-mcp-db`) · Se crea la capa segura `scripts/lib/adminFirestore.js` (Firebase Admin SDK con auto-backup obligatorio previo a toda escritura, `{ merge: true }`, `stripSensitiveKeys`, `assertNonEmptyWrite` y detección de sesiones sintéticas/duplicados/claves legadas), el servidor MCP stdio `mcp/adonis-mcp-server.js` (8 herramientas para Antigravity y Gemini CLI) y el CLI `scripts/adonis-db.js` (`npm run db:audit`, `db:backup`, `db:sanitize`, `mcp:start`). Se refuerza `.gitignore` contra credenciales Service Account. 157 tests en 17 suites, 0 warnings/errores en `oxlint` y build PWA limpio. Pendiente: conectar Service Account JSON en `~/.adonis/service-account.json`, ejecutar auditoría/sanitización real + notas 7/9 dic, y Fase C (UI notas rápidas de máquinas).
- 2026-12-09 · Fase B Live + Fase C Notas Rápidas de Máquinas (`feat/machine-notes-catalog`) · Service Account instalada fuera de Git (`~/.adonis/service-account.json`), auditoría live en `coachv2-app`, sanitización con backup previo de 22 sesiones sintéticas de jul–ago (`<= 2026-08-10`, preservando check-ins reales de sep–nov), registro en Firestore de notas del 7 dic (Dumbbell Incline 50 lb/lado tope) y 8–9 dic (Hack Squat bajado a 250 lb por mejor forma) y perfil `[PECH-INC_PRESS-MANC_30]` (`maxWeight: 100`). En UI se crea `machineNotesHelper.js` y `QuickMachineNoteBar.jsx` conectado a `SetLoggerHeader`/`SetLogger` (guarda en `exerciseData.machineFieldNote` y encola en `coachv2_machine_inbox` para organización por IA/MCP) y se amplía `MachineConfigModal.jsx` con `Pesos exactos`, `Tope máx`, `Unidades en gym` y `Apoyo/Biomecánica`. 160 tests en 18 suites, 0 errores/warnings en archivos tocados y build PWA limpio en 1.08s.
- 2026-12-09 · Fase D MCP Remoto HTTPS en Firebase Functions v2 (`feat/remote-mcp-firebase`) · Se despliega `adonisMcp(us-central1)` en `https://us-central1-coachv2-app.cloudfunctions.net/adonisMcp` usando MCP Streamable HTTP (`functions/index.js`, `functions/lib/adonisCoachService.js`) protegido con Bearer Token (`timingSafeEqual`, guardado fuera de Git en `functions/.env` y `~/.adonis/mcp-token.txt`). Expone 14 herramientas completas para Gemini móvil y Antigravity (historial, progresión/1RM, rutina completa, borrador de hoy, notas en vivo, swaps, reordenar días, editar rutina, perfiles de máquinas y backup automático en `users/{uid}/backups/` antes de cada escritura). Verificado en vivo (`/health` 200, sin token 401, `adonis_audit_db` 200 con 108 sesiones activas y 22 sintéticas soft-deleted). 163 tests en 19 suites y build PWA limpio.
- 2026-12-10 · Fase E Paridad Científica 100% PWA ↔ MCP Remoto (`feat/mcp-scientific-parity`) · Se crea `scripts/syncSharedEngines.js` (`npm run sync:mcp` + `predeploy` en `firebase.json`) para sincronizar los 7 motores puros (`scientificProtocol`, `unifiedExerciseLibrary`, `exerciseMatcher`, `machineManager`, `useWorkoutCalculations`, `setLoggerHelpers`, `gamificationCalculations`) hacia `functions/shared/`. Se actualizan `getRoutine` (rutina efectiva 7 días), `getExerciseHistory` (motor oficial con aislamiento biomecánico) y se añaden 3 herramientas científicas (`adonis_get_day_coach_brief`, `adonis_get_exercise_plan`, `adonis_get_body_goals` — total 19 herramientas en v2.2.0). Paridad matemática 1:1 verificada en `tests/remoteMcp.test.js`, 164/164 tests en verde, 0 errores en `oxlint` y build PWA limpio.
- 2026-12-10 · Fase 5 Integral (UI Gym + Firestore Rules + Google Health API v4 Bidireccional, `ui/gym-cockpit-v5`) · Se implementa registro en 1 toque en `ExerciseRow.jsx` usando `getOverloadTarget` cuando campos están vacíos, botones táctiles ampliados (`28×40px` steppers, `44×44px` check con `touch-action: manipulation`) en `SetRowInputs.jsx`, indicador en vivo `☁️ Guardado ✓ / ⟳ Pendiente de nube` vía `includeMetadataChanges` en `useWorkoutHistory.js` y `WorkoutDay.jsx`, y code splitting en `vite.config.js` (chunk principal reducido de 2,054 kB a 794 kB / 192 kB gzip). Se endurece `firestore.rules` vía `firestore-rules-author` (bloqueo total al cliente en `users/{uid}/private/`, backups inmutables y subcolección `health/`). Se añade servicio bidireccional Google Health API v4 (`functions/lib/googleHealthService.js`, `GoogleHealthConnectCard.jsx`, endpoints OAuth y 2 herramientas MCP nuevas: `adonis_get_health_recovery` y `adonis_sync_workout_to_google_health` — total 21 herramientas en `adonisMcp` v2.3.0). 167/167 tests en verde (20 suites) y build PWA limpio.
- 2026-12-10 · Fase 6 Auto-Sync Google Health, Pre-aggregation, Auditoría BD y UI Dark Mode (`feat/phase6-health-trigger-db-ui`) · Se agrega trigger Firestore v2 `onHistorySessionArchived` en `functions/index.js` + `functions/lib/exerciseStatsHelper.js` para actualizar `coachv2_exercise_stats` (Pre-aggregation de PRs/1RM) y auto-sincronizar sesiones archivadas hacia Google Health API v4 de forma idempotente. Se enriquece `useSessionArchiver.js` (`unifiedCode`, `isUnilateral`, `machineConfig`, `loadFamily`, `equivalentsCodes`). Se ejecuta `scripts/sanitizeAndEnrichProductionDb.js --apply` (backup previo + eliminación de 8 claves obsoletas de `store/`, backfill de 84 sesiones históricas, publicación de `coachv2_exercise_catalog` con 97 ejercicios y `coachv2_exercise_stats` con 39 resúmenes). Se corrige corte horizontal de RPE en `SetRowInputs.jsx`, y se rediseñan `PlateCalculatorModal.jsx` (1 pantalla compacta 1-toque) y `MachineConfigModal.jsx` con modo oscuro nativo 100% consistente. 170/170 tests en verde (21 suites) y build PWA limpio.
