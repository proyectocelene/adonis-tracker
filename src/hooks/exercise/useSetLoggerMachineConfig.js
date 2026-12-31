import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSyncedStore } from '../useSyncedStore';
import {
  loadMachineProfilesForExercise,
  getActiveMachineConfig,
  saveMachineConfigAndProfiles
} from '@adonis/engine/hooks/useWorkoutCalculations.js';

const EMPTY_OBJ = Object.freeze({});
const EMPTY_ARR = Object.freeze([]);

/**
 * Hook enfocado en la resolución, selección y sincronización de perfiles de maquinaria.
 * Gestiona useSyncedStore sin duplicar listeners y evita bucles o re-renders innecesarios.
 */
export function useSetLoggerMachineConfig({
  exercise,
  exerciseData = EMPTY_OBJ,
  previousData = EMPTY_OBJ,
  workoutHistory = EMPTY_ARR,
  onUpdateExerciseMeta,
  onOpenNewMachineConfig
}) {
  const [globalMachineConfigs, setGlobalMachineConfigs, isConfigsLoading] = useSyncedStore('coachv2_machine_configs', EMPTY_OBJ);
  const [globalMachineProfiles, setGlobalMachineProfiles, isProfilesLoading] = useSyncedStore('coachv2_machine_profiles', EMPTY_OBJ);
  const isStoreLoading = isConfigsLoading || isProfilesLoading;

  const currentMachineConfig = exerciseData?.machineConfig;

  // Extraer perfiles de máquina guardados (Planta Alta / Planta Baja / etc.)
  const exerciseProfiles = useMemo(() => {
    return loadMachineProfilesForExercise(exercise, {
      globalMachineProfiles,
      globalMachineConfigs,
      previousData,
      exerciseData: { machineConfig: currentMachineConfig },
      workoutHistory
    });
  }, [exercise, globalMachineProfiles, globalMachineConfigs, previousData, currentMachineConfig, workoutHistory]);

  // Resuelve la máquina activa (hoy > default > match de piso previo > primer perfil > ULTRAGYM default)
  const activeResolvedConfig = useMemo(() => {
    return getActiveMachineConfig(exerciseProfiles, { machineConfig: currentMachineConfig }, previousData, exercise);
  }, [exerciseProfiles, currentMachineConfig, previousData, exercise]);

  const [machineConfig, setMachineConfig] = useState(() => activeResolvedConfig);

  const onUpdateMetaRef = useRef(onUpdateExerciseMeta);
  useEffect(() => {
    onUpdateMetaRef.current = onUpdateExerciseMeta;
  });

  // Esperar a que Firestore cargue perfiles antes de fijar la máquina en todayWorkoutData;
  // si llega una actualización más reciente desde MCP/nube mientras la tarjeta está abierta, reflejarla en vivo.
  useEffect(() => {
    if (isStoreLoading) return;
    const cloudIsNewer = Boolean(
      activeResolvedConfig?.updatedAt &&
      (!currentMachineConfig?.updatedAt || activeResolvedConfig.updatedAt > currentMachineConfig.updatedAt)
    );
    if (currentMachineConfig && currentMachineConfig.source !== 'ultragym_default' && !cloudIsNewer) {
      setMachineConfig(currentMachineConfig);
    } else if (activeResolvedConfig) {
      setMachineConfig(activeResolvedConfig);
      if (!currentMachineConfig || cloudIsNewer || (currentMachineConfig.source === 'ultragym_default' && activeResolvedConfig.id !== currentMachineConfig.id)) {
        onUpdateMetaRef.current?.({ machineConfig: activeResolvedConfig });
      }
    }
  }, [activeResolvedConfig, currentMachineConfig, isStoreLoading]);

  const handleSaveMachineConfig = useCallback((configData, updatedProfiles) => {
    setMachineConfig(configData);
    saveMachineConfigAndProfiles({
      exercise,
      configData,
      updatedProfiles: updatedProfiles || (configData ? [configData] : []),
      setGlobalMachineProfiles,
      setGlobalMachineConfigs,
      onUpdateExerciseMeta: onUpdateMetaRef.current
    });
  }, [exercise, setGlobalMachineProfiles, setGlobalMachineConfigs]);

  const handleSelectMachineProfile = useCallback((profId) => {
    if (profId === '__NEW__') {
      if (onOpenNewMachineConfig) {
        onOpenNewMachineConfig();
      }
      return;
    }
    const target = exerciseProfiles.find(p => p.id === profId);
    if (target) {
      const updatedList = exerciseProfiles.map(p => ({
        ...p,
        isDefault: p.id === profId
      }));
      handleSaveMachineConfig({ ...target, isDefault: true }, updatedList);
    }
  }, [exerciseProfiles, handleSaveMachineConfig, onOpenNewMachineConfig]);

  return {
    machineConfig,
    setMachineConfig,
    exerciseProfiles,
    activeResolvedConfig,
    handleSaveMachineConfig,
    handleSelectMachineProfile
  };
}
