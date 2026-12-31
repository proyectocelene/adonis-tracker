import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useModal } from './common/UIComponents';
import ExerciseHeader from './exercise/ExerciseHeader';
import RestTimer from './exercise/RestTimer';
import SetLogger from './exercise/SetLogger';
import ExerciseNotes from './exercise/ExerciseNotes';
import ExerciseBiomechanics from './exercise/ExerciseBiomechanics';
import ExerciseSwap from './exercise/ExerciseSwap';
import { calculateSmartWarmup, getLoadRecommendation, getOverloadTarget, isExerciseUnilateral, loadMachineProfilesForExercise, getActiveMachineConfig } from '@adonis/engine/hooks/useWorkoutCalculations.js';
import { useGlobalTimer, parseRestSecondsFromPrescribed } from '../contexts/GlobalTimerContext';
import { useSyncedStore } from '../hooks/useSyncedStore';
import { UNIFIED_EXERCISE_LIBRARY } from '@adonis/engine/data/unifiedExerciseLibrary.js';
import { normalizeExerciseName, getUnifiedCodeForExercise } from '@adonis/engine/utils/exerciseMatcher.js';
import { loadPersistedUiSession, savePersistedUiSession } from '../utils/uiSessionPersistence';

export default function ExerciseRow({
  exercise,
  exerciseData = {},
  previousData = {},
  onUpdateSet,
  onUpdateExerciseMeta,
  onSwapExercise,
  onMoveUp,
  onMoveDown,
  isFirst,
  isLast,
  isDeferred = false,
  onDeferExercise,
  isSkipped = false,
  skipReason = '',
  onSkipExercise,
  workoutHistory = [],
  todayWorkoutData = {},
  initiallyExpanded = false,
  isExpanded: controlledExpanded,
  onToggleExpand,
  onDeleteCustomExercise,
  isDeloadMode = false
}) {

  const modal = useModal();
  const globalTimer = useGlobalTimer();
  const [internalExpanded, setInternalExpanded] = useState(initiallyExpanded);
  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const [activeSubTab, setActiveSubTab] = useState(() => {
    const saved = loadPersistedUiSession();
    if (saved && saved.expandedExerciseId === exercise?.id && saved.activeSubTab) {
      return saved.activeSubTab;
    }
    return 'logger';
  });
  const [machineSetupInput, setMachineSetupInput] = useState(exerciseData.machineSetup || '');
  const [exerciseNotesInput, setExerciseNotesInput] = useState('');

  useEffect(() => {
    if (isExpanded && exercise?.id) {
      savePersistedUiSession({ expandedExerciseId: exercise.id, activeSubTab });
    }
  }, [isExpanded, exercise?.id, activeSubTab]);

  // Perfiles de máquina y configuración activa resuelta para este ejercicio
  // (respaldado por el Single-Store Registry de useSyncedStore: 0 listeners extra)
  const [globalMachineProfiles] = useSyncedStore('coachv2_machine_profiles', {});
  const [globalMachineConfigs] = useSyncedStore('coachv2_machine_configs', {});

  const activeMachineConfig = useMemo(() => {
    const profiles = loadMachineProfilesForExercise(exercise, {
      globalMachineProfiles,
      globalMachineConfigs,
      previousData,
      exerciseData,
      workoutHistory
    });
    return getActiveMachineConfig(profiles, exerciseData, previousData, exercise);
  }, [exercise, globalMachineProfiles, globalMachineConfigs, previousData, exerciseData, workoutHistory]);

  // Estado del Gesto "Dejar Presionado" (Long Press Reorder Mode)
  const [isReorderMode, setIsReorderMode] = useState(false);
  const longPressTimerRef = useRef(null);

  const startLongPress = () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      setIsReorderMode(true);
      if (navigator.vibrate) navigator.vibrate(60);
    }, 400); // 400ms para activar como launcher móvil
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
  };

  useEffect(() => {
    if (exerciseData.machineSetup !== undefined) {
      setMachineSetupInput(exerciseData.machineSetup);
    }
  }, [exerciseData.machineSetup]);

  if (isSkipped) {
    return (
      <div style={{
        background: 'var(--bg-surface-secondary)',
        border: '1.5px dashed var(--border-subtle)',
        borderRadius: '16px',
        padding: '10px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        width: '100%',
        boxSizing: 'border-box',
        marginBottom: '10px',
        opacity: 0.85
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '10px', background: 'var(--accent-danger-light)', color: 'var(--accent-danger)', padding: '1px 6px', borderRadius: '6px', fontWeight: '900' }}>
              ⏭️ Omitido
            </span>
            <strong style={{ fontSize: '13px', color: 'var(--text-muted)', textDecoration: 'line-through' }}>
              {exercise.name}
            </strong>
          </div>
          <span style={{ fontSize: '10px', color: 'var(--accent-amber)', fontWeight: '700' }}>
            Motivo: {skipReason || 'Máquina no disponible o descompuesta'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onSkipExercise && onSkipExercise(exercise.id, null)}
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '8px',
            padding: '5px 10px',
            fontSize: '11px',
            fontWeight: '800',
            color: 'var(--text-main)',
            cursor: 'pointer',
            flexShrink: 0
          }}
        >
          ↺ Deshacer
        </button>
      </div>
    );
  }

  const totalSets = exerciseData.customSetsCount ? parseInt(exerciseData.customSetsCount) : (parseInt(exercise.sets) || 3);
  const targetReps = exercise.reps || exercise.targetReps || '10-12';
  const restPrescribed = exercise.restTime || '90 s';
  const parsedRestSeconds = parseInt(restPrescribed) || 90;
  
  const effectiveRestSeconds = exerciseData.customRestSeconds ? parseInt(exerciseData.customRestSeconds) : parsedRestSeconds;

  const ensureMeta = () => {
    const resolvedUnifiedCode = exercise.unifiedCode || getUnifiedCodeForExercise(exercise)?.canonical || '';
    if (
      !exerciseData.name ||
      !exerciseData.muscleGroup ||
      exerciseData.name !== exercise.name ||
      (resolvedUnifiedCode && exerciseData.unifiedCode !== resolvedUnifiedCode)
    ) {
      if (onUpdateExerciseMeta) {
        onUpdateExerciseMeta({
          name: exercise.name,
          unifiedCode: resolvedUnifiedCode || undefined,
          muscleGroup: exercise.muscleGroup || 'General',
          customSetsCount: totalSets,
          customRestSeconds: effectiveRestSeconds
        });
      }
    }
  };

  const handleSetChange = (setIndex, fieldOrObj, value) => {
    ensureMeta();
    const currentSet = exerciseData[setIndex] || { 
      weight: '', 
      reps: '', 
      repsL: '',
      repsR: '',
      weightL: '',
      weightR: '',
      rpe: '8', 
      completed: false,
      unit: exercise.defaultUnit || 'lbs'
    };

    if (typeof fieldOrObj === 'object') {
      onUpdateSet(setIndex, {
        ...currentSet,
        ...fieldOrObj
      });
    } else {
      onUpdateSet(setIndex, {
        ...currentSet,
        [fieldOrObj]: value
      });
    }
  };

  const toggleSetComplete = (setIndex) => {
    ensureMeta();
    const isUnilateral = isExerciseUnilateral(exercise, exerciseData);
    const currentSet = exerciseData[setIndex] || { 
      weight: previousData[setIndex]?.weight || '', 
      reps: previousData[setIndex]?.reps || '', 
      repsL: isUnilateral ? (previousData[setIndex]?.repsL || '') : undefined,
      repsR: isUnilateral ? (previousData[setIndex]?.repsR || '') : undefined,
      weightL: previousData[setIndex]?.weightL || '',
      weightR: previousData[setIndex]?.weightR || '',
      rpe: previousData[setIndex]?.rpe || '8', 
      completed: false,
      unit: previousData[setIndex]?.unit || exercise.defaultUnit || 'lbs'
    };

    const newCompleted = !currentSet.completed;

    // 1-toque inteligente (Fase 5): si el usuario marca Check con campos vacíos, usar meta del coach antes de fallback
    let targetFallback = null;
    if (newCompleted && setIndex > 0 && (!currentSet.weight || !currentSet.reps)) {
      targetFallback = getOverloadTarget(
        setIndex,
        previousData,
        targetReps,
        activeMachineConfig,
        previousData[setIndex]?.weight,
        previousData[setIndex]?.reps,
        exerciseData,
        isDeloadMode,
        { exercise }
      );
    }

    let finalReps = currentSet.reps || (targetFallback?.suggestedReps ? String(targetFallback.suggestedReps) : '') || previousData[setIndex]?.reps || targetReps.split('-')[0] || '10';
    if (isUnilateral && (currentSet.repsL || currentSet.repsR)) {
      finalReps = Math.max(parseFloat(currentSet.repsL) || 0, parseFloat(currentSet.repsR) || 0) || finalReps;
    }
    const finalWeight = currentSet.weight || (targetFallback?.suggestedWeight > 0 ? String(targetFallback.suggestedWeight) : '') || previousData[setIndex]?.weight || '';
    const effectiveUnit = currentSet.unit || exercise.defaultUnit || 'lbs';
    const usesWeight = effectiveUnit === 'lbs' || effectiveUnit === 'kg';
    const numericWeight = parseFloat(finalWeight);

    if (newCompleted && usesWeight && (finalWeight === '' || isNaN(numericWeight) || numericWeight <= 0)) {
      if (modal?.showAlert) {
        modal.showAlert({
          title: '⚠️ Peso requerido',
          message: `Ingresa un peso real mayor a 0 ${effectiveUnit} antes de marcar la serie como completada.`,
          variant: 'warning',
          buttonText: 'Entendido'
        });
      }
      return;
    }

    onUpdateSet(setIndex, {
      ...currentSet,
      completed: newCompleted,
      weight: finalWeight,
      reps: String(finalReps)
    });

    // Iniciar temporizador automático al completar una serie efectiva (setIndex > 0, NO en C1/C2)
    if (newCompleted && setIndex > 0 && globalTimer?.startTimer) {
      const restSeconds = parseRestSecondsFromPrescribed(exercise.restTime || effectiveRestSeconds, 90);
      globalTimer.startTimer(restSeconds, exercise.name);
    }

    // AUTOCOMPLETADO INTELIGENTE:
    // Al completar la serie N (para N >= 1), si la serie N+1 está vacía, prellenarla con la misma carga y repeticiones.
    if (newCompleted && setIndex >= 1 && setIndex < totalSets) {
      const nextIndex = setIndex + 1;
      const nextSet = exerciseData[nextIndex];
      const isNextEmpty = !nextSet || (!nextSet.weight && !nextSet.reps && !nextSet.completed);
      if (isNextEmpty && onUpdateSet) {
        onUpdateSet(nextIndex, {
          weight: finalWeight,
          reps: String(finalReps),
          ...(isUnilateral ? { repsL: currentSet.repsL || '', repsR: currentSet.repsR || '' } : {}),
          rpe: currentSet.rpe || '8',
          completed: false,
          unit: currentSet.unit || exercise.defaultUnit || 'lbs'
        });
      }
    }
  };


  const handleAddSet = () => {
    const nextSetNumber = totalSets + 1;
    if (onUpdateExerciseMeta) {
      onUpdateExerciseMeta({ customSetsCount: nextSetNumber });
    }
    const lastSet = exerciseData[totalSets] || previousData[totalSets] || {};
    const clonedSet = {
      weight: lastSet.weight || exerciseData[1]?.weight || '',
      reps: lastSet.reps || targetReps.split('-')[0] || '10',
      rpe: lastSet.rpe || '8',
      completed: false,
      unit: lastSet.unit || exercise.defaultUnit || 'lbs'
    };
    if (onUpdateSet) {
      onUpdateSet(nextSetNumber, clonedSet);
    }
  };

  const handleRemoveSet = () => {
    if (totalSets <= 1) return;
    const newTotal = totalSets - 1;
    if (onUpdateExerciseMeta) {
      onUpdateExerciseMeta({ customSetsCount: newTotal });
    }
  };

  const handleSaveMachineSetup = () => {
    if (onUpdateExerciseMeta) {
      onUpdateExerciseMeta({ machineSetup: machineSetupInput });
    }
  };

  const handleSaveNotes = () => {
    if (!exerciseNotesInput || !exerciseNotesInput.trim()) return;
    ensureMeta();
    const existingHistory = exerciseData.notesHistory || [];
    const newNoteObj = {
      id: `note_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      date: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
      text: exerciseNotesInput.trim()
    };
    const updatedHistory = [newNoteObj, ...existingHistory];

    if (onUpdateExerciseMeta) {
      onUpdateExerciseMeta({ 
        notes: exerciseNotesInput.trim(),
        notesHistory: updatedHistory
      });
      setExerciseNotesInput('');
    }
  };

  const handleDeleteNote = (noteId) => {
    const existingHistory = exerciseData.notesHistory || [];
    const updatedHistory = existingHistory.filter(n => n.id !== noteId);
    if (onUpdateExerciseMeta) {
      onUpdateExerciseMeta({
        notesHistory: updatedHistory,
        notes: updatedHistory.length > 0 ? updatedHistory[0].text : ''
      });
    }
  };

  const legacyNoteList = exerciseData.notes && (!exerciseData.notesHistory || exerciseData.notesHistory.length === 0)
    ? [{ id: 'legacy', date: 'Sesión Actual', text: exerciseData.notes }]
    : [];
  const allNotesList = [...(exerciseData.notesHistory || []), ...legacyNoteList];

  const handleExecuteSwap = async (candidate) => {
    if (!candidate) return;
    const candidateObj = typeof candidate === 'object' ? candidate : { name: candidate };
    
    // Buscar la metadata completa del sustituto en equivalentes o en la biblioteca oficial
    let fullCandidate = { ...candidateObj };
    const matchEq = (exercise.equivalents || []).find(eq => eq.name === fullCandidate.name || eq.id === fullCandidate.id);
    if (matchEq) {
      fullCandidate = { ...matchEq, ...fullCandidate };
    }
    
    // Enriquecer con biblioteca unificada si faltan biomecánica o detalles
    const normCandName = normalizeExerciseName(fullCandidate.name);
    const matchLib = UNIFIED_EXERCISE_LIBRARY.find(x => 
      x.name === fullCandidate.name || 
      x.id === fullCandidate.id ||
      (normCandName && normalizeExerciseName(x.name) === normCandName)
    );
    if (matchLib) {
      fullCandidate = { ...matchLib, ...fullCandidate, biomechanics: fullCandidate.biomechanics || matchLib.biomechanics, warmup: fullCandidate.warmup || matchLib.warmup, mindMuscle: fullCandidate.mindMuscle || matchLib.mindMuscle };
    }

    const resolvedUnifiedCode = fullCandidate.unifiedCode || getUnifiedCodeForExercise(fullCandidate)?.canonical || '';

    try {
      if (onSwapExercise) {
        onSwapExercise(exercise.id, {
          name: fullCandidate.name,
          unifiedCode: resolvedUnifiedCode,
          originalName: exercise.originalName || exercise.name,
          originalUnifiedCode: exercise.originalUnifiedCode || exercise.unifiedCode || '',
          isSwapped: true,
          biomechanics: fullCandidate.biomechanics || '',
          mindMuscle: fullCandidate.mindMuscle || null,
          warmup: fullCandidate.warmup || '',
          muscleGroup: fullCandidate.muscleGroup || exercise.muscleGroup,
          equipment: fullCandidate.equipment || exercise.equipment,
          sets: fullCandidate.defaultSets || exercise.sets || 3,
          reps: fullCandidate.defaultReps || exercise.reps || '10-12',
          restTime: fullCandidate.defaultRest || exercise.restTime || '90 s',
          searchQuery: fullCandidate.searchQuery || `${fullCandidate.name} tecnica biomecanica`,
          loadFamily: fullCandidate.loadFamily || exercise.loadFamily,
          equivalents: fullCandidate.equivalents || exercise.equivalents || []
        });
      }
      setActiveSubTab('logger');
    } catch (err) {
      console.error('Error swapping exercise:', err);
      if (onSwapExercise) {
        onSwapExercise(exercise.id, {
          name: fullCandidate.name,
          unifiedCode: resolvedUnifiedCode,
          originalName: exercise.originalName || exercise.name,
          isSwapped: true
        });
      }
      setActiveSubTab('logger');
    }
  };

  const handlePromptSkip = () => {
    modal.showConfirm({
      title: "¿Omitir este ejercicio hoy?",
      message: `Puedes omitir "${exercise.name}" si todas las máquinas están descompuestas, ocupadas o por molestia articular.\n\nNo penalizará tu consistencia ni racha del heatmap.\n\n¿Marcar como omitido por hoy?`,
      confirmText: "Sí, Omitir",
      cancelText: "Volver",
      variant: "warning",
      onConfirm: () => {
        if (onSkipExercise) {
          onSkipExercise(exercise.id, 'Máquina no disponible o descompuesta');
        }
      }
    });
  };

  const completedSetsCount = (() => {
    let c = 0;
    for (let s = 1; s <= totalSets; s++) {
      if (exerciseData[s]?.completed) c++;
    }
    return c;
  })();

  const isFullyCompleted = completedSetsCount === totalSets && totalSets > 0;

  const googleImagesUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(exercise.name + " ejecucion tecnica biomecanica")}`;
  const youtubeTutorialUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(exercise.name + " como hacer tecnica correcta")}`;

  const warmupSetVal = exerciseData[0] || {};
  const isWarmupSetDone = !!warmupSetVal.completed;
  const suggestedWarmupWeight = calculateSmartWarmup(previousData, exerciseData, 60, activeMachineConfig);
  const loadRecommendation = getLoadRecommendation(targetReps, previousData, activeMachineConfig);

  return (
    <div 
      className="card animate-fade"
      style={{
        padding: '0px',
        marginBottom: '10px',
        borderRadius: 'var(--radius-lg, 16px)',
        background: isFullyCompleted 
          ? 'var(--accent-emerald-subtle)' 
          : 'var(--bg-surface)',
        border: isReorderMode 
          ? '2px solid #8b5cf6' 
          : (isFullyCompleted ? '1.5px solid var(--accent-emerald)' : '1px solid var(--border-subtle)'),
        boxShadow: 'var(--shadow-ios)',
        transition: 'all 0.2s ease',
        overflow: 'hidden'
      }}
    >
      {/* 1. CABECERA STICKY EN EL CELULAR: TITULO COMPLETO 100% ANCHO + GESTO DEJAR PRESIONADO */}
      <ExerciseHeader
        exercise={exercise}
        isExpanded={isExpanded}
        onToggleExpand={onToggleExpand}
        isFullyCompleted={isFullyCompleted}
        totalSets={totalSets}
        targetReps={targetReps}
        completedSetsCount={completedSetsCount}
        isReorderMode={isReorderMode}
        setIsReorderMode={setIsReorderMode}
        startLongPress={startLongPress}
        cancelLongPress={cancelLongPress}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
        isFirst={isFirst}
        isLast={isLast}
        isDeferred={isDeferred}
        onDeferExercise={onDeferExercise}
        onDeleteCustomExercise={onDeleteCustomExercise}
      />


      {/* 2. CONTENIDO EXPANDIDO A 100% FULL-WIDTH SIN MARGENES MALGASTADOS */}
      {isExpanded && (
        <div className="animate-fade" style={{ padding: '10px 12px', width: '100%' }}>
          {/* NAVEGACIÓN DE MINI-PESTAÑAS INTERNAS A TODO EL ANCHO (SEGMENTED PILL) */}
          <div style={{ display: 'flex', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle)', padding: '2px', borderRadius: '11px', marginBottom: '10px', gap: '3px', width: '100%' }}>
            <button
              type="button"
              onClick={() => setActiveSubTab('logger')}
              className="tactile-btn"
              style={{
                flex: 1,
                padding: '6px 4px',
                border: 'none',
                borderRadius: '9px',
                background: activeSubTab === 'logger' ? 'var(--bg-surface-elevated)' : 'transparent',
                color: activeSubTab === 'logger' ? 'var(--accent-blue)' : 'var(--text-muted)',
                fontWeight: activeSubTab === 'logger' ? '900' : '700',
                fontSize: '11px',
                cursor: 'pointer',
                boxShadow: activeSubTab === 'logger' ? 'var(--shadow-ios-sm)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              📊 Series
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('technique')}
              className="tactile-btn"
              style={{
                flex: 1,
                padding: '6px 4px',
                border: 'none',
                borderRadius: '9px',
                background: activeSubTab === 'technique' ? 'var(--bg-surface-elevated)' : 'transparent',
                color: activeSubTab === 'technique' ? '#a78bfa' : 'var(--text-muted)',
                fontWeight: activeSubTab === 'technique' ? '900' : '700',
                fontSize: '11px',
                cursor: 'pointer',
                boxShadow: activeSubTab === 'technique' ? 'var(--shadow-ios-sm)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              💡 Info
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('swap')}
              className="tactile-btn"
              style={{
                flex: 1,
                padding: '6px 4px',
                border: 'none',
                borderRadius: '9px',
                background: activeSubTab === 'swap' ? 'var(--bg-surface-elevated)' : 'transparent',
                color: activeSubTab === 'swap' ? 'var(--accent-emerald)' : 'var(--text-muted)',
                fontWeight: activeSubTab === 'swap' ? '900' : '700',
                fontSize: '11px',
                cursor: 'pointer',
                boxShadow: activeSubTab === 'swap' ? 'var(--shadow-ios-sm)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              🔄 Cambiar
            </button>
            <button
              type="button"
              onClick={handlePromptSkip}
              className="tactile-btn"
              style={{
                padding: '6px 8px',
                border: 'none',
                borderRadius: '9px',
                background: 'transparent',
                color: 'var(--text-muted)',
                fontWeight: '800',
                fontSize: '10.5px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '2px',
                transition: 'all 0.15s ease'
              }}
              title="Marcar si no hiciste el ejercicio o la máquina está ocupada/descompuesta"
            >
              ⏭️ Omitir
            </button>
          </div>

          {/* SUBPESTAÑA 1: SERIES & CARGAS (OPTIMIZADA) */}
          {activeSubTab === 'logger' && (
            <div style={{ width: '100%' }}>
              <RestTimer
                exercise={exercise}
                effectiveRestSeconds={effectiveRestSeconds}
              />
              {/* TABLA DE SERIES DE TRABAJO */}
              <SetLogger
                exercise={exercise}
                exerciseData={exerciseData}
                previousData={previousData}
                totalSets={totalSets}
                suggestedWarmupWeight={suggestedWarmupWeight}
                isWarmupSetDone={isWarmupSetDone}
                loadRecommendation={loadRecommendation}
                handleSetChange={handleSetChange}
                toggleSetComplete={toggleSetComplete}
                handleAddSet={handleAddSet}
                handleRemoveSet={handleRemoveSet}
                onUpdateExerciseMeta={onUpdateExerciseMeta}
                workoutHistory={workoutHistory}
                isDeloadMode={isDeloadMode}
              />
            </div>
          )}

          {/* SUBPESTAÑA 2: INFO, BIOMECÁNICA & NOTAS */}
          {activeSubTab === 'technique' && (
            <ExerciseBiomechanics
              exercise={exercise}
              totalSets={totalSets}
              targetReps={targetReps}
              restPrescribed={restPrescribed}
              googleImagesUrl={googleImagesUrl}
              youtubeTutorialUrl={youtubeTutorialUrl}
              machineSetupInput={machineSetupInput}
              setMachineSetupInput={setMachineSetupInput}
              handleSaveMachineSetup={handleSaveMachineSetup}
              allNotesList={allNotesList}
              exerciseNotesInput={exerciseNotesInput}
              setExerciseNotesInput={setExerciseNotesInput}
              handleSaveNotes={handleSaveNotes}
              handleDeleteNote={handleDeleteNote}
              workoutHistory={workoutHistory}
              todayWorkoutData={todayWorkoutData}
              machineConfig={activeMachineConfig}
            />
          )}

          {/* SUBPESTAÑA 3: SUSTITUIR EJERCICIO */}
          {activeSubTab === 'swap' && (
            <ExerciseSwap
              exercise={exercise}
              onSwapExercise={onSwapExercise}
              handleExecuteSwap={handleExecuteSwap}
              modal={modal}
            />
          )}
        </div>
      )}
    </div>
  );
}
