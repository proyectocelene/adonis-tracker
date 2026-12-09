import { describe, it, expect } from 'vitest';
import {
  sanitizeForFirestore,
  assertNonEmptyWrite,
  parseAvailableWeights,
  estimateEpley1RM
} from '../functions/lib/adonisCoachService.js';
import { verifyBearerToken, MCP_TOOLS } from '../functions/lib/mcpDefinition.js';

describe('Fase D: MCP Remoto HTTPS (Firebase Functions v2)', () => {
  it('verifyBearerToken acepta Bearer, x-api-key o query token válidos y rechaza los inválidos', () => {
    const secret = 'super-secret-token-1234567890';
    expect(verifyBearerToken({ headers: { authorization: `Bearer ${secret}` } }, secret)).toBe(true);
    expect(verifyBearerToken({ headers: { 'x-api-key': secret } }, secret)).toBe(true);
    expect(verifyBearerToken({ query: { token: secret } }, secret)).toBe(true);

    expect(verifyBearerToken({ headers: { authorization: 'Bearer wrong-token' } }, secret)).toBe(false);
    expect(verifyBearerToken({ headers: {} }, secret)).toBe(false);
    expect(verifyBearerToken({ headers: { authorization: `Bearer ${secret}` } }, '')).toBe(false);
  });

  it('expone las 16 herramientas completas de entrenador inteligente', () => {
    expect(MCP_TOOLS).toHaveLength(16);
    const names = MCP_TOOLS.map(t => t.name);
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
  });

  it('helpers de seguridad y cálculo en functions/lib/adonisCoachService funcionan correctamente', () => {
    expect(parseAvailableWeights('10, 30, 50, 70')).toEqual([10, 30, 50, 70]);
    expect(estimateEpley1RM(100, 12)).toBe(140);
    expect(sanitizeForFirestore({ a: 1, b: undefined, c: [1, undefined] })).toEqual({ a: 1, c: [1, null] });
    expect(() => assertNonEmptyWrite({}, 'test')).toThrow();
    expect(() => assertNonEmptyWrite([], 'test')).toThrow();
  });
});
