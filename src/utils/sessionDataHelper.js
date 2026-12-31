import { calculateVolume, isExerciseUnilateral } from '@adonis/engine/hooks/useWorkoutCalculations.js';

/**
 * Busca de forma segura una sesión en el historial para la fecha seleccionada.
 */
export function resolveHistorySession(workoutHistory, selectedDateKey) {
  if (!workoutHistory || workoutHistory.length === 0) return null;
  return workoutHistory.find(s => {
    if (!s) return false;
    if (s.date === selectedDateKey) return true;
    if (s.timestamp) {
      const d = new Date(s.timestamp);
      if (!isNaN(d.getTime())) {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (key === selectedDateKey) return true;
      }
    }
    if (s.id && s.id.includes(`_${selectedDateKey}`)) return true;
    return false;
  }) || null;
}

/**
 * Fusión profunda segura de ejercicios de historial y borrador temporal activo.
 */
export function mergeDraftAndHistoryExercises(histExercises, dateDraft) {
  if (histExercises && dateDraft && typeof dateDraft === 'object') {
    const merged = { ...histExercises };
    Object.keys(dateDraft).forEach(exId => {
      if (!merged[exId]) {
        merged[exId] = dateDraft[exId];
      } else if (typeof dateDraft[exId] === 'object' && dateDraft[exId] !== null) {
        merged[exId] = {
          ...merged[exId],
          ...dateDraft[exId]
        };
        Object.keys(dateDraft[exId]).forEach(setKey => {
          if (typeof dateDraft[exId][setKey] === 'object' && dateDraft[exId][setKey] !== null) {
            merged[exId][setKey] = {
              ...(merged[exId][setKey] || {}),
              ...dateDraft[exId][setKey]
            };
          }
        });
      }
    });
    return merged;
  }
  if (dateDraft && Object.keys(dateDraft).length > 0) {
    return dateDraft;
  }
  if (histExercises && Object.keys(histExercises).length > 0) {
    return histExercises;
  }
  return {};
}

/**
 * Cálculo cuantitativo del volumen acumulado y conteo de series.
 */
export function calculateSessionVolumeAndSets(todayWorkoutData, exercises) {
  let effectiveSetsCount = 0;
  let warmupSetsCount = 0;
  let cardioCount = 0;
  const allCompletedSets = [];

  Object.keys(todayWorkoutData || {}).forEach(exId => {
    const exLogs = todayWorkoutData[exId];
    if (exLogs) {
      if (exLogs.completed && (exLogs.cardioDone || exLogs.machine)) {
        cardioCount++;
      }

      const exDef = (exercises || []).find(e => e.id === exId);
      const isUnilateral = isExerciseUnilateral(exDef, exLogs);

      Object.keys(exLogs).forEach(key => {
        const num = parseInt(key, 10);
        if (!isNaN(num)) {
          const setObj = exLogs[key];
          if (setObj && setObj.completed) {
            if (num <= 0) {
              warmupSetsCount++;
            } else {
              effectiveSetsCount++;
              allCompletedSets.push({
                ...setObj,
                isUnilateral
              });
            }
          }
        }
      });
    }
  });

  const totalVol = calculateVolume(allCompletedSets);
  return {
    volume: Math.round(totalVol),
    completedSets: effectiveSetsCount,
    warmupSets: warmupSetsCount,
    totalSetsCount: effectiveSetsCount + warmupSetsCount,
    cardioCompleted: cardioCount
  };
}

/**
 * Resuelve el peso corporal más reciente del usuario.
 */
export function resolveUserWeight(bodyMetrics, bodyComposition) {
  if (bodyMetrics && bodyMetrics.length > 0) {
    const w = parseFloat(bodyMetrics[bodyMetrics.length - 1]?.weight);
    if (!isNaN(w) && w > 0) return w;
  }
  const compW = parseFloat(bodyComposition?.weightKg);
  return (!isNaN(compW) && compW > 0) ? compW : 78.55;
}

/**
 * Encuentra el índice del primer ejercicio que aún no ha completado todas sus series.
 */
export function calculateFirstUncompletedIdx(exercises, todayWorkoutData) {
  const exList = exercises || [];
  for (let idx = 0; idx < exList.length; idx++) {
    const ex = exList[idx];
    const data = (todayWorkoutData || {})[ex.id];
    if (ex.isCardio) {
      if (!data?.completed) return idx;
    } else {
      const totalSets = parseInt(ex.sets, 10) || 3;
      let completed = 0;
      if (data) {
        for (let s = 1; s <= totalSets; s++) {
          if (data[s]?.completed) completed++;
        }
      }
      if (completed < totalSets) return idx;
    }
  }
  return 0;
}

/**
 * Calcula la progresión por grupo muscular excluyendo estrictamente series de calentamiento (setNum <= 0 o isWarmup).
 */
export function calculateMuscleGroupProgression(workoutHistory = [], selectedMuscleGroup = '', allAvailableExercises = [], formatDateFn = null) {
  const progData = [];
  if (!Array.isArray(workoutHistory) || !selectedMuscleGroup) return progData;
  const targetMg = selectedMuscleGroup.toLowerCase();

  workoutHistory.forEach(ses => {
    if (!ses || !ses.exercises) return;
    let maxGroupWeight = 0;
    let totalGroupVolume = 0;
    let matches = false;

    Object.keys(ses.exercises).forEach(exId => {
      const exData = ses.exercises[exId];
      if (!exData || typeof exData !== 'object') return;
      const exDef = allAvailableExercises.find(e => e.id === exId);
      const mg = exData?.muscleGroup || exDef?.muscleGroup;

      if (mg && mg.toLowerCase().includes(targetMg)) {
        matches = true;
        Object.keys(exData).forEach(setNum => {
          const setNumInt = parseInt(setNum, 10);
          if (!isNaN(setNumInt) && setNumInt > 0) {
            const s = exData[setNum];
            if (s && s.completed && s.weight && !s.isWarmup) {
              let w = parseFloat(s.weight) || 0;
              if (s.unit === 'kg') w *= 2.20462;
              const r = parseFloat(s.reps) || 0;
              if (w > 0 && r > 0) {
                if (w > maxGroupWeight) maxGroupWeight = w;
                totalGroupVolume += (w * r);
              }
            }
          }
        });
      }
    });

    if (matches && (totalGroupVolume > 0 || maxGroupWeight > 0)) {
      progData.push({
        date: formatDateFn ? formatDateFn(ses) : (ses.dateString || ses.date || 'Sesión'),
        maxWeight: Math.round(maxGroupWeight),
        est1RM: Math.round(totalGroupVolume),
        reps: '-',
        unit: 'lbs-reps',
        isDeloadSession: Boolean(ses.isDeloadSession || ses.isDeload || ses.focus?.toLowerCase().includes('deload') || ses.focus?.toLowerCase().includes('descarga'))
      });
    }
  });

  return progData;
}

const DRAFT_DATE_REGEX = /(\d{4}-\d{2}-\d{2})/;

function getLocalTodayIsoKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Poda de forma segura borradores antiguos dentro de `coachv2_active_workouts` para
 * mantener el documento muy por debajo del límite de 1 MiB de Firestore.
 *
 * Reglas de seguridad:
 * - NUNCA elimina el día de hoy (`todayKey`) ni claves sin fecha reconocible.
 * - Elimina claves con antigüedad > `maxAgeDays` (14 días por defecto) si ya están
 *   archivadas en `workoutHistory` O si superan `forcePruneAfterDays` (30 días).
 * - Marca `{ __approvedDrop: true }` cuando hubo podas para coordinar explícitamente
 *   con `DataGuardian` (y `useSyncedStore` limpia la bandera antes de escribir en Firestore).
 */
export function pruneOldActiveWorkoutDrafts(
  currentSessions,
  workoutHistory = [],
  {
    todayKey = getLocalTodayIsoKey(),
    maxAgeDays = 14,
    forcePruneAfterDays = 30
  } = {}
) {
  if (!currentSessions || typeof currentSessions !== 'object' || Array.isArray(currentSessions)) {
    return { prunedSessions: currentSessions, removedKeys: [] };
  }

  const todayMs = new Date(`${todayKey}T12:00:00`).getTime();
  if (isNaN(todayMs)) {
    return { prunedSessions: currentSessions, removedKeys: [] };
  }

  const archivedDates = new Set();
  for (const s of (workoutHistory || [])) {
    if (!s) continue;
    if (typeof s.date === 'string' && DRAFT_DATE_REGEX.test(s.date)) {
      archivedDates.add(s.date.match(DRAFT_DATE_REGEX)[1]);
    }
    if (typeof s.id === 'string' && DRAFT_DATE_REGEX.test(s.id)) {
      archivedDates.add(s.id.match(DRAFT_DATE_REGEX)[1]);
    }
  }

  const next = {};
  const removedKeys = [];

  for (const [key, val] of Object.entries(currentSessions)) {
    const match = key.match(DRAFT_DATE_REGEX);
    if (!match) {
      next[key] = val;
      continue;
    }

    const keyDateStr = match[1];
    if (keyDateStr === todayKey) {
      next[key] = val;
      continue;
    }

    const keyMs = new Date(`${keyDateStr}T12:00:00`).getTime();
    if (isNaN(keyMs)) {
      next[key] = val;
      continue;
    }

    const ageDays = (todayMs - keyMs) / (24 * 60 * 60 * 1000);
    const isArchived = archivedDates.has(keyDateStr);

    if (ageDays > maxAgeDays && (isArchived || ageDays > forcePruneAfterDays)) {
      removedKeys.push(key);
    } else {
      next[key] = val;
    }
  }

  if (removedKeys.length === 0) {
    return { prunedSessions: currentSessions, removedKeys: [] };
  }

  return {
    prunedSessions: { ...next, __approvedDrop: true },
    removedKeys
  };
}
