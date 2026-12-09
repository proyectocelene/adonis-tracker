import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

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
    protocolVersion
  ] = await Promise.all([
    readStoreDoc(db, targetUid, 'coachv2_custom_routine', null),
    readStoreDoc(db, targetUid, 'coachv2_swapped_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_custom_day_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_exercise_orders', {}),
    readStoreDoc(db, targetUid, 'coachv2_week_split_override', null),
    readStoreDoc(db, targetUid, 'coachv2_skipped_exercises', {}),
    readStoreDoc(db, targetUid, 'coachv2_protocol_version', '4.5.1')
  ]);

  return {
    uid: targetUid,
    protocolVersion,
    hasCustomRoutine: Array.isArray(customRoutine) && customRoutine.length > 0,
    customRoutine,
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

export async function getExerciseHistory({ uid = null, exerciseQuery = '', unifiedCode = '', limit = 20 } = {}) {
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const snap = await db.collection('users').doc(targetUid).collection('history').get();
  const q = String(exerciseQuery || '').toLowerCase().trim();
  const uCode = String(unifiedCode || '').trim();
  const occurrences = [];

  snap.forEach(d => {
    const s = d.data();
    if (!s || s.deletedAt || !s.exercises) return;
    for (const [exKey, exData] of Object.entries(s.exercises)) {
      if (!exData || typeof exData !== 'object') continue;
      const nameMatch = q && String(exData.name || '').toLowerCase().includes(q);
      const codeMatch = uCode && String(exData.unifiedCode || '') === uCode;
      if (!nameMatch && !codeMatch) continue;

      const sets = [];
      for (const [k, v] of Object.entries(exData)) {
        const setNum = parseInt(k, 10);
        if (!isNaN(setNum) && setNum > 0 && v && v.completed !== false) {
          const w = parseFloat(v.weight) || 0;
          const r = parseFloat(v.reps) || 0;
          if (w > 0 && r > 0) {
            sets.push({ setNum, weight: w, reps: r, rpe: v.rpe || '', est1RM: estimateEpley1RM(w, r) });
          }
        }
      }
      if (sets.length === 0) continue;
      sets.sort((a, b) => a.setNum - b.setNum);
      const maxWeight = Math.max(...sets.map(x => x.weight));
      const best1RM = Math.max(...sets.map(x => x.est1RM));
      const volume = sets.reduce((sum, x) => sum + (x.weight * x.reps), 0);

      occurrences.push({
        sessionId: d.id,
        date: s.date || '',
        exerciseKey: exKey,
        name: exData.name || exKey,
        unifiedCode: exData.unifiedCode || '',
        maxWeight,
        best1RM,
        volume,
        notes: exData.notes || '',
        machineFieldNote: exData.machineFieldNote || '',
        sets
      });
    }
  });

  occurrences.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return {
    uid: targetUid,
    query: { exerciseQuery, unifiedCode },
    count: occurrences.length,
    occurrences: occurrences.slice(0, Math.max(1, Math.min(50, limit)))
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

export async function upsertMachineProfileSafe({ uid = null, unifiedCode, profileData, markInboxNoteIds = [] }) {
  if (!unifiedCode || !profileData) throw new Error('unifiedCode y profileData son obligatorios.');
  assertNonEmptyWrite(profileData, `machine_profile/${unifiedCode}`);
  const { db } = getDbAndAuth();
  const targetUid = await resolveUid(uid);
  const nowIso = new Date().toISOString();

  const b1 = await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_machine_configs', 'upsert_machine_profile');
  const b2 = await backupDocBeforeWrite(db, targetUid, 'store', 'coachv2_machine_profiles', 'upsert_machine_profile');

  const weights = parseAvailableWeights(profileData.availableWeights);
  const cleanProfile = sanitizeForFirestore({
    id: profileData.id || `mcp_prof_${unifiedCode.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}`,
    name: profileData.name || `${profileData.station || 'Estación'} (${profileData.floor || 'Planta Baja'})`,
    floor: profileData.floor || 'Planta Baja',
    station: profileData.station || 'Máquina #1',
    seat: profileData.seat !== undefined ? String(profileData.seat) : '',
    backrest: profileData.backrest !== undefined ? String(profileData.backrest) : '',
    notch: profileData.notch !== undefined ? String(profileData.notch) : '',
    pad: profileData.pad !== undefined ? String(profileData.pad) : '',
    notes: profileData.notes || '',
    type: profileData.type || 'stack',
    firstPlate: parseFloat(profileData.firstPlate) || (weights[0] || 10),
    plateStep: parseFloat(profileData.plateStep) || (weights.length >= 2 ? (weights[1] - weights[0]) : 10),
    microWeight: parseFloat(profileData.microWeight) || 0,
    availableWeights: weights,
    dumbbellStep: parseFloat(profileData.dumbbellStep) || 5,
    maxWeight: parseFloat(profileData.maxWeight) || 0,
    maxWeightPerSide: parseFloat(profileData.maxWeightPerSide) || 0,
    machineCount: profileData.machineCount || '',
    supportType: profileData.supportType || '',
    isDefault: profileData.isDefault !== false,
    v44Verified: true,
    updatedAt: nowIso
  });

  const existingProfiles = await readStoreDoc(db, targetUid, 'coachv2_machine_profiles', {});
  const list = Array.isArray(existingProfiles?.[unifiedCode]) ? [...existingProfiles[unifiedCode]] : [];
  const idx = list.findIndex(p => p?.id === cleanProfile.id || (p?.floor === cleanProfile.floor && p?.station === cleanProfile.station));
  if (idx >= 0) list[idx] = { ...list[idx], ...cleanProfile };
  else list.push(cleanProfile);

  await db.collection('users').doc(targetUid).collection('store').doc('coachv2_machine_configs').set(
    sanitizeForFirestore({ value: { [unifiedCode]: cleanProfile }, updatedAt: nowIso, __cleared: false }),
    { merge: true }
  );

  await db.collection('users').doc(targetUid).collection('store').doc('coachv2_machine_profiles').set(
    sanitizeForFirestore({ value: { [unifiedCode]: list }, updatedAt: nowIso, __cleared: false }),
    { merge: true }
  );

  if (Array.isArray(markInboxNoteIds) && markInboxNoteIds.length > 0) {
    const inboxArr = await readStoreDoc(db, targetUid, 'coachv2_machine_inbox', []);
    if (Array.isArray(inboxArr) && inboxArr.length > 0) {
      const idSet = new Set(markInboxNoteIds);
      const updated = inboxArr.map(item =>
        item && idSet.has(item.id)
          ? { ...item, processedByAI: true, processedAt: nowIso, appliedUnifiedCode: unifiedCode }
          : item
      );
      await db.collection('users').doc(targetUid).collection('store').doc('coachv2_machine_inbox').set(
        sanitizeForFirestore({ value: updated, updatedAt: nowIso, __cleared: false }),
        { merge: true }
      );
    }
  }

  return { success: true, uid: targetUid, unifiedCode, profile: cleanProfile, backups: [b1, b2] };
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
