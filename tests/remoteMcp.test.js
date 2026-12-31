import { describe, it, expect } from 'vitest';
import {
  sanitizeForFirestore,
  assertNonEmptyWrite,
  parseAvailableWeights,
  estimateEpley1RM
} from '../functions/lib/adonisCoachService.js';
import { verifyBearerToken, MCP_TOOLS } from '../functions/lib/mcpDefinition.js';

import { scientificProtocol as srcProtocol } from '@adonis/engine/data/scientificProtocol.js';
import { scientificProtocol as mcpProtocol } from '../functions/vendor/adonis-engine/src/data/scientificProtocol.js';
import { analyzeExercisePerformance as srcAnalyze } from '@adonis/engine/hooks/useWorkoutCalculations.js';
import { analyzeExercisePerformance as mcpAnalyze } from '../functions/vendor/adonis-engine/src/hooks/useWorkoutCalculations.js';
import { getWarmupPlan as srcWarmup } from '@adonis/engine/utils/setLoggerHelpers.js';
import { getWarmupPlan as mcpWarmup } from '../functions/vendor/adonis-engine/src/utils/setLoggerHelpers.js';
import { calculateNutritionPrescription as srcNutrition } from '@adonis/engine/utils/gamificationCalculations.js';
import { calculateNutritionPrescription as mcpNutrition } from '../functions/vendor/adonis-engine/src/utils/gamificationCalculations.js';

describe('Fase D+E: MCP Remoto HTTPS y Paridad Científica 100%', () => {
  it('verifyBearerToken acepta Bearer, x-api-key o query token válidos y rechaza los inválidos', () => {
    const secret = 'super-secret-token-1234567890';
    expect(verifyBearerToken({ headers: { authorization: `Bearer ${secret}` } }, secret)).toBe(true);
    expect(verifyBearerToken({ headers: { 'x-api-key': secret } }, secret)).toBe(true);
    expect(verifyBearerToken({ query: { token: secret } }, secret)).toBe(true);

    expect(verifyBearerToken({ headers: { authorization: 'Bearer wrong-token' } }, secret)).toBe(false);
    expect(verifyBearerToken({ headers: {} }, secret)).toBe(false);
    expect(verifyBearerToken({ headers: { authorization: `Bearer ${secret}` } }, '')).toBe(false);
  });

  it('expone las 21 herramientas completas de entrenador inteligente + motores científicos + Google Health', () => {
    expect(MCP_TOOLS).toHaveLength(21);
    const names = MCP_TOOLS.map(t => t.name);
    expect(names).toContain('adonis_get_health_recovery');
    expect(names).toContain('adonis_sync_workout_to_google_health');
    expect(names).toContain('adonis_get_routine');
    expect(names).toContain('adonis_get_today_workout');
    expect(names).toContain('adonis_add_workout_note');
    expect(names).toContain('adonis_swap_exercise');
    expect(names).toContain('adonis_add_exercise_alternative');
    expect(names).toContain('adonis_reorder_day_exercises');
    expect(names).toContain('adonis_modify_day_exercises');
    expect(names).toContain('adonis_update_routine');
    expect(names).toContain('adonis_get_machine_profiles');
    expect(names).toContain('adonis_upsert_machine_profile');
    expect(names).toContain('adonis_get_day_coach_brief');
    expect(names).toContain('adonis_get_exercise_plan');
    expect(names).toContain('adonis_get_body_goals');
  });

  it('helpers de seguridad y cálculo en functions/lib/adonisCoachService funcionan correctamente', () => {
    expect(parseAvailableWeights('10, 30, 50, 70')).toEqual([10, 30, 50, 70]);
    expect(estimateEpley1RM(100, 12)).toBe(140);
    expect(sanitizeForFirestore({ a: 1, b: undefined, c: [1, undefined] })).toEqual({ a: 1, c: [1, null] });
    expect(() => assertNonEmptyWrite({}, 'test')).toThrow();
    expect(() => assertNonEmptyWrite([], 'test')).toThrow();
  });

  it('paridad exacta 1:1 entre src/ (PWA) y functions/shared/ (MCP): protocolo, progresión, calentamientos y nutrición', () => {
    expect(mcpProtocol.length).toBe(srcProtocol.length);
    expect(mcpProtocol[0].exercises.length).toBe(srcProtocol[0].exercises.length);

    const ex = { unifiedCode: '[PECH-INC_PRESS-MANC_30]', name: 'Press Inclinado con Mancuernas (30°)', warmup: 'Serie 1: 40% x 10 reps | Serie 2: 70% x 4 reps' };
    const prev = {
      date: '2026-12-07',
      '1': { weight: 100, reps: 12, rpe: 8, completed: true },
      '2': { weight: 100, reps: 12, rpe: 8.5, completed: true },
      '3': { weight: 100, reps: 12, rpe: 8.5, completed: true }
    };
    const cfg = { type: 'dumbbells', dumbbellStep: 10, maxWeight: 100, maxWeightPerSide: 50, v44Verified: true };

    const srcTarget = srcAnalyze(prev, '8-12', cfg, { exercise: ex, referenceDate: '2026-12-10' });
    const mcpTarget = mcpAnalyze(prev, '8-12', cfg, { exercise: ex, referenceDate: '2026-12-10' });
    expect(mcpTarget.unifiedTarget).toEqual(srcTarget.unifiedTarget);

    const srcW = srcWarmup(ex, prev, {}, cfg, srcTarget);
    const mcpW = mcpWarmup(ex, prev, {}, cfg, mcpTarget);
    expect(mcpW).toEqual(srcW);

    const comp = { bmr: 1665, weightKg: 75.55 };
    expect(mcpNutrition(comp)).toEqual(srcNutrition(comp));
  });
});
