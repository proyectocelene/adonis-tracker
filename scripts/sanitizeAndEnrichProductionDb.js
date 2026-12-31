#!/usr/bin/env node
/**
 * Script de Sanitización y Enriquecimiento de Firestore en Producción (Fase 6B).
 * - Por defecto corre en modo `--dry-run` (solo reporta).
 * - Con `--apply`:
 *   1. Crea backup JSON automático en `base de datos pruebas/`.
 *   2. Elimina las 8 claves obsoletas de `users/{uid}/store/`.
 *   3. Enriquece sesiones recientes en `users/{uid}/history/` con `unifiedCode` e `isUnilateral` ({ merge: true }).
 *   4. Publica `users/{uid}/store/coachv2_exercise_catalog` (equivalentes biomecánicos).
 *   5. Genera `users/{uid}/store/coachv2_exercise_stats` (Pre-aggregation de PRs y 1RM).
 */
import {
  getAdminContext,
  fetchUserDatabase,
  createAutoBackup,
  sanitizeForFirestoreAdmin
} from './lib/adminFirestore.js';
import { getUnifiedCodeForExercise } from '@adonis/engine/utils/exerciseMatcher.js';
import { isExerciseUnilateral } from '@adonis/engine/hooks/useWorkoutCalculations.js';
import { UNIFIED_EXERCISE_LIBRARY } from '@adonis/engine/data/unifiedExerciseLibrary.js';
import { scientificProtocol, PROTOCOL_VERSION } from '@adonis/engine/data/scientificProtocol.js';
import { mergeSessionIntoExerciseStats } from '../functions/lib/exerciseStatsHelper.js';

const OBSOLETE_STORE_KEYS = [
  'coachv2_deepseek_api_key',
  'coachv2_offline_sync_queue',
  'coachv2_protocol_adonis_2026_08_13_clean_M4QBeQg6NmeoJZrbQohNlz9CX232',
  'coachv2_protocol_adonis_2026_08_13_clean_guest',
  'coachv2_protocol_adonis_2026_09_07_clean_M4QBeQg6NmeoJZrbQohNlz9CX232',
  'coachv2_protocol_adonis_2026_09_07_clean_guest',
  'coachv2_purge_active_v7_M4QBeQg6NmeoJZrbQohNlz9CX232',
  'coachv2_purge_active_v7_guest'
];

function buildExerciseCatalogDocument() {
  const catalog = {};
  for (const item of UNIFIED_EXERCISE_LIBRARY) {
    if (!item?.unifiedCode) continue;
    catalog[item.unifiedCode] = {
      id: item.id,
      name: item.name,
      unifiedCode: item.unifiedCode,
      muscleGroup: item.muscleGroup || '',
      equipment: item.equipment || '',
      equivalents: []
    };
  }
  for (const day of scientificProtocol) {
    for (const ex of (day.exercises || [])) {
      const code = ex.unifiedCode || getUnifiedCodeForExercise(ex)?.canonical;
      if (!code) continue;
      const eqs = (ex.equivalents || []).map(eq => ({
        name: eq.name,
        unifiedCode: eq.unifiedCode || getUnifiedCodeForExercise(eq)?.canonical || '',
        desc: eq.desc || ''
      }));
      catalog[code] = {
        ...(catalog[code] || {}),
        id: ex.id,
        name: ex.name,
        unifiedCode: code,
        muscleGroup: ex.muscleGroup || catalog[code]?.muscleGroup || '',
        loadFamily: ex.loadFamily || '',
        equivalents: eqs
      };
    }
  }
  return catalog;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const snapshot = await fetchUserDatabase();
  const activeHistory = snapshot.history.filter(s => !s.deletedAt);

  const storeKeysToDelete = OBSOLETE_STORE_KEYS.filter(k => k in snapshot.store);
  const sessionsToEnrich = [];

  // Reconstruir Pre-aggregation completo desde todas las sesiones activas
  let aggregatedStats = {};
  const chronological = [...activeHistory].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

  for (const ses of chronological) {
    const patchExercises = {};
    let needsPatch = false;

    for (const [exKey, exVal] of Object.entries(ses.exercises || {})) {
      if (!exVal || typeof exVal !== 'object' || exKey === 'isWarmupDone') continue;
      const resolvedCode = exVal.unifiedCode || getUnifiedCodeForExercise(exVal)?.canonical || '';
      const resolvedUni = typeof exVal.isUnilateral === 'boolean' ? exVal.isUnilateral : isExerciseUnilateral(exVal, exVal);

      if ((resolvedCode && !exVal.unifiedCode) || typeof exVal.isUnilateral !== 'boolean') {
        needsPatch = true;
        patchExercises[exKey] = {
          ...(resolvedCode && !exVal.unifiedCode ? { unifiedCode: resolvedCode } : {}),
          ...(typeof exVal.isUnilateral !== 'boolean' ? { isUnilateral: resolvedUni } : {})
        };
      }
    }

    if (needsPatch) {
      sessionsToEnrich.push({ id: ses.id, patchExercises });
    }
    aggregatedStats = mergeSessionIntoExerciseStats(aggregatedStats, ses);
  }

  const catalog = buildExerciseCatalogDocument();

  if (!apply) {
    console.log(JSON.stringify({
      dryRun: true,
      uid: snapshot.uid,
      obsoleteStoreKeysFound: storeKeysToDelete,
      sessionsNeedingEnrichment: sessionsToEnrich.length,
      catalogEntries: Object.keys(catalog).length,
      preAggregatedExerciseStats: Object.keys(aggregatedStats).length
    }, null, 2));
    return;
  }

  const backup = await createAutoBackup(snapshot.uid, 'AUTO_BACKUP_BEFORE_PHASE6B');
  const { db } = await getAdminContext();
  const userRef = db.collection('users').doc(snapshot.uid);
  const nowIso = new Date().toISOString();

  // 1. Eliminar 8 claves obsoletas de store/
  for (const key of storeKeysToDelete) {
    await userRef.collection('store').doc(key).delete();
  }

  // 2. Backfill por lotes en history/ con { merge: true }
  for (let i = 0; i < sessionsToEnrich.length; i += 350) {
    const batch = db.batch();
    for (const item of sessionsToEnrich.slice(i, i + 350)) {
      batch.set(
        userRef.collection('history').doc(item.id),
        sanitizeForFirestoreAdmin({ exercises: item.patchExercises, updatedAt: nowIso }),
        { merge: true }
      );
    }
    await batch.commit();
  }

  // 3. Publicar catálogo de equivalentes y pre-aggregation stats
  await userRef.collection('store').doc('coachv2_exercise_catalog').set(
    sanitizeForFirestoreAdmin({
      protocolVersion: PROTOCOL_VERSION,
      value: catalog,
      updatedAt: nowIso,
      __cleared: false
    }),
    { merge: true }
  );

  await userRef.collection('store').doc('coachv2_exercise_stats').set(
    sanitizeForFirestoreAdmin({
      value: aggregatedStats,
      updatedAt: nowIso,
      __cleared: false
    }),
    { merge: true }
  );

  console.log(JSON.stringify({
    dryRun: false,
    uid: snapshot.uid,
    backupFile: backup.fileName,
    deletedStoreKeys: storeKeysToDelete,
    enrichedSessionsCount: sessionsToEnrich.length,
    catalogEntries: Object.keys(catalog).length,
    preAggregatedExerciseStats: Object.keys(aggregatedStats).length
  }, null, 2));
}

main().catch(err => {
  console.error('[sanitizeAndEnrichProductionDb] Error:', err?.message || err);
  process.exit(1);
});
