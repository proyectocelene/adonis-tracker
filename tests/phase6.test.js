import { describe, it, expect } from 'vitest';
import {
  mergeSessionIntoExerciseStats,
  shouldAutoSyncSessionToGoogleHealth
} from '../functions/lib/exerciseStatsHelper.js';
import { buildExerciseDataPoint } from '../functions/lib/googleHealthService.js';

describe('Fase 6: Pre-aggregation, Trigger Auto-Sync Google Health y Calorías objeto', () => {
  it('mergeSessionIntoExerciseStats calcula PR, mejor e1RM confiable, última carga y conteo por unifiedCode', () => {
    const ses1 = {
      id: 'ses_2026-12-01_d2',
      date: '2026-12-01',
      isCompleted: true,
      exercises: {
        d2_e1: {
          name: 'Sentadilla en Máquina Hack (Hack Squat)',
          unifiedCode: '[CUAD-HACK_SQUAT-DISC_01]',
          '1': { weight: 270, reps: 9, completed: true }
        }
      }
    };
    const ses2 = {
      id: 'ses_2026-12-08_d2',
      date: '2026-12-08',
      isCompleted: true,
      exercises: {
        d2_e1: {
          name: 'Sentadilla en Máquina Hack (Hack Squat)',
          unifiedCode: '[CUAD-HACK_SQUAT-DISC_01]',
          '1': { weight: 280, reps: 8, completed: true },
          '2': { weight: 250, reps: 7, completed: true }
        }
      }
    };

    let stats = mergeSessionIntoExerciseStats({}, ses1);
    stats = mergeSessionIntoExerciseStats(stats, ses2);

    const hack = stats['[CUAD-HACK_SQUAT-DISC_01]'];
    expect(hack.prWeight).toBe(280);
    expect(hack.lastWeight).toBe(280);
    expect(hack.lastDate).toBe('2026-12-08');
    expect(hack.sessionsCount).toBe(2);
    expect(hack.best1RM).toBeGreaterThan(340);
  });

  it('shouldAutoSyncSessionToGoogleHealth respeta idempotencia y omite descansos/faltas/borrados', () => {
    expect(shouldAutoSyncSessionToGoogleHealth({ id: 's1', isCompleted: true })).toBe(true);
    expect(shouldAutoSyncSessionToGoogleHealth({ id: 's1', isCompleted: true, googleHealthDataPointId: 'dp_123' })).toBe(false);
    expect(shouldAutoSyncSessionToGoogleHealth({ id: 's1', isRestDay: true })).toBe(false);
    expect(shouldAutoSyncSessionToGoogleHealth({ id: 's1', isMissedDay: true })).toBe(false);
    expect(shouldAutoSyncSessionToGoogleHealth({ id: 's1', deletedAt: '2026-12-10T00:00:00Z' })).toBe(false);
    expect(shouldAutoSyncSessionToGoogleHealth({ id: 's1', isCompleted: false })).toBe(false);
  });

  it('buildExerciseDataPoint extrae totalKcal cuando session.calories es un objeto de useSessionArchiver', () => {
    const dp = buildExerciseDataPoint({
      id: 'ses_2026-12-10_d4',
      date: '2026-12-10',
      durationMinutes: 65,
      calories: { totalKcal: 435, strengthKcal: 260, cardioKcal: 140, epocKcal: 35 }
    });
    expect(dp.exercise.metrics.activeEnergyBurned.kcal).toBe(435);
  });
});
