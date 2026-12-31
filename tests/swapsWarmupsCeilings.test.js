import { describe, it, expect } from 'vitest';
import {
  DEFAULT_ULTRAGYM_MACHINES,
  getExerciseMachineKeys,
  sanitizeMachineProfile
} from '@adonis/engine/utils/machineManager.js';
import {
  roundToAttainableWeight,
  getNextAttainableWeight,
  getUnifiedExerciseTarget
} from '@adonis/engine/hooks/useWorkoutCalculations.js';
import { getWarmupPlan } from '@adonis/engine/utils/setLoggerHelpers.js';
import { getUnifiedCodeForExercise, getHistoricalRecordsForExercise } from '@adonis/engine/utils/exerciseMatcher.js';

describe('Fase A: Swaps en gráficas, calentamientos exactos y tope de mancuernas', () => {
  describe('1. Aislamiento de ejercicios sustituidos (Swap)', () => {
    it('no hereda claves de máquina del ejercicio original cuando isSwapped es true', () => {
      const swappedEx = {
        id: 'd4_e1',
        name: 'Press Inclinado con Mancuernas (30°)',
        unifiedCode: '[PECH-INC_PRESS-MANC_30]',
        originalName: 'Press de Pecho en Máquina Convergente (Chest Press)',
        originalId: 'chest_press_orig',
        isSwapped: true
      };

      const keys = getExerciseMachineKeys(swappedEx);
      expect(keys).toContain('[PECH-INC_PRESS-MANC_30]');
      expect(keys.some(k => k.includes('chest_press'))).toBe(false);
    });

    it('al sustituir Chest Press por Press Inclinado con Mancuernas consulta solo el historial de Mancuernas', () => {
      const history = [
        {
          id: 'ses_1',
          date: '2026-12-01',
          exercises: {
            d4_e1: {
              name: 'Press de Pecho en Máquina Convergente (Chest Press)',
              unifiedCode: '[PECH-CHEST_PRESS-CONV_01]',
              '1': { weight: 155, reps: 10, completed: true }
            }
          }
        },
        {
          id: 'ses_2',
          date: '2026-12-07',
          exercises: {
            d1_e2: {
              name: 'Press Inclinado con Mancuernas (30°)',
              unifiedCode: '[PECH-INC_PRESS-MANC_30]',
              '1': { weight: 100, reps: 12, completed: true }
            }
          }
        }
      ];

      const swappedExercise = {
        id: 'd4_e1',
        name: 'Press Inclinado con Mancuernas (30°)',
        unifiedCode: getUnifiedCodeForExercise({ name: 'Press Inclinado con Mancuernas (30°)' })?.canonical,
        originalName: 'Press de Pecho en Máquina Convergente (Chest Press)',
        isSwapped: true
      };

      expect(swappedExercise.unifiedCode).toBe('[PECH-INC_PRESS-MANC_30]');
      const records = getHistoricalRecordsForExercise(swappedExercise, history, { autoFallback: false });
      expect(records.sessionOccurrences).toHaveLength(1);
      expect(records.sessionOccurrences[0].maxWeight).toBe(100);
    });
  });

  describe('2. Calentamientos exactos según incrementos reales de máquina', () => {
    it('ajusta C1 y C2 a placas exactas disponibles (ej. remo 10, 30, 50, 70) con C1 < C2 < workingWeight', () => {
      const rowMachine = {
        type: 'stack',
        availableWeights: [10, 30, 50, 70, 90, 110],
        v44Verified: true
      };
      const ex = {
        name: 'Remo Sentado sin Apoyo en Pecho',
        warmup: 'Serie 1: 40% x 10 reps | Serie 2: 70% x 4 reps'
      };
      const plan = getWarmupPlan(ex, { '1': { weight: 70, reps: 10, completed: true } }, {}, rowMachine, null);

      expect(plan.requiresWarmup).toBe(true);
      expect(plan.series).toHaveLength(2);
      expect(rowMachine.availableWeights).toContain(plan.series[0].defaultWeight);
      expect(rowMachine.availableWeights).toContain(plan.series[1].defaultWeight);
      expect(plan.series[0].defaultWeight).toBeLessThan(plan.series[1].defaultWeight);
      expect(plan.series[1].defaultWeight).toBeLessThan(70);
      expect(plan.series[0].defaultWeight).toBe(30);
      expect(plan.series[1].defaultWeight).toBe(50);
    });

    it('colapsa a 1 calentamiento si el peso de trabajo está justo encima de la primera placa', () => {
      const rowMachine = {
        type: 'stack',
        availableWeights: [10, 30, 50, 70],
        v44Verified: true
      };
      const ex = {
        name: 'Remo Sentado',
        warmup: 'Serie 1: 40% x 10 reps | Serie 2: 70% x 4 reps'
      };
      const plan = getWarmupPlan(ex, { '1': { weight: 30, reps: 10, completed: true } }, {}, rowMachine, null);

      expect(plan.requiresWarmup).toBe(true);
      expect(plan.series).toHaveLength(1);
      expect(plan.series[0].defaultWeight).toBe(10);
    });

    it('evalúa micro-pesos hacia arriba y hacia abajo en torres con microWeight (ULTRAGYM Lateral Raise)', () => {
      const latMachine = DEFAULT_ULTRAGYM_MACHINES['[HOMB-LAT_RAISE-MAQ_01]']; // 10, 15, 30, 35, 50, 55...
      expect(roundToAttainableWeight(16, latMachine)).toBe(15);
      expect(roundToAttainableWeight(34, latMachine)).toBe(35);
      expect(roundToAttainableWeight(29, latMachine)).toBe(30);
    });
  });

  describe('3. Tope de mancuernas ULTRAGYM (50 lb/lado = 100 lb total)', () => {
    it('no recomienda superar 100 lb en Press Inclinado con Mancuernas y cambia a progresión por reps/técnica', () => {
      const dbConfig = DEFAULT_ULTRAGYM_MACHINES['[PECH-INC_PRESS-MANC_30]'];
      expect(dbConfig.maxWeight).toBe(100);
      expect(dbConfig.maxWeightPerSide).toBe(50);

      expect(getNextAttainableWeight(100, dbConfig, 'up')).toBe(100);
      expect(roundToAttainableWeight(110, dbConfig)).toBe(100);

      const prevData = {
        date: '2026-12-07',
        '1': { weight: 100, reps: 12, rpe: 8, completed: true },
        '2': { weight: 100, reps: 12, rpe: 8.5, completed: true },
        '3': { weight: 100, reps: 12, rpe: 8.5, completed: true }
      };

      const target = getUnifiedExerciseTarget(prevData, '8-12', dbConfig, {
        exercise: { unifiedCode: '[PECH-INC_PRESS-MANC_30]', name: 'Press Inclinado con Mancuernas' },
        referenceDate: '2026-12-09'
      });

      expect(target.strategyType).toBe('ceiling_progression');
      expect(target.isAtMachineCeiling).toBe(true);
      expect(target.targetWeight).toBe(100);
      expect(target.canProgressWeight).toBe(false);
      expect(target.perSetTargets[0].weight).toBe(100);
      expect(target.perSetTargets[0].reps).toBe(13);
    });

    it('sanitizeMachineProfile preserva maxWeight, maxWeightPerSide, machineCount y supportType', () => {
      const sanitized = sanitizeMachineProfile({
        name: 'Remo Sentado PB',
        floor: 'Planta Baja',
        availableWeights: [10, 30, 50, 70],
        maxWeight: 190,
        machineCount: 'única',
        supportType: 'Sin apoyo en pecho',
        v44Verified: true
      });

      expect(sanitized.maxWeight).toBe(190);
      expect(sanitized.machineCount).toBe('única');
      expect(sanitized.supportType).toBe('Sin apoyo en pecho');
      expect(sanitized.availableWeights).toEqual([10, 30, 50, 70]);
    });
  });
});
