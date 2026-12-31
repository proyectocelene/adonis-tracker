import { useCallback, useRef } from 'react';
import { recordFieldTransition } from '../../services/diagnosticLogService';

const TRACKED_SET_FIELDS = ['weight', 'reps', 'rpe', 'completed'];

function isEmptyFieldVal(v) {
  return v === '' || v === null || v === undefined || v === 0 || v === '0';
}

export function useSessionUpdater({
  historySession,
  currentSessions,
  selectedDateKey,
  saveSession,
  setCurrentSessions
}) {
  // Refs sincronizadas con el último estado para evitar closures obsoletas y mantener
  // los updaters de React 19 StrictMode 100% puros (sin efectos secundarios dentro).
  const latestSessionsRef = useRef(currentSessions);
  latestSessionsRef.current = currentSessions;
  const latestHistoryRef = useRef(historySession);
  latestHistoryRef.current = historySession;

  const updateSessionDataForCurrentDay = useCallback((updater) => {
    const activeHistory = latestHistoryRef.current;
    const activeSessions = latestSessionsRef.current || {};

    if (activeHistory) {
      const dateDraft = activeSessions?.[`draft_${selectedDateKey}`];
      const baseExercises = {
        ...(activeHistory.exercises || {}),
        ...(dateDraft || {})
      };
      if (dateDraft && activeHistory.exercises) {
        Object.keys(dateDraft).forEach(exId => {
          if (activeHistory.exercises[exId] && typeof dateDraft[exId] === 'object') {
            baseExercises[exId] = {
              ...activeHistory.exercises[exId],
              ...dateDraft[exId]
            };
          }
        });
      }

      const newExercises = updater(baseExercises);

      let recalculatedVol = 0;
      let recSets = 0;
      Object.values(newExercises).forEach(exLogs => {
        if (exLogs && typeof exLogs === 'object') {
          Object.keys(exLogs).forEach(k => {
            if (!isNaN(parseInt(k, 10))) {
              const s = exLogs[k];
              if (s && s.completed) {
                recSets++;
                if (s.repsL !== undefined || s.repsR !== undefined) {
                  const rL = parseFloat(s.repsL) || 0;
                  const rR = parseFloat(s.repsR) || 0;
                  let wL = parseFloat(s.weightL || s.weight) || 0;
                  let wR = parseFloat(s.weightR || s.weight) || 0;
                  if (s.unit === 'kg') {
                    wL *= 2.20462;
                    wR *= 2.20462;
                  }
                  recalculatedVol += (wL * rL) + (wR * rR);
                } else {
                  let w = parseFloat(s.weight) || 0;
                  if (s.unit === 'kg') w *= 2.20462;
                  const r = parseFloat(s.reps) || 0;
                  recalculatedVol += (w * r);
                }
              }
            }
          });
        }
      });

      const nowMs = Date.now();
      const updatedHistory = {
        ...activeHistory,
        exercises: newExercises,
        volume: Math.round(recalculatedVol),
        completedSets: recSets,
        isCompleted: recSets > 0 || recalculatedVol > 0,
        lastModified: nowMs
      };

      // Actualizar refs inmediatamente para toques rápidos consecutivos antes del re-render
      latestHistoryRef.current = updatedHistory;
      latestSessionsRef.current = {
        ...activeSessions,
        [`draft_${selectedDateKey}`]: newExercises,
        [`lastModified_${selectedDateKey}`]: nowMs
      };

      // Updater puro (sin efectos secundarios dentro)
      setCurrentSessions(prev => ({
        ...(prev || {}),
        [`draft_${selectedDateKey}`]: newExercises,
        [`lastModified_${selectedDateKey}`]: nowMs
      }));

      // Efecto secundario fuera del updater puro
      saveSession(updatedHistory);
      return;
    }

    // Sesión activa aún no archivada
    const dayData = activeSessions?.[`draft_${selectedDateKey}`] || {};
    const newDayData = updater(dayData);
    const nowMs = Date.now();

    let startTime = activeSessions?.[`startTime_${selectedDateKey}`];
    if (!startTime) {
      const hasCompletedSetOrCardio = Object.values(newDayData).some(ex => {
        if (!ex) return false;
        if (ex.completed && (ex.cardioDone || ex.machine)) return true;
        return Object.keys(ex).some(k => !isNaN(parseInt(k, 10)) && ex[k]?.completed);
      });
      if (hasCompletedSetOrCardio) {
        startTime = new Date().toISOString();
      }
    }

    latestSessionsRef.current = {
      ...activeSessions,
      [`draft_${selectedDateKey}`]: newDayData,
      [`lastModified_${selectedDateKey}`]: nowMs,
      ...(startTime ? { [`startTime_${selectedDateKey}`]: startTime } : {})
    };

    setCurrentSessions(prev => ({
      ...(prev || {}),
      [`draft_${selectedDateKey}`]: newDayData,
      [`lastModified_${selectedDateKey}`]: nowMs,
      ...(startTime ? { [`startTime_${selectedDateKey}`]: startTime } : {})
    }));
  }, [selectedDateKey, saveSession, setCurrentSessions]);

  const handleUpdateSet = useCallback((exerciseId, setNumber, setData) => {
    const activeSessions = latestSessionsRef.current || {};
    const activeHistory = latestHistoryRef.current;
    const prevSet =
      activeSessions?.[`draft_${selectedDateKey}`]?.[exerciseId]?.[setNumber] ||
      activeHistory?.exercises?.[exerciseId]?.[setNumber] ||
      {};

    // Rastreo forense (fuera del updater puro; user_input va solo al buffer local)
    for (const field of TRACKED_SET_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(setData || {}, field)) {
        const prevVal = prevSet[field];
        const nextVal = setData[field];
        if (!isEmptyFieldVal(prevVal) && isEmptyFieldVal(nextVal)) {
          recordFieldTransition({
            exerciseId,
            setNumber,
            field,
            prevValue: prevVal,
            nextValue: nextVal,
            cause: 'user_input'
          });
        }
      }
    }

    updateSessionDataForCurrentDay(dayData => {
      const exData = dayData[exerciseId] || {};
      const currentSet = exData[setNumber] || {};
      return {
        ...dayData,
        [exerciseId]: {
          ...exData,
          [setNumber]: {
            ...currentSet,
            ...setData
          }
        }
      };
    });
  }, [selectedDateKey, updateSessionDataForCurrentDay]);

  const handleUpdateExerciseMeta = useCallback((exerciseId, metaData) => {
    updateSessionDataForCurrentDay(dayData => ({
      ...dayData,
      [exerciseId]: {
        ...(dayData[exerciseId] || {}),
        ...metaData
      }
    }));
  }, [updateSessionDataForCurrentDay]);

  const handleUpdateCardio = useCallback((exerciseId, cardioData) => {
    updateSessionDataForCurrentDay(dayData => ({
      ...dayData,
      [exerciseId]: {
        ...(dayData[exerciseId] || {}),
        ...cardioData
      }
    }));
  }, [updateSessionDataForCurrentDay]);

  return {
    updateSessionDataForCurrentDay,
    handleUpdateSet,
    handleUpdateExerciseMeta,
    handleUpdateCardio
  };
}
