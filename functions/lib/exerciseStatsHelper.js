import { getUnifiedCodeForExercise } from '#adonis-engine/utils/exerciseMatcher.js';
import { calculate1RM, isEpleyReliable } from '#adonis-engine/hooks/useWorkoutCalculations.js';

/**
 * Extrae métricas agregadas por ejercicio (`unifiedCode`) de una sesión individual
 * y las fusiona en el mapa de pre-agregación `coachv2_exercise_stats`.
 */
export function mergeSessionIntoExerciseStats(existingStats = {}, session = {}) {
  if (!session || session.deletedAt || session.isRestDay || session.isMissedDay) {
    return existingStats;
  }
  const next = { ...(existingStats || {}) };
  const dateStr = session.date || '';

  for (const [exKey, exData] of Object.entries(session.exercises || {})) {
    if (!exData || typeof exData !== 'object' || exKey === 'isWarmupDone') continue;
    const uCode = exData.unifiedCode || getUnifiedCodeForExercise(exData)?.canonical || '';
    if (!uCode) continue;

    let sessionMaxW = 0;
    let sessionBest1RM = 0;
    let sessionVolume = 0;
    let completedSetsCount = 0;

    for (const [k, s] of Object.entries(exData)) {
      const setNum = parseInt(k, 10);
      if (isNaN(setNum) || setNum <= 0 || !s || s.completed === false || s.isWarmup) continue;
      const w = parseFloat(s.weight) || 0;
      const r = parseFloat(s.reps) || 0;
      if (w <= 0 || r <= 0) continue;
      completedSetsCount++;
      if (w > sessionMaxW) sessionMaxW = w;
      sessionVolume += w * r;
      if (isEpleyReliable(r)) {
        const rm = calculate1RM(w, r);
        if (rm > sessionBest1RM) sessionBest1RM = rm;
      }
    }

    if (completedSetsCount === 0) continue;

    const prev = next[uCode] || {
      unifiedCode: uCode,
      name: exData.name || uCode,
      prWeight: 0,
      best1RM: 0,
      lastWeight: 0,
      lastDate: '',
      sessionsCount: 0,
      sessionIds: []
    };

    const seenIds = new Set(Array.isArray(prev.sessionIds) ? prev.sessionIds : []);
    const isNewSession = session.id ? !seenIds.has(session.id) : true;
    if (session.id) seenIds.add(session.id);

    const isNewerOrSame = !prev.lastDate || dateStr >= prev.lastDate;

    next[uCode] = {
      unifiedCode: uCode,
      name: exData.name || prev.name || uCode,
      prWeight: Math.max(prev.prWeight || 0, sessionMaxW),
      best1RM: Math.max(prev.best1RM || 0, sessionBest1RM),
      lastWeight: isNewerOrSame ? sessionMaxW : (prev.lastWeight || sessionMaxW),
      lastVolume: isNewerOrSame ? Math.round(sessionVolume) : (prev.lastVolume || 0),
      lastDate: isNewerOrSame ? dateStr : prev.lastDate,
      sessionsCount: isNewSession ? (prev.sessionsCount || 0) + 1 : (prev.sessionsCount || seenIds.size),
      sessionIds: Array.from(seenIds).slice(-120)
    };
  }

  return next;
}

/**
 * Evalúa si una sesión archivada debe disparar auto-sync hacia Google Health.
 */
export function shouldAutoSyncSessionToGoogleHealth(session) {
  if (!session || !session.id) return false;
  if (session.deletedAt) return false;
  if (session.isRestDay || session.isMissedDay) return false;
  if (session.isCompleted === false) return false;
  if (session.googleHealthDataPointId) return false;
  return true;
}
