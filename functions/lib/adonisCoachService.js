import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { scientificProtocol, PROTOCOL_VERSION } from '#adonis-engine/data/scientificProtocol.js';
import {
  getUnifiedCodeForExercise,
  getHistoricalRecordsForExercise,
  getPreviousDataForExercise
} from '#adonis-engine/utils/exerciseMatcher.js';
import {
  loadMachineProfilesForExercise,
  getActiveMachineConfig,
  resolveEffectiveMachineConfig
} from '#adonis-engine/utils/machineManager.js';
import {
  analyzeExercisePerformance,
  calculate1RM,
  isEpleyReliable
} from '#adonis-engine/hooks/useWorkoutCalculations.js';
import { getWarmupPlan } from '#adonis-engine/utils/setLoggerHelpers.js';
import {
  normalizeBodyComposition,
  calculateTruePhysiqueProjection,
  calculateNutritionPrescription,
  getRankForLevel,
  getLevelFromXp
} from '#adonis-engine/utils/gamificationCalculations.js';

export const DEFAULT_USER_EMAIL = 'donato.mp3@gmail.com';
export const DEFAULT_UID = '6TZZ3EukuQNCr5KlJv1QRL6kjM63';

function getDbAndAuth() {
  if (getApps().length === 0) {
    initializeApp();
  }
  return { db: getFirestore(), auth: getAuth() };
}

export function sanitizeForFirestore(data) {
  if (data === undefined) return null;
  if (data === null || typeof data !== 'object') return data;
  if (data instanceof Date) return data.toISOString();
  if (Array.isArray(data)) {
    return data.map(item => (item === undefined ? null : sanitizeForFirestore(item)));
  }
  const clean = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = sanitizeForFirestore(v);
  }
  return clean;
}

export function assertNonEmptyWrite(payload, label = 'documento') {
  if (payload === null || payload === undefined) {
    throw new Error(`[Seguridad Adonis] Escritura bloqueada en "${label}": payload nulo.`);
  }
  if (Array.isArray(payload) && payload.length === 0) {
    throw new Error(`[Seguridad Adonis] Escritura bloqueada en "${label}": arreglo vacío [].`);
  }
  if (typeof payload === 'object' && !Array.isArray(payload) && Object.keys(payload).length === 0) {
    throw new Error(`[Seguridad Adonis] Escritura bloqueada en "${label}": objeto vacío {}.`);
  }
}

export function parseAvailableWeights(rawInput) {
  if (Array.isArray(rawInput)) {
    return Array.from(new Set(rawInput.map(Number).filter(n => !isNaN(n) && n > 0))).sort((a, b) => a - b);
  }
  if (typeof rawInput !== 'string' || !rawInput.trim()) return [];
  const matches = rawInput.match(/\d+(?:[.,]\d+)?/g) || [];
  return Array.from(new Set(matches.map(s => parseFloat(s.replace(',', '.'))).filter(n => !isNaN(n) && n > 0))).sort((a, b) => a - b);
}

export function estimateEpley1RM(weight, reps) {
  const w = parseFloat(weight) || 0;
  const r = parseFloat(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return Math.round(w);
  return Math.round(w * (1 + r / 30));
}

export async function resolveUid(explicitUid = null) {
  if (explicitUid) return explicitUid;
  if (process.env.ADONIS_UID) return process.env.ADONIS_UID;
  try {
    const { auth } = getDbAndAuth();
    const user = await auth.getUserByEmail(process.env.ADONIS_USER_EMAIL || DEFAULT_USER_EMAIL);
    if (user?.uid) return user.uid;
  } catch {
    // Fallback al UID conocido del atleta
  }
  return DEFAULT_UID;
}

async function readStoreDoc(db, uid, key, fallback = {}) {
  const snap = await db.collection('users').doc(uid).collection('store').doc(key).get();
  if (!snap.exists) return fallback;
  const data = snap.data();
  return data?.value !== undefined ? data.value : data;
}

/**
 * Guarda un respaldo automático en `users/{uid}/backups/{id}` antes de cualquier escritura.
 */
async function backupDocBeforeWrite(db, uid, collectionName, docId, reason) {
  const ref = db.collection('users').doc(uid).collection(collectionName).doc(docId);
  const snap = await ref.get();
  const backupId = `bak_${Date.now()}_${collectionName}_${docId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  await db.collection('users').doc(uid).collection('backups').doc(backupId).set(
    sanitizeForFirestore({
      createdAt: new Date().toISOString(),
      source: 'adonis-remote-mcp',
      reason,
      targetPath: `users/${uid}/${collectionName}/${docId}`,
      existed: snap.exists,
      previousData: snap.exists ? snap.data() : null
    }),
    { merge: true }
  );
  return backupId;
}

export async function auditDb(uid = null) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const userRef = db.collection('users').doc(targetUid);
  const [historySnap, storeSnap] = await Promise.all([
    userRef.collection('history').get(),
    userRef.collection('store').get()
  ]);

  const active = [];
  let softDeleted = 0;
  historySnap.forEach(d => {
    const data = d.data();
    if (data?.deletedAt) softDeleted++;
    else active.push({ id: d.id, date: data?.date || '' });
  });
  active.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const storeKeys = [];
  let pendingMachineNotes = 0;
  storeSnap.forEach(d => {
    storeKeys.push(d.id);
    if (d.id === 'coachv2_machine_inbox') {
      const arr = d.data()?.value || [];
      if (Array.isArray(arr)) pendingMachineNotes = arr.filter(n => n && !n.processedByAI).length;
    }
  });

  return {
    uid: targetUid,
    activeSessions: active.length,
    softDeletedSessions: softDeleted,
    latestSessionDate: active[0]?.date || null,
    storeKeysCount: storeKeys.length,
    pendingMachineNotes
  };
}

function buildEffectiveDays({
  customRoutine = null,
  weekSplitOverride = null,
  swappedExercises = {},
  customDayExercises = {},
  exerciseOrders = {},
  customAlternatives = {}
}) {
  const baseActiveDays = Array.isArray(customRoutine) && customRoutine.length > 0
    ? customRoutine
    : scientificProtocol;
  const activeDays = (weekSplitOverride?.routine && Array.isArray(weekSplitOverride.routine))
    ? weekSplitOverride.routine
    : baseActiveDays;

  return activeDays.map(day => {
    const baseExs = Array.isArray(day.exercises) ? day.exercises : [];
    const customExs = Array.isArray(customDayExercises?.[day.id]) ? customDayExercises[day.id] : [];
    const merged = [...baseExs, ...customExs].map(ex => {
      const swapped = swappedExercises?.[day.id]?.[ex.id];
      const baseAlt = Array.isArray(ex.equivalents) ? ex.equivalents : [];
      const uCode = swapped?.unifiedCode || ex.unifiedCode || getUnifiedCodeForExercise(swapped || ex)?.canonical || '';
      const extraAlts = [
        ...(uCode ? (customAlternatives?.[uCode] || []) : []),
        ...(ex.id ? (customAlternatives?.[ex.id] || []) : [])
      ];
      const seenAlt = new Set(baseAlt.map(a => String(a?.name || '').toLowerCase()));
      const equivalents = [...baseAlt];
      for (const alt of extraAlts) {
        if (alt?.name && !seenAlt.has(String(alt.name).toLowerCase())) {
          seenAlt.add(String(alt.name).toLowerCase());
          equivalents.push(alt);
        }
      }

      if (swapped) {
        const swappedCode = swapped.unifiedCode || getUnifiedCodeForExercise({ name: swapped.name })?.canonical || '';
        return {
          ...ex,
          ...swapped,
          unifiedCode: swappedCode || undefined,
          originalName: ex.name,
          originalUnifiedCode: ex.unifiedCode || '',
          isSwapped: true,
          equivalents
        };
      }
      return { ...ex, unifiedCode: ex.unifiedCode || uCode, equivalents };
    });

    const orderList = exerciseOrders?.[day.id];
    if (Array.isArray(orderList) && orderList.length > 0) {
      merged.sort((a, b) => {
        const iA = orderList.indexOf(a.id);
        const iB = orderList.indexOf(b.id);
        if (iA !== -1 && iB !== -1) return iA - iB;
        if (iA !== -1) return -1;
        if (iB !== -1) return 1;
        return 0;
      });
    }

    return { ...day, exercises: merged };
  });
}

function getDefaultDayIdForDate(dateStr) {
  const d = dateStr ? new Date(`${dateStr}T12:00:00`) : new Date();
  const jsDay = d.getDay(); // 0=Dom, 1=Lun .. 6=Sab
  if (jsDay === 0) return 'd7';
  return `d${jsDay}`;
}

export async function getRoutine(uid = null) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const [
    customRoutine,
    swappedExercises,
    customDayExercises,
    exerciseOrders,
    weekSplitOverride,
    skippedExercises,
    customAlternatives,
    protocolVersion
  ] = await Promise.all([
    readStoreDoc(db, targetUid, 'coachv2_custom_routine', null),
    readStoreDoc(db, targetUid, 'coachv2_swapped_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_custom_day_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_exercise_orders', {}),
    readStoreDoc(db, targetUid, 'coachv2_week_split_override', null),
    readStoreDoc(db, targetUid, 'coachv2_skipped_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_exercise_alternatives', {}),
    readStoreDoc(db, targetUid, 'coachv2_protocol_version', PROTOCOL_VERSION)
  ]);

  const effectiveDays = buildEffectiveDays({
    customRoutine,
    weekSplitOverride,
    swappedExercises,
    customDayExercises,
    exerciseOrders,
    customAlternatives
  });

  return {
    uid: targetUid,
    protocolVersion,
    officialProtocolVersion: PROTOCOL_VERSION,
    hasCustomRoutine: Array.isArray(customRoutine) && customRoutine.length > 0,
    effectiveDays: effectiveDays.map(d => ({
      id: d.id,
      name: d.name,
      focus: d.focus || '',
      type: d.type || 'strength',
      exercises: (d.exercises || []).map(ex => ({
        id: ex.id,
        name: ex.name,
        unifiedCode: ex.unifiedCode || '',
        muscleGroup: ex.muscleGroup || '',
        sets: ex.sets || 3,
        reps: ex.reps || '10-12',
        restTime: ex.restTime || '90 s',
        isSwapped: Boolean(ex.isSwapped),
        originalName: ex.originalName || null,
        isCardio: Boolean(ex.isCardio)
      }))
    })),
    swappedExercises,
    customDayExercises,
    exerciseOrders,
    weekSplitOverride,
    skippedExercises
  };
}

export async function getTodayWorkout({ uid = null, dateKey = null } = {}) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const today = dateKey || new Date().toISOString().slice(0, 10);
  const activeWorkouts = await readStoreDoc(db, targetUid, 'coachv2_active_workouts', {});
  const draftKey = `draft_${today}`;
  const draft = activeWorkouts?.[draftKey] || null;

  const histSnap = await db.collection('users').doc(targetUid).collection('history').where('date', '==', today).get();
  const savedToday = [];
  histSnap.forEach(d => {
    const data = d.data();
    if (!data?.deletedAt) savedToday.push({ id: d.id, ...data });
  });

  return { uid: targetUid, date: today, draftKey, draft, savedToday };
}

export async function querySessions({ uid = null, fromDate = null, toDate = null, dayId = null, exerciseQuery = null, limit = 15 } = {}) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const snap = await db.collection('users').doc(targetUid).collection('history').get();
  let list = [];
  snap.forEach(d => {
    const data = d.data();
    if (!data?.deletedAt) list.push({ id: d.id, ...data });
  });
  list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  if (fromDate) list = list.filter(s => String(s.date || '') >= fromDate);
  if (toDate) list = list.filter(s => String(s.date || '') <= toDate);
  if (dayId) list = list.filter(s => s.dayId === dayId);
  if (exerciseQuery) {
    const q = exerciseQuery.toLowerCase();
    list = list.filter(s => {
      const exs = s.exercises && typeof s.exercises === 'object' ? Object.values(s.exercises) : [];
      return exs.some(ex =>
        String(ex?.name || '').toLowerCase().includes(q) ||
        String(ex?.unifiedCode || '').toLowerCase().includes(q)
      );
    });
  }

  return list.slice(0, Math.max(1, Math.min(50, limit))).map(s => ({
    id: s.id,
    date: s.date,
    dayId: s.dayId,
    routineName: s.routineName || '',
    completedSets: s.completedSets || 0,
    volume: s.volume || 0,
    notes: s.notes || '',
    exercises: s.exercises || {}
  }));
}

export async function getExerciseHistory({ uid = null, exerciseQuery = '', unifiedCode = '', matchFamily = false, limit = 20 } = {}) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const snap = await db.collection('users').doc(targetUid).collection('history').get();
  const activeHistory = [];
  snap.forEach(d => {
    const s = d.data();
    if (s && !s.deletedAt) activeHistory.push({ id: d.id, ...s });
  });

  const resolvedCode = unifiedCode || getUnifiedCodeForExercise({ name: exerciseQuery })?.canonical || '';
  const queryEx = { name: exerciseQuery, unifiedCode: resolvedCode };
  const records = getHistoricalRecordsForExercise(queryEx, activeHistory, {
    matchFamily: Boolean(matchFamily),
    autoFallback: false
  });

  const occs = [...(records.sessionOccurrences || [])]
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  let historicalBest1RM = 0;
  occs.forEach(occ => {
    (occ.workingSets || occ.detailedSets || []).forEach(s => {
      if (!s.isWarmup && isEpleyReliable(s.reps)) {
        const rm = calculate1RM(s.weight, s.reps);
        if (rm > historicalBest1RM) historicalBest1RM = rm;
      }
    });
  });

  return {
    uid: targetUid,
    resolvedUnifiedCode: resolvedCode,
    historicalBest1RM,
    count: occs.length,
    occurrences: occs.slice(0, Math.max(1, Math.min(50, limit)))
  };
}

/**
 * Ejecuta exactamente el mismo pipeline científico de SetLogger.jsx para un ejercicio:
 * historial previo, perfil activo de máquina, calentamiento (C1/C2) y metas serie a serie.
 */
export async function getExerciseCoachPlan({
  uid = null,
  exerciseQuery = '',
  unifiedCode = '',
  dayId = null,
  exerciseId = null,
  dateKey = null
} = {}) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const today = dateKey || new Date().toISOString().slice(0, 10);

  const [
    historySnap,
    globalMachineProfiles,
    globalMachineConfigs,
    activeWorkouts,
    deloadActive,
    customRoutine,
    weekSplitOverride,
    swappedExercises,
    customDayExercises,
    exerciseOrders,
    customAlternatives
  ] = await Promise.all([
    db.collection('users').doc(targetUid).collection('history').get(),
    readStoreDoc(db, targetUid, 'coachv2_machine_profiles', {}),
    readStoreDoc(db, targetUid, 'coachv2_machine_configs', {}),
    readStoreDoc(db, targetUid, 'coachv2_active_workouts', {}),
    readStoreDoc(db, targetUid, 'coachv2_deload_active', false),
    readStoreDoc(db, targetUid, 'coachv2_custom_routine', null),
    readStoreDoc(db, targetUid, 'coachv2_week_split_override', null),
    readStoreDoc(db, targetUid, 'coachv2_swapped_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_custom_day_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_exercise_orders', {}),
    readStoreDoc(db, targetUid, 'coachv2_exercise_alternatives', {})
  ]);

  const workoutHistory = [];
  historySnap.forEach(d => {
    const s = d.data();
    if (s && !s.deletedAt) workoutHistory.push({ id: d.id, ...s });
  });

  const effectiveDays = buildEffectiveDays({
    customRoutine,
    weekSplitOverride,
    swappedExercises,
    customDayExercises,
    exerciseOrders,
    customAlternatives
  });

  let targetExercise = null;
  if (dayId && exerciseId) {
    const d = effectiveDays.find(x => x.id === dayId);
    targetExercise = d?.exercises?.find(e => e.id === exerciseId) || null;
  }
  if (!targetExercise && (unifiedCode || exerciseQuery)) {
    const qLower = String(exerciseQuery || '').toLowerCase();
    for (const d of effectiveDays) {
      const found = (d.exercises || []).find(e =>
        (unifiedCode && e.unifiedCode === unifiedCode) ||
        (qLower && String(e.name || '').toLowerCase().includes(qLower))
      );
      if (found) {
        targetExercise = found;
        break;
      }
    }
  }
  if (!targetExercise) {
    const code = unifiedCode || getUnifiedCodeForExercise({ name: exerciseQuery })?.canonical || '';
    targetExercise = {
      id: exerciseId || 'ad_hoc',
      name: exerciseQuery || code || 'Ejercicio',
      unifiedCode: code,
      sets: 3,
      reps: '8-12'
    };
  }

  const todayExerciseData = activeWorkouts?.[`draft_${today}`]?.[targetExercise.id] || {};
  const previousData = getPreviousDataForExercise(targetExercise, null, null, workoutHistory) || {};
  const profiles = loadMachineProfilesForExercise(targetExercise, {
    globalMachineProfiles,
    globalMachineConfigs,
    previousData,
    exerciseData: todayExerciseData,
    workoutHistory
  });
  const activeConfig = getActiveMachineConfig(profiles, todayExerciseData, previousData, targetExercise);
  const effectiveConfig = resolveEffectiveMachineConfig(activeConfig, targetExercise, 0) || activeConfig;
  const prescribedReps = targetExercise.reps || targetExercise.targetReps || '10-12';
  const coachAnalysis = analyzeExercisePerformance(previousData, prescribedReps, effectiveConfig, {
    exercise: targetExercise,
    referenceDate: today
  });
  const warmupPlan = getWarmupPlan(targetExercise, previousData, todayExerciseData, effectiveConfig, coachAnalysis);

  const records = getHistoricalRecordsForExercise(targetExercise, workoutHistory, { autoFallback: false });
  let historicalBest1RM = 0;
  (records.sessionOccurrences || []).forEach(occ => {
    (occ.workingSets || occ.detailedSets || []).forEach(s => {
      if (!s.isWarmup && isEpleyReliable(s.reps)) {
        const rm = calculate1RM(s.weight, s.reps);
        if (rm > historicalBest1RM) historicalBest1RM = rm;
      }
    });
  });

  return {
    uid: targetUid,
    date: today,
    isDeloadMode: Boolean(deloadActive),
    exercise: {
      id: targetExercise.id,
      name: targetExercise.name,
      unifiedCode: targetExercise.unifiedCode || '',
      sets: targetExercise.sets || 3,
      reps: prescribedReps,
      restTime: targetExercise.restTime || '90 s',
      biomechanics: targetExercise.biomechanics || ''
    },
    machineConfig: effectiveConfig,
    previousSessionDate: previousData.date || null,
    warmupPlan,
    coachAnalysis,
    historicalBest1RM
  };
}

/**
 * Brief clínico completo de un día de entrenamiento (idéntico al tablero de la PWA).
 */
export async function getDayCoachBrief({ uid = null, dayId = null, dateKey = null } = {}) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const today = dateKey || new Date().toISOString().slice(0, 10);
  const resolvedDayId = dayId || getDefaultDayIdForDate(today);

  const [
    historySnap,
    globalMachineProfiles,
    globalMachineConfigs,
    activeWorkouts,
    deloadActive,
    customRoutine,
    weekSplitOverride,
    swappedExercises,
    customDayExercises,
    exerciseOrders,
    skippedExercises,
    customAlternatives
  ] = await Promise.all([
    db.collection('users').doc(targetUid).collection('history').get(),
    readStoreDoc(db, targetUid, 'coachv2_machine_profiles', {}),
    readStoreDoc(db, targetUid, 'coachv2_machine_configs', {}),
    readStoreDoc(db, targetUid, 'coachv2_active_workouts', {}),
    readStoreDoc(db, targetUid, 'coachv2_deload_active', false),
    readStoreDoc(db, targetUid, 'coachv2_custom_routine', null),
    readStoreDoc(db, targetUid, 'coachv2_week_split_override', null),
    readStoreDoc(db, targetUid, 'coachv2_swapped_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_custom_day_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_exercise_orders', {}),
    readStoreDoc(db, targetUid, 'coachv2_skipped_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_exercise_alternatives', {})
  ]);

  const workoutHistory = [];
  historySnap.forEach(d => {
    const s = d.data();
    if (s && !s.deletedAt) workoutHistory.push({ id: d.id, ...s });
  });

  const effectiveDays = buildEffectiveDays({
    customRoutine,
    weekSplitOverride,
    swappedExercises,
    customDayExercises,
    exerciseOrders,
    customAlternatives
  });

  const dayObj = effectiveDays.find(d => d.id === resolvedDayId) || effectiveDays[0];
  const draftDay = activeWorkouts?.[`draft_${today}`] || {};
  const daySkips = skippedExercises?.[dayObj.id] || {};

  const exercisesBrief = (dayObj.exercises || []).map(ex => {
    if (ex.isCardio) {
      return {
        id: ex.id,
        name: ex.name,
        unifiedCode: ex.unifiedCode || '',
        isCardio: true,
        reps: ex.reps || '35-45 min',
        biomechanics: ex.biomechanics || ''
      };
    }

    const todayExData = draftDay[ex.id] || {};
    const prevData = getPreviousDataForExercise(ex, null, null, workoutHistory) || {};
    const profiles = loadMachineProfilesForExercise(ex, {
      globalMachineProfiles,
      globalMachineConfigs,
      previousData: prevData,
      exerciseData: todayExData,
      workoutHistory
    });
    const activeCfg = getActiveMachineConfig(profiles, todayExData, prevData, ex);
    const effectiveCfg = resolveEffectiveMachineConfig(activeCfg, ex, 0) || activeCfg;
    const prescribedReps = ex.reps || '10-12';
    const analysis = analyzeExercisePerformance(prevData, prescribedReps, effectiveCfg, {
      exercise: ex,
      referenceDate: today
    });
    const warmup = getWarmupPlan(ex, prevData, todayExData, effectiveCfg, analysis);
    const skipEntry = daySkips[ex.id];
    const isSkippedToday = Boolean(skipEntry && skipEntry.date === today);

    return {
      id: ex.id,
      name: ex.name,
      unifiedCode: ex.unifiedCode || '',
      muscleGroup: ex.muscleGroup || '',
      sets: ex.sets || 3,
      reps: prescribedReps,
      restTime: ex.restTime || '90 s',
      isSwapped: Boolean(ex.isSwapped),
      isSkippedToday,
      machine: {
        floor: effectiveCfg?.floor || '',
        station: effectiveCfg?.station || '',
        type: effectiveCfg?.type || '',
        firstPlate: effectiveCfg?.firstPlate || 0,
        plateStep: effectiveCfg?.plateStep || 0,
        microWeight: effectiveCfg?.microWeight || 0,
        dumbbellStep: effectiveCfg?.dumbbellStep || 0,
        availableWeights: effectiveCfg?.availableWeights || [],
        availablePlates: effectiveCfg?.availablePlates || [],
        maxWeight: effectiveCfg?.maxWeight || 0,
        maxWeightPerSide: effectiveCfg?.maxWeightPerSide || 0
      },
      warmupSeries: warmup.series || [],
      strategyType: analysis?.unifiedTarget?.strategyType || 'initial',
      headline: analysis?.unifiedTarget?.headline || '',
      perSetTargets: analysis?.unifiedTarget?.perSetTargets || [],
      note: analysis?.unifiedTarget?.note || ''
    };
  });

  return {
    uid: targetUid,
    date: today,
    dayId: dayObj.id,
    dayName: dayObj.name,
    focus: dayObj.focus || '',
    isDeloadMode: Boolean(deloadActive),
    exercises: exercisesBrief
  };
}

/**
 * Metas de composición corporal, predictor Adonis y prescripción nutricional (Bartolo v4.5.1).
 */
export async function getBodyGoalsAndNutrition(uid = null) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const [compRaw, metricsHistory, goalSettings, nutritionData, historySnap] = await Promise.all([
    readStoreDoc(db, targetUid, 'coachv2_body_composition_data', {}),
    readStoreDoc(db, targetUid, 'coachv2_body_metrics_history', []),
    readStoreDoc(db, targetUid, 'coachv2_physique_goal', { targetWeightKg: 66.5, targetFatPct: 12.0, goalType: 'recomposition' }),
    readStoreDoc(db, targetUid, 'coachv2_nutrition_data', {}),
    db.collection('users').doc(targetUid).collection('history').get()
  ]);

  let activeSessions = 0;
  historySnap.forEach(d => {
    if (!d.data()?.deletedAt) activeSessions++;
  });

  const normalized = normalizeBodyComposition(compRaw || {});
  const projection = calculateTruePhysiqueProjection(compRaw || {}, goalSettings || {}, 4, 0);
  const nutrition = calculateNutritionPrescription(normalized);
  const xp = activeSessions * 120;
  const level = getLevelFromXp(xp);
  const rank = getRankForLevel(level);

  const recentMetrics = Array.isArray(metricsHistory) ? metricsHistory.slice(-10) : [];

  return {
    uid: targetUid,
    bodyComposition: normalized,
    physiqueGoal: goalSettings,
    projection,
    nutritionPrescription: nutrition,
    nutritionLog: nutritionData,
    gamification: { activeSessions, xp, level, rank },
    recentWeightMetrics: recentMetrics
  };
}

export async function addWorkoutNote({
  uid = null,
  dateKey = null,
  exerciseId,
  exerciseName = '',
  unifiedCode = '',
  noteText,
  saveToMachineInbox = false,
  floor = '',
  machineCount = '',
  availableWeights = ''
}) {
  if (!exerciseId || !noteText || !String(noteText).trim()) {
    throw new Error('exerciseId y noteText son obligatorios.');
  }
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const today = dateKey || new Date().toISOString().slice(0, 10);
  const draftKey = `draft_${today}`;
  const nowIso = new Date().toISOString();

  const backupId = await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_active_workouts', 'add_workout_note');
  const activeRef = db.collection('users').doc(targetUid).collection('store').doc('coachv2_active_workouts');
  const existingActive = await readStoreDoc(db, targetUid, 'coachv2_active_workouts', {});
  const prevEx = existingActive?.[draftKey]?.[exerciseId] || {};
  const prevHistory = Array.isArray(prevEx.notesHistory) ? prevEx.notesHistory : [];
  const newNoteEntry = {
    id: `note_mcp_${Date.now()}`,
    date: today,
    text: String(noteText).trim(),
    source: 'gemini_mcp'
  };

  await activeRef.set(
    sanitizeForFirestore({
      value: {
        [draftKey]: {
          [exerciseId]: {
            ...(exerciseName ? { name: exerciseName } : {}),
            ...(unifiedCode ? { unifiedCode } : {}),
            notes: String(noteText).trim(),
            notesHistory: [newNoteEntry, ...prevHistory],
            ...(saveToMachineInbox ? { machineFieldNote: String(noteText).trim(), machineFieldNoteUpdatedAt: nowIso } : {})
          }
        }
      },
      updatedAt: nowIso,
      __cleared: false
    }),
    { merge: true }
  );

  let inboxId = null;
  if (saveToMachineInbox) {
    await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_machine_inbox', 'queue_machine_note');
    const inboxArr = await readStoreDoc(db, targetUid, 'coachv2_machine_inbox', []);
    const list = Array.isArray(inboxArr) ? inboxArr : [];
    inboxId = `mnote_mcp_${Date.now()}`;
    const parsedWeights = parseAvailableWeights(availableWeights);
    const entry = {
      id: inboxId,
      date: today,
      createdAt: nowIso,
      exerciseId,
      exerciseName: exerciseName || exerciseId,
      unifiedCode,
      floor,
      machineCount,
      parsedWeights,
      text: String(noteText).trim(),
      processedByAI: false,
      source: 'gemini_mcp'
    };
    await db.collection('users').doc(targetUid).collection('store').doc('coachv2_machine_inbox').set(
      sanitizeForFirestore({ value: [entry, ...list].slice(0, 200), updatedAt: nowIso, __cleared: false }),
      { merge: true }
    );
  }

  return { success: true, uid: targetUid, date: today, exerciseId, backupId, inboxId };
}

export async function updateSessionSafe({ uid = null, sessionId, patch }) {
  if (!sessionId) throw new Error('sessionId es obligatorio.');
  assertNonEmptyWrite(patch, `history/${sessionId}`);
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const backupId = await backupDocBeforeWrite(db, targetUid, 'history', sessionId, 'update_session');

  await db.collection('users').doc(targetUid).collection('history').doc(sessionId).set(
    sanitizeForFirestore({ ...patch, updatedAt: new Date().toISOString() }),
    { merge: true }
  );

  return { success: true, uid: targetUid, sessionId, backupId };
}

export async function swapExerciseSafe({
  uid = null,
  dayId,
  exerciseId,
  newExercise = null,
  restoreOriginal = false
}) {
  if (!dayId || !exerciseId) throw new Error('dayId y exerciseId son obligatorios.');
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const backupId = await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_swapped_exercises', 'swap_exercise');
  const current = await readStoreDoc(db, targetUid, 'coachv2_swapped_exercises', {});
  const daySwaps = { ...(current?.[dayId] || {}) };

  if (restoreOriginal || !newExercise) {
    delete daySwaps[exerciseId];
  } else {
    if (!newExercise.name) throw new Error('newExercise.name es obligatorio para sustituir.');
    daySwaps[exerciseId] = {
      ...newExercise,
      isSwapped: true,
      updatedAt: new Date().toISOString()
    };
  }

  await db.collection('users').doc(targetUid).collection('store').doc('coachv2_swapped_exercises').set(
    sanitizeForFirestore({
      value: { ...(current || {}), [dayId]: daySwaps },
      updatedAt: new Date().toISOString(),
      __cleared: false
    }),
    { merge: true }
  );

  return { success: true, uid: targetUid, dayId, exerciseId, restored: restoreOriginal || !newExercise, backupId };
}

export async function reorderDayExercisesSafe({ uid = null, dayId, orderedExerciseIds }) {
  if (!dayId || !Array.isArray(orderedExerciseIds) || orderedExerciseIds.length === 0) {
    throw new Error('dayId y orderedExerciseIds (arreglo no vacío) son obligatorios.');
  }
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const backupId = await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_exercise_orders', 'reorder_day');

  await db.collection('users').doc(targetUid).collection('store').doc('coachv2_exercise_orders').set(
    sanitizeForFirestore({
      value: { [dayId]: orderedExerciseIds },
      updatedAt: new Date().toISOString(),
      __cleared: false
    }),
    { merge: true }
  );

  return { success: true, uid: targetUid, dayId, orderedExerciseIds, backupId };
}

export async function modifyDayExercisesSafe({ uid = null, dayId, action = 'add', exercise = null, exerciseId = null }) {
  if (!dayId) throw new Error('dayId es obligatorio.');
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const backupId = await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_custom_day_exercises', `modify_day_${action}`);
  const current = await readStoreDoc(db, targetUid, 'coachv2_custom_day_exercises', {});
  const list = Array.isArray(current?.[dayId]) ? [...current[dayId]] : [];

  if (action === 'add') {
    if (!exercise?.name) throw new Error('exercise.name es obligatorio para action="add".');
    const newItem = {
      id: exercise.id || `custom_mcp_${Date.now()}`,
      name: exercise.name,
      unifiedCode: exercise.unifiedCode || '',
      muscleGroup: exercise.muscleGroup || 'General',
      sets: exercise.sets || 3,
      reps: exercise.reps || '10-12',
      restTime: exercise.restTime || '90 s',
      biomechanics: exercise.biomechanics || '',
      isCustom: true
    };
    list.push(newItem);
  } else if (action === 'remove') {
    if (!exerciseId) throw new Error('exerciseId es obligatorio para action="remove".');
    const idx = list.findIndex(x => x?.id === exerciseId);
    if (idx >= 0) list.splice(idx, 1);
  } else {
    throw new Error('action debe ser "add" o "remove".');
  }

  await db.collection('users').doc(targetUid).collection('store').doc('coachv2_custom_day_exercises').set(
    sanitizeForFirestore({
      value: { ...(current || {}), [dayId]: list },
      updatedAt: new Date().toISOString(),
      __cleared: false
    }),
    { merge: true }
  );

  return { success: true, uid: targetUid, dayId, action, dayCustomCount: list.length, backupId };
}

export async function updateRoutineSafe({ uid = null, customRoutine = null, weekSplitOverride = null }) {
  if (!customRoutine && !weekSplitOverride) {
    throw new Error('Debes proporcionar customRoutine (arreglo de días) o weekSplitOverride.');
  }
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const nowIso = new Date().toISOString();
  const backups = [];

  if (customRoutine) {
    assertNonEmptyWrite(customRoutine, 'coachv2_custom_routine');
    if (!Array.isArray(customRoutine)) throw new Error('customRoutine debe ser un arreglo de días.');
    backups.push(await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_custom_routine', 'update_custom_routine'));
    await db.collection('users').doc(targetUid).collection('store').doc('coachv2_custom_routine').set(
      sanitizeForFirestore({ value: customRoutine, updatedAt: nowIso, __cleared: false }),
      { merge: true }
    );
  }

  if (weekSplitOverride) {
    assertNonEmptyWrite(weekSplitOverride, 'coachv2_week_split_override');
    backups.push(await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_week_split_override', 'update_week_split_override'));
    await db.collection('users').doc(targetUid).collection('store').doc('coachv2_week_split_override').set(
      sanitizeForFirestore({ value: weekSplitOverride, updatedAt: nowIso, __cleared: false }),
      { merge: true }
    );
  }

  return { success: true, uid: targetUid, backups };
}

export async function getMachineProfiles({ uid = null, unifiedCode = '' } = {}) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const [configs, profiles] = await Promise.all([
    readStoreDoc(db, targetUid, 'coachv2_machine_configs', {}),
    readStoreDoc(db, targetUid, 'coachv2_machine_profiles', {})
  ]);

  if (unifiedCode) {
    return {
      uid: targetUid,
      unifiedCode,
      activeConfig: configs?.[unifiedCode] || null,
      profiles: profiles?.[unifiedCode] || []
    };
  }

  return {
    uid: targetUid,
    configsCount: Object.keys(configs || {}).length,
    profilesCount: Object.keys(profiles || {}).length,
    configs,
    profiles
  };
}

export async function addExerciseAlternativeSafe({ uid = null, targetKey, alternative }) {
  if (!targetKey || !alternative?.name) {
    throw new Error('targetKey y alternative.name son obligatorios.');
  }
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const nowIso = new Date().toISOString();
  const backupId = await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_exercise_alternatives', 'add_exercise_alternative');
  const existing = await readStoreDoc(db, targetUid, 'coachv2_exercise_alternatives', {});
  const list = Array.isArray(existing?.[targetKey]) ? [...existing[targetKey]] : [];

  const cleanAlt = sanitizeForFirestore({
    id: alternative.id || `alt_mcp_${Date.now()}`,
    name: String(alternative.name).trim(),
    unifiedCode: alternative.unifiedCode || '',
    desc: alternative.desc || alternative.biomechanics || 'Alternativa añadida por Coach IA',
    equipment: alternative.equipment || '',
    muscleGroup: alternative.muscleGroup || '',
    defaultSets: alternative.defaultSets || undefined,
    defaultReps: alternative.defaultReps || undefined,
    defaultRest: alternative.defaultRest || undefined,
    biomechanics: alternative.biomechanics || '',
    addedByAI: true,
    updatedAt: nowIso
  });

  const idx = list.findIndex(
    item => (cleanAlt.unifiedCode && item?.unifiedCode === cleanAlt.unifiedCode) ||
      String(item?.name || '').toLowerCase() === cleanAlt.name.toLowerCase()
  );
  if (idx >= 0) list[idx] = { ...list[idx], ...cleanAlt };
  else list.push(cleanAlt);

  await db.collection('users').doc(targetUid).collection('store').doc('coachv2_exercise_alternatives').set(
    sanitizeForFirestore({
      value: { ...(existing || {}), [targetKey]: list },
      updatedAt: nowIso,
      __cleared: false
    }),
    { merge: true }
  );

  return { success: true, uid: targetUid, targetKey, alternative: cleanAlt, totalAlternativesForTarget: list.length, backupId };
}

export async function listMachineNotes({ uid = null, includeProcessed = false } = {}) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const inboxArr = await readStoreDoc(db, targetUid, 'coachv2_machine_inbox', []);
  const inboxNotes = Array.isArray(inboxArr)
    ? inboxArr.filter(n => n && (includeProcessed || !n.processedByAI))
    : [];
  return { uid: targetUid, count: inboxNotes.length, inboxNotes };
}

export async function upsertMachineProfileSafe({
  uid = null,
  unifiedCode = '',
  exerciseName = '',
  profileData,
  markInboxNoteIds = []
}) {
  const resolvedCode = unifiedCode || (exerciseName ? getUnifiedCodeForExercise({ name: exerciseName })?.canonical : '');
  if (!resolvedCode || !profileData) {
    throw new Error('Se requiere unifiedCode (o exerciseName válido) y profileData.');
  }
  assertNonEmptyWrite(profileData, `machine_profile/${resolvedCode}`);
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const nowIso = new Date().toISOString();

  const b1 = await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_machine_configs', 'upsert_machine_profile');
  const b2 = await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_machine_profiles', 'upsert_machine_profile');

  // Soporta lista completa `availableWeights` o primeras 2-5 placas `firstPlates` (intuye saltos no lineales)
  const rawSeed = parseAvailableWeights(profileData.firstPlates || profileData.availableWeights);
  let weights = rawSeed;
  if (rawSeed.length >= 2 && rawSeed.length <= 5 && (profileData.type || 'stack') === 'stack') {
    const lastStep = rawSeed[rawSeed.length - 1] - rawSeed[rawSeed.length - 2];
    const safeStep = lastStep > 0 ? lastStep : 10;
    weights = [...rawSeed];
    while (weights.length < 18) {
      weights.push(Math.round((weights[weights.length - 1] + safeStep) * 10) / 10);
    }
  }

  const floorVal = String(profileData.floor || 'Planta Baja').trim();
  const stationVal = String(profileData.station || 'Máquina #1').trim();
  const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const generatedId = `mcp_prof_${slugify(resolvedCode)}_${slugify(floorVal)}_${slugify(stationVal)}`;

  const cleanProfile = sanitizeForFirestore({
    id: profileData.id || generatedId,
    name: profileData.name || `${stationVal} (${floorVal})`,
    floor: floorVal,
    station: stationVal,
    seat: profileData.seat !== undefined ? String(profileData.seat) : '',
    backrest: profileData.backrest !== undefined ? String(profileData.backrest) : '',
    notch: profileData.notch !== undefined ? String(profileData.notch) : '',
    pad: profileData.pad !== undefined ? String(profileData.pad) : '',
    notes: profileData.notes || '',
    type: profileData.type || 'stack',
    firstPlate: parseFloat(profileData.firstPlate) || (weights[0] || 10),
    plateStep: parseFloat(profileData.plateStep) || (weights.length >= 2 ? (weights[weights.length - 1] - weights[weights.length - 2]) : 10),
    microWeight: parseFloat(profileData.microWeight) || 0,
    availableWeights: weights,
    baseWeight: parseFloat(profileData.baseWeight) || 0,
    availablePlates: Array.isArray(profileData.availablePlates) ? profileData.availablePlates.map(Number).filter(n => !isNaN(n) && n > 0) : [45, 35, 25, 10, 5, 2.5],
    dumbbellStep: parseFloat(profileData.dumbbellStep) || 5,
    maxWeight: parseFloat(profileData.maxWeight) || 0,
    maxWeightPerSide: parseFloat(profileData.maxWeightPerSide) || 0,
    machineCount: profileData.machineCount || '',
    supportType: profileData.supportType || '',
    isDefault: profileData.isDefault !== false,
    v44Verified: true,
    source: 'gemini_mcp',
    updatedAt: nowIso
  });

  const existingProfiles = await readStoreDoc(db, targetUid, 'coachv2_machine_profiles', {});
  let list = Array.isArray(existingProfiles?.[resolvedCode]) ? [...existingProfiles[resolvedCode]] : [];
  if (cleanProfile.isDefault) {
    list = list.map(p => (p && typeof p === 'object' ? { ...p, isDefault: false } : p));
  }
  const idx = list.findIndex(p => p?.id === cleanProfile.id || (p?.floor?.toLowerCase() === floorVal.toLowerCase() && p?.station?.toLowerCase() === stationVal.toLowerCase()));
  if (idx >= 0) list[idx] = { ...list[idx], ...cleanProfile };
  else list.push(cleanProfile);

  // Actualizar coachv2_machine_configs solo si es predeterminada o no existe config previa
  const existingConfigs = await readStoreDoc(db, targetUid, 'coachv2_machine_configs', {});
  if (cleanProfile.isDefault || !existingConfigs?.[resolvedCode]) {
    await db.collection('users').doc(targetUid).collection('store').doc('coachv2_machine_configs').set(
      sanitizeForFirestore({ value: { [resolvedCode]: cleanProfile }, updatedAt: nowIso, __cleared: false }),
      { merge: true }
    );
  }

  await db.collection('users').doc(targetUid).collection('store').doc('coachv2_machine_profiles').set(
    sanitizeForFirestore({ value: { [resolvedCode]: list }, updatedAt: nowIso, __cleared: false }),
    { merge: true }
  );

  if (Array.isArray(markInboxNoteIds) && markInboxNoteIds.length > 0) {
    const inboxArr = await readStoreDoc(db, targetUid, 'coachv2_machine_inbox', []);
    if (Array.isArray(inboxArr) && inboxArr.length > 0) {
      const idSet = new Set(markInboxNoteIds);
      const updated = inboxArr.map(item =>
        item && idSet.has(item.id)
          ? { ...item, processedByAI: true, processedAt: nowIso, appliedUnifiedCode: resolvedCode }
          : item
      );
      await db.collection('users').doc(targetUid).collection('store').doc('coachv2_machine_inbox').set(
        sanitizeForFirestore({ value: updated, updatedAt: nowIso, __cleared: false }),
        { merge: true }
      );
    }
  }

  return {
    success: true,
    uid: targetUid,
    unifiedCode: resolvedCode,
    profilesCountForExercise: list.length,
    profile: cleanProfile,
    backups: [b1, b2]
  };
}

export async function createCloudBackup(uid = null, label = 'manual_mcp') {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const storeSnap = await db.collection('users').doc(targetUid).collection('store').get();
  const storeSummary = {};
  storeSnap.forEach(d => {
    if (!/deepseek|api_?key|token|secret/i.test(d.id)) {
      storeSummary[d.id] = d.data();
    }
  });
  const backupId = `full_store_${Date.now()}_${label}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  await db.collection('users').doc(targetUid).collection('backups').doc(backupId).set(
    sanitizeForFirestore({
      createdAt: new Date().toISOString(),
      source: 'adonis-remote-mcp',
      label,
      storeKeysCount: Object.keys(storeSummary).length,
      store: storeSummary
    }),
    { merge: true }
  );
  return { success: true, uid: targetUid, backupId, storeKeysCount: Object.keys(storeSummary).length };
}
