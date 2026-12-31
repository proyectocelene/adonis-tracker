import { describe, it, expect } from 'vitest';
import { buildFirestoreMergeValue } from '../src/services/storeSyncHelper.js';
import {
  isSkipActiveForDate,
  filterActiveSkippedExercisesForDay,
  pruneExpiredSkipsForDay
} from '../src/utils/skippedExercisesHelper.js';
import {
  calculateNutritionPrescription,
  calculateTruePhysiqueProjection
} from '@adonis/engine/utils/gamificationCalculations.js';

describe('Firestore nested key deletion (buildFirestoreMergeValue)', () => {
  const sentinel = () => ({ __type: 'deleteField' });

  it('inyecta deleteField() cuando se elimina un ejercicio omitido dentro de un día', () => {
    const prev = {
      d5: {
        d5_e6: { skippedAt: '2026-09-11T18:00:00.000Z', reason: 'Ocupada' },
        d5_e4: { date: '2026-11-28', skippedAt: '2026-11-28T14:00:00.000Z', reason: 'Ocupada' }
      },
      d6: {
        d6_e6: { skippedAt: '2026-09-12T18:00:00.000Z', reason: 'No disponible' }
      }
    };

    const next = {
      d5: {
        d5_e4: { date: '2026-11-28', skippedAt: '2026-11-28T14:00:00.000Z', reason: 'Ocupada' }
      },
      d6: {}
    };

    const payloadValue = buildFirestoreMergeValue(prev, next, sentinel);

    expect(payloadValue.d5.d5_e6).toEqual({ __type: 'deleteField' });
    expect(payloadValue.d5.d5_e4).toEqual(next.d5.d5_e4);
    expect(payloadValue.d6.d6_e6).toEqual({ __type: 'deleteField' });
  });

  it('inyecta deleteField() en claves de nivel superior borradas y respeta arrays sin tocar', () => {
    const prev = { a: 1, b: { x: 10 } };
    const next = { a: 1 };
    const merged = buildFirestoreMergeValue(prev, next, sentinel);
    expect(merged).toEqual({ a: 1, b: { __type: 'deleteField' } });

    const arrNext = [1, 2];
    expect(buildFirestoreMergeValue([1, 2, 3], arrNext, sentinel)).toEqual([1, 2]);
  });
});

describe('skippedExercisesHelper (acotado por fecha)', () => {
  it('ignora omisiones antiguas de septiembre en sesiones actuales', () => {
    const today = '2026-11-28';
    const rawDaySkips = {
      d5_e6: { skippedAt: '2026-09-11T19:00:00.000Z', reason: 'Máquina ocupada' },
      d5_e4: { date: '2026-11-28', skippedAt: '2026-11-28T15:10:00.000Z', reason: 'Ocupada hoy' }
    };

    expect(isSkipActiveForDate(rawDaySkips.d5_e6, today)).toBe(false);
    expect(isSkipActiveForDate(rawDaySkips.d5_e4, today)).toBe(true);

    const active = filterActiveSkippedExercisesForDay(rawDaySkips, today);
    expect(Object.keys(active)).toEqual(['d5_e4']);

    const pruned = pruneExpiredSkipsForDay(rawDaySkips, today);
    expect(pruned).toEqual({ d5_e4: rawDaySkips.d5_e4 });
  });

  it('reconoce omisiones legacy sin campo date únicamente en su día original', () => {
    const legacy = { skippedAt: '2026-09-11T12:00:00.000Z', reason: 'Antiguo' };
    expect(isSkipActiveForDate(legacy, '2026-09-11')).toBe(true);
    expect(isSkipActiveForDate(legacy, '2026-11-28')).toBe(false);
  });
});

describe('Alineación clínica de recomposición corporal', () => {
  it('calcula macros alineados con el protocolo clínico (170 g proteína y piso BMR real)', () => {
    const comp = {
      weightKg: 75.55,
      heightCm: 174,
      bodyFatPct: 23.0,
      fatFreeMassKg: 58.17,
      bmr: 1665
    };

    const rx = calculateNutritionPrescription(comp);
    expect(rx.bmrFloor).toBe(1665);
    expect(rx.estimatedTdee).toBe(2414);
    expect(rx.targetCalories).toBe(1914);
    expect(rx.targetProteinG).toBe(170);
    expect(rx.targetFatG).toBe(53);
    expect(rx.targetCarbsG).toBe(189);
  });

  it('deriva el peso ideal por masa libre de grasa cuando no hay targetWeightKg explícito', () => {
    const proj = calculateTruePhysiqueProjection(
      {
        weightKg: 75.55,
        heightCm: 174,
        bodyFatPct: 23.0,
        fatFreeMassKg: 58.17,
        bmr: 1665
      },
      { targetFatPct: 12.0, goalType: 'recomposition' },
      5,
      0
    );

    expect(proj.targetWeightKg).toBe(66.1);
    expect(proj.targetFatPct).toBe(12.0);
  });
});
