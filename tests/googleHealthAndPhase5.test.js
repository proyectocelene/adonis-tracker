import { describe, it, expect } from 'vitest';
import {
  GOOGLE_HEALTH_SCOPES,
  evaluateScopeCapabilities,
  buildExerciseDataPoint,
  buildBodyMetricsDataPoints
} from '../functions/lib/googleHealthService.js';

describe('Fase 5C: Google Health API v4 Bidireccional', () => {
  it('evaluateScopeCapabilities maneja consentimiento parcial y cero consentimiento sin fallar', () => {
    const empty = evaluateScopeCapabilities([]);
    expect(empty.hasAnyScope).toBe(false);
    expect(empty.canWriteExercise).toBe(false);
    expect(empty.missingScopes).toHaveLength(5);

    const partial = evaluateScopeCapabilities([
      GOOGLE_HEALTH_SCOPES.ACTIVITY_WRITE,
      GOOGLE_HEALTH_SCOPES.METRICS_READ
    ]);
    expect(partial.hasAnyScope).toBe(true);
    expect(partial.canWriteExercise).toBe(true);
    expect(partial.canReadMetrics).toBe(true);
    expect(partial.canReadSleep).toBe(false);
    expect(partial.missingScopes).toHaveLength(3);
  });

  it('buildExerciseDataPoint genera DataPoint oficial de fuerza y cardio Z2', () => {
    const strengthDp = buildExerciseDataPoint({
      id: 'ses_2026-12-08_d2',
      date: '2026-12-08',
      routineName: 'Martes: Cuádriceps & Gemelos',
      durationMinutes: 75,
      volume: 35320,
      completedSets: 17
    });
    expect(strengthDp.exercise.exerciseType).toBe('STRENGTH_TRAINING');
    expect(strengthDp.exercise.metrics.activeEnergyBurned.kcal).toBeGreaterThan(50);

    const cardioDp = buildExerciseDataPoint({
      id: 'ses_2026-12-10_cardio',
      date: '2026-12-10',
      isCardioOnly: true,
      durationMinutes: 40,
      avgHr: 132,
      calories: 310
    });
    expect(cardioDp.exercise.exerciseType).toBe('TREADMILL');
    expect(cardioDp.exercise.metrics.averageHeartRateBpm).toBe(132);
    expect(cardioDp.exercise.metrics.activeEnergyBurned.kcal).toBe(310);
  });

  it('buildBodyMetricsDataPoints construye DataPoints weight (gramos) y body-fat (%)', () => {
    const points = buildBodyMetricsDataPoints({
      date: '2026-12-10',
      weightKg: 77.45,
      bodyFatPct: 24.0
    });
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({
      dataType: 'weight',
      payload: { weight: { grams: 77450 } }
    });
    expect(points[1]).toMatchObject({
      dataType: 'body-fat',
      payload: { bodyFat: { percentage: 24 } }
    });
  });
});
