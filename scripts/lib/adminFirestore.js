import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { sanitizeMachineProfile } from '@adonis/engine/utils/machineManager.js';
import { getUnifiedCodeForExercise, getHistoricalRecordsForExercise } from '@adonis/engine/utils/exerciseMatcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PROJECT_ROOT = path.resolve(__dirname, '../..');
export const BACKUP_DIR = path.join(PROJECT_ROOT, 'base de datos pruebas');
export const DEFAULT_PROJECT_ID = 'coachv2-app';
export const DEFAULT_USER_EMAIL = 'donato.mp3@gmail.com';

const SENSITIVE_KEY_PATTERNS = [/deepseek/i, /api[_-]?key/i, /secret/i, /token/i, /password/i];
const LEGACY_POSITIONAL_KEY_REGEX = /^(coachv2_machine_|adonis_machine_|coachv2_profiles_adonis_machine_)?d\d+_(e\d+|cardio)$/i;

/**
 * Elimina recursivamente campos `undefined` antes de escribir en Firestore.
 */
export function sanitizeForFirestoreAdmin(data) {
  if (data === undefined) return null;
  if (data === null || typeof data !== 'object') return data;
  if (data instanceof Date) return data.toISOString();
  if (Array.isArray(data)) {
    return data.map(item => (item === undefined ? null : sanitizeForFirestoreAdmin(item)));
  }
  const clean = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      clean[key] = sanitizeForFirestoreAdmin(value);
    }
  }
  return clean;
}

/**
 * Purga recursivamente claves sensibles (API keys, tokens) antes de guardar un backup local.
 */
export function stripSensitiveKeys(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(stripSensitiveKeys);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEY_PATTERNS.some(rx => rx.test(k))) continue;
    out[k] = stripSensitiveKeys(v);
  }
  return out;
}

/**
 * Verifica que un payload de escritura no vacíe accidentalmente datos poblados.
 */
export function assertNonEmptyWrite(payload, label = 'documento') {
  if (payload === null || payload === undefined) {
    throw new Error(`[Seguridad Adonis] Escritura bloqueada en "${label}": payload nulo o indefinido.`);
  }
  if (Array.isArray(payload) && payload.length === 0) {
    throw new Error(`[Seguridad Adonis] Escritura bloqueada en "${label}": no se permite sobreescribir con arreglo vacío [].`);
  }
  if (typeof payload === 'object' && !Array.isArray(payload) && Object.keys(payload).length === 0) {
    throw new Error(`[Seguridad Adonis] Escritura bloqueada en "${label}": no se permite sobreescribir con objeto vacío {}.`);
  }
}

/**
 * Resuelve la ruta del archivo Service Account JSON fuera de Git.
 */
export function resolveServiceAccountPath() {
  const candidates = [
    process.env.ADONIS_SERVICE_ACCOUNT_PATH,
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
    path.join(os.homedir(), '.adonis', 'service-account.json'),
    path.join(PROJECT_ROOT, '.secrets', 'service-account.json')
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

let cachedAuth = null;
let cachedDb = null;

/**
 * Inicializa Firebase Admin SDK (ESM modular) de forma perezosa (lazy) y segura.
 */
export async function getAdminContext() {
  if (cachedAuth && cachedDb) {
    return { auth: cachedAuth, db: cachedDb };
  }

  const [{ initializeApp, getApps, cert }, { getFirestore }, { getAuth }] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/firestore'),
    import('firebase-admin/auth')
  ]);

  if (getApps().length === 0) {
    const saPath = resolveServiceAccountPath();
    if (saPath) {
      const saJson = JSON.parse(fs.readFileSync(saPath, 'utf8'));
      initializeApp({
        credential: cert(saJson),
        projectId: saJson.project_id || DEFAULT_PROJECT_ID
      });
    } else {
      throw new Error(
        `No se encontró credencial Service Account de Firebase.\n` +
        `Descarga la llave privada desde Firebase Console (${DEFAULT_PROJECT_ID} → Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada) ` +
        `y guárdala en:\n  ${path.join(os.homedir(), '.adonis', 'service-account.json')}\n` +
        `o configura la variable de entorno ADONIS_SERVICE_ACCOUNT_PATH.`
      );
    }
  }

  cachedAuth = getAuth();
  cachedDb = getFirestore();
  return { auth: cachedAuth, db: cachedDb };
}

/**
 * Resuelve el UID del usuario objetivo (ADONIS_UID, correo donato.mp3@gmail.com o único documento en users/).
 */
export async function resolveTargetUid(explicitUid = null) {
  if (explicitUid) return explicitUid;
  if (process.env.ADONIS_UID) return process.env.ADONIS_UID;

  const { auth, db } = await getAdminContext();
  const targetEmail = process.env.ADONIS_USER_EMAIL || DEFAULT_USER_EMAIL;

  try {
    const userRecord = await auth.getUserByEmail(targetEmail);
    if (userRecord?.uid) return userRecord.uid;
  } catch {
    // Fallback: inspeccionar colección users/
  }

  const usersSnap = await db.collection('users').limit(5).get();
  if (usersSnap.size === 1) {
    return usersSnap.docs[0].id;
  }

  throw new Error(
    `No se pudo resolver el UID automáticamente para "${targetEmail}". ` +
    `Define ADONIS_UID en el entorno o pásalo explícitamente.`
  );
}

/**
 * Lee el snapshot completo de un usuario en Firestore (history, store, meta).
 */
export async function fetchUserDatabase(uid = null) {
  const { db } = await getAdminContext();
  const targetUid = await resolveTargetUid(uid);
  const userRef = db.collection('users').doc(targetUid);

  const [historySnap, storeSnap, metaSnap] = await Promise.all([
    userRef.collection('history').get(),
    userRef.collection('store').get(),
    userRef.collection('meta').get()
  ]);

  const history = [];
  historySnap.forEach(docSnap => {
    history.push({ id: docSnap.id, ...docSnap.data() });
  });
  history.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const store = {};
  storeSnap.forEach(docSnap => {
    store[docSnap.id] = docSnap.data();
  });

  const meta = {};
  metaSnap.forEach(docSnap => {
    meta[docSnap.id] = docSnap.data();
  });

  return { uid: targetUid, history, store, meta };
}

/**
 * Crea un backup JSON completo (sanitizado contra API keys) en `base de datos pruebas/`.
 */
export async function createAutoBackup(uid = null, prefix = 'AUTO_BACKUP_MCP') {
  const snapshot = await fetchUserDatabase(uid);
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `${prefix}_${stamp}.json`;
  const filePath = path.join(BACKUP_DIR, fileName);

  const safePayload = stripSensitiveKeys({
    exportedAt: new Date().toISOString(),
    source: 'adonis-mcp-admin',
    projectId: DEFAULT_PROJECT_ID,
    uid: snapshot.uid,
    historyCount: snapshot.history.length,
    storeKeys: Object.keys(snapshot.store),
    history: snapshot.history,
    store: snapshot.store,
    meta: snapshot.meta
  });

  fs.writeFileSync(filePath, JSON.stringify(safePayload, null, 2), 'utf8');
  return { filePath, fileName, uid: snapshot.uid, historyCount: snapshot.history.length };
}

/**
 * Evalúa si una sesión es sintética de prueba (sin ejercicios reales con peso/reps).
 */
export function isSyntheticTestSession(session) {
  if (!session || session.deletedAt) return false;
  if (session.isRestDay || session.isMissedDay || session.isCardioOnly) return false;
  // Solo marcar como basura sintética el bloque de pruebas iniciales (julio - 10 ago 2026);
  // sesiones posteriores con volume=1000 pueden ser check-ins reales sin detalle.
  const dateStr = String(session.date || '');
  if (!dateStr || dateStr > '2026-08-10') return false;
  const exercises = session.exercises && typeof session.exercises === 'object' ? Object.values(session.exercises) : [];
  const hasRealExercises = exercises.some(ex => {
    if (!ex || typeof ex !== 'object') return false;
    return Object.entries(ex).some(([k, v]) => {
      const n = parseInt(k, 10);
      return !isNaN(n) && n > 0 && v && v.completed !== false && parseFloat(v.weight) > 0 && parseFloat(v.reps) > 0;
    });
  });
  return !hasRealExercises && (session.completedSets === 1 && session.volume === 1000);
}

/**
 * Audita la salud completa de la base de datos del usuario.
 */
export function analyzeDatabaseSnapshot(snapshot) {
  const activeHistory = snapshot.history.filter(s => !s.deletedAt);
  const softDeletedCount = snapshot.history.length - activeHistory.length;
  const syntheticSessions = activeHistory.filter(isSyntheticTestSession);

  // Detectar duplicados por fecha + dayId
  const seenDateDay = new Map();
  const duplicates = [];
  for (const s of activeHistory) {
    const key = `${s.date || 'sin_fecha'}::${s.dayId || 'sin_dia'}`;
    if (seenDateDay.has(key)) {
      duplicates.push({ key, ids: [seenDateDay.get(key), s.id] });
    } else {
      seenDateDay.set(key, s.id);
    }
  }

  // Revisar claves posicionales legadas en machine_configs / machine_profiles
  const configsDoc = snapshot.store.coachv2_machine_configs?.value || snapshot.store.coachv2_machine_configs || {};
  const profilesDoc = snapshot.store.coachv2_machine_profiles?.value || snapshot.store.coachv2_machine_profiles || {};
  const legacyConfigKeys = Object.keys(configsDoc).filter(k => LEGACY_POSITIONAL_KEY_REGEX.test(k));
  const legacyProfileKeys = Object.keys(profilesDoc).filter(k => LEGACY_POSITIONAL_KEY_REGEX.test(k));

  // Revisar notas crudas de máquina pendientes de procesar por IA
  const inboxDoc = snapshot.store.coachv2_machine_inbox?.value || snapshot.store.coachv2_machine_inbox || [];
  const pendingMachineNotes = Array.isArray(inboxDoc)
    ? inboxDoc.filter(n => n && !n.processedByAI)
    : [];

  return {
    uid: snapshot.uid,
    totalHistoryDocs: snapshot.history.length,
    activeSessions: activeHistory.length,
    softDeletedSessions: softDeletedCount,
    latestSessionDate: activeHistory[0]?.date || null,
    oldestSessionDate: activeHistory[activeHistory.length - 1]?.date || null,
    syntheticSessionsCount: syntheticSessions.length,
    syntheticSessionIds: syntheticSessions.map(s => s.id),
    duplicateDateDayCount: duplicates.length,
    duplicates,
    storeKeysCount: Object.keys(snapshot.store).length,
    storeKeys: Object.keys(snapshot.store).sort(),
    legacyConfigKeysCount: legacyConfigKeys.length,
    legacyProfileKeysCount: legacyProfileKeys.length,
    pendingMachineNotesCount: pendingMachineNotes.length,
    migrations: snapshot.meta.migrations || null
  };
}

export async function auditDatabase(uid = null) {
  const snapshot = await fetchUserDatabase(uid);
  return analyzeDatabaseSnapshot(snapshot);
}

/**
 * Consulta sesiones filtrando por rango de fechas, día o nombre de ejercicio.
 */
export async function querySessions({ uid = null, fromDate = null, toDate = null, dayId = null, exerciseQuery = null, limit = 20 } = {}) {
  const snapshot = await fetchUserDatabase(uid);
  let list = snapshot.history.filter(s => !s.deletedAt);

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

  return list.slice(0, Math.max(1, Math.min(100, limit))).map(s => ({
    id: s.id,
    date: s.date,
    dayId: s.dayId,
    routineName: s.routineName,
    completedSets: s.completedSets,
    volume: s.volume,
    notes: s.notes || '',
    exerciseNames: Object.values(s.exercises || {}).map(ex => ex?.name).filter(Boolean),
    exercises: s.exercises || {}
  }));
}

/**
 * Obtiene el historial biomecánico exacto de un ejercicio usando el motor oficial exerciseMatcher.
 */
export async function getExerciseHistoryAdmin({ uid = null, exerciseName = '', unifiedCode = '', matchFamily = false } = {}) {
  const snapshot = await fetchUserDatabase(uid);
  const activeHistory = snapshot.history.filter(s => !s.deletedAt);
  const queryEx = {
    name: exerciseName,
    unifiedCode: unifiedCode || getUnifiedCodeForExercise({ name: exerciseName })?.canonical || ''
  };
  const records = getHistoricalRecordsForExercise(queryEx, activeHistory, {
    matchFamily,
    autoFallback: false
  });
  return {
    query: queryEx,
    occurrencesCount: records.sessionOccurrences?.length || 0,
    occurrences: records.sessionOccurrences || []
  };
}

/**
 * Actualiza una sesión existente con { merge: true } y backup automático previo obligatorio.
 */
export async function updateSessionSafe({ uid = null, sessionId, patch }) {
  if (!sessionId) throw new Error('sessionId es obligatorio.');
  assertNonEmptyWrite(patch, `history/${sessionId}`);

  const backup = await createAutoBackup(uid, 'AUTO_BACKUP_BEFORE_UPDATE_SESSION');
  const { db } = await getAdminContext();
  const docRef = db.collection('users').doc(backup.uid).collection('history').doc(sessionId);

  const safePatch = sanitizeForFirestoreAdmin({
    ...patch,
    updatedAt: new Date().toISOString()
  });

  await docRef.set(safePatch, { merge: true });
  return { success: true, uid: backup.uid, sessionId, backupFile: backup.fileName };
}

/**
 * Lista todas las notas crudas de máquina guardadas en `coachv2_machine_inbox` y en sesiones recientes.
 */
export async function listMachineNotes({ uid = null, includeProcessed = false } = {}) {
  const snapshot = await fetchUserDatabase(uid);
  const inboxRaw = snapshot.store.coachv2_machine_inbox?.value ?? snapshot.store.coachv2_machine_inbox ?? [];
  const inboxNotes = Array.isArray(inboxRaw)
    ? inboxRaw.filter(n => n && (includeProcessed || !n.processedByAI))
    : [];

  const sessionFieldNotes = [];
  for (const s of snapshot.history.filter(x => !x.deletedAt).slice(0, 30)) {
    for (const [exId, exData] of Object.entries(s.exercises || {})) {
      if (exData?.machineFieldNote || exData?.machineSetup) {
        sessionFieldNotes.push({
          sessionId: s.id,
          date: s.date,
          exerciseId: exId,
          exerciseName: exData.name || exId,
          unifiedCode: exData.unifiedCode || '',
          machineFieldNote: exData.machineFieldNote || '',
          machineSetup: exData.machineSetup || ''
        });
      }
    }
  }

  return {
    uid: snapshot.uid,
    pendingInboxCount: inboxNotes.length,
    inboxNotes,
    recentSessionMachineNotes: sessionFieldNotes
  };
}

/**
 * Guarda/actualiza un perfil estructurado de máquina en `coachv2_machine_configs` y `coachv2_machine_profiles`
 * con `{ merge: true }` y backup automático previo. Opcionalmente marca notas de inbox como procesadas.
 */
export async function upsertMachineProfileSafe({ uid = null, unifiedCode, profileData, markInboxNoteIds = [] }) {
  if (!unifiedCode || !profileData) {
    throw new Error('unifiedCode y profileData son obligatorios.');
  }

  const backup = await createAutoBackup(uid, 'AUTO_BACKUP_BEFORE_MACHINE_PROFILE');
  const { db } = await getAdminContext();
  const userRef = db.collection('users').doc(backup.uid);
  const nowIso = new Date().toISOString();

  const sanitizedProfile = sanitizeMachineProfile(
    { ...profileData, v44Verified: true, updatedAt: nowIso },
    profileData.name || unifiedCode,
    1
  );

  // Leer perfiles existentes para hacer merge sin borrar otras estaciones de la misma máquina
  const profilesSnap = await userRef.collection('store').doc('coachv2_machine_profiles').get();
  const existingProfilesVal = profilesSnap.exists ? (profilesSnap.data()?.value || {}) : {};
  const currentList = Array.isArray(existingProfilesVal[unifiedCode]) ? [...existingProfilesVal[unifiedCode]] : [];
  const idx = currentList.findIndex(p => p?.id === sanitizedProfile.id || (p?.floor === sanitizedProfile.floor && p?.station === sanitizedProfile.station));
  if (idx >= 0) {
    currentList[idx] = { ...currentList[idx], ...sanitizedProfile };
  } else {
    currentList.push(sanitizedProfile);
  }

  await userRef.collection('store').doc('coachv2_machine_configs').set(
    sanitizeForFirestoreAdmin({
      value: { [unifiedCode]: sanitizedProfile },
      updatedAt: nowIso,
      __cleared: false
    }),
    { merge: true }
  );

  await userRef.collection('store').doc('coachv2_machine_profiles').set(
    sanitizeForFirestoreAdmin({
      value: { [unifiedCode]: currentList },
      updatedAt: nowIso,
      __cleared: false
    }),
    { merge: true }
  );

  if (Array.isArray(markInboxNoteIds) && markInboxNoteIds.length > 0) {
    const inboxSnap = await userRef.collection('store').doc('coachv2_machine_inbox').get();
    const inboxVal = inboxSnap.exists ? (inboxSnap.data()?.value || []) : [];
    if (Array.isArray(inboxVal) && inboxVal.length > 0) {
      const idSet = new Set(markInboxNoteIds);
      const updatedInbox = inboxVal.map(item =>
        item && idSet.has(item.id)
          ? { ...item, processedByAI: true, processedAt: nowIso, appliedUnifiedCode: unifiedCode }
          : item
      );
      await userRef.collection('store').doc('coachv2_machine_inbox').set(
        sanitizeForFirestoreAdmin({ value: updatedInbox, updatedAt: nowIso, __cleared: false }),
        { merge: true }
      );
    }
  }

  return {
    success: true,
    uid: backup.uid,
    unifiedCode,
    profile: sanitizedProfile,
    backupFile: backup.fileName
  };
}

/**
 * Sanitiza la base de datos: marca soft-delete a sesiones sintéticas de prueba y/o limpia claves posicionales.
 * Por defecto corre en modo dryRun = true (solo reporta sin modificar nada).
 */
export async function sanitizeDatabaseSafe({ uid = null, dryRun = true, softDeleteSynthetic = true } = {}) {
  const snapshot = await fetchUserDatabase(uid);
  const report = analyzeDatabaseSnapshot(snapshot);

  if (dryRun) {
    return {
      dryRun: true,
      uid: snapshot.uid,
      wouldSoftDeleteSynthetic: softDeleteSynthetic ? report.syntheticSessionIds : [],
      legacyConfigKeysDetected: report.legacyConfigKeysCount,
      legacyProfileKeysDetected: report.legacyProfileKeysCount,
      message: 'Modo simulación (dryRun=true). No se modificó ningún dato.'
    };
  }

  const backup = await createAutoBackup(snapshot.uid, 'AUTO_BACKUP_BEFORE_SANITIZE');
  const { db } = await getAdminContext();
  const userRef = db.collection('users').doc(snapshot.uid);
  const nowIso = new Date().toISOString();

  const softDeletedIds = [];
  if (softDeleteSynthetic && report.syntheticSessionIds.length > 0) {
    const batch = db.batch();
    for (const sesId of report.syntheticSessionIds) {
      const ref = userRef.collection('history').doc(sesId);
      batch.set(ref, { deletedAt: nowIso, updatedAt: nowIso, deletedReason: 'synthetic_test_cleanup_mcp' }, { merge: true });
      softDeletedIds.push(sesId);
    }
    await batch.commit();
  }

  return {
    dryRun: false,
    uid: snapshot.uid,
    backupFile: backup.fileName,
    softDeletedSyntheticIds: softDeletedIds
  };
}
