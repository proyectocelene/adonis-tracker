import { describe, it, expect } from 'vitest';
import {
  sanitizeForFirestoreAdmin,
  stripSensitiveKeys,
  assertNonEmptyWrite,
  isSyntheticTestSession,
  analyzeDatabaseSnapshot
} from '../scripts/lib/adminFirestore.js';

describe('Fase B: Capa segura adminFirestore (MCP / CLI)', () => {
  it('sanitizeForFirestoreAdmin elimina undefined en objetos y convierte undefined en null en arrays', () => {
    const cleaned = sanitizeForFirestoreAdmin({
      notes: 'Bajé a 250 lb para mejor forma',
      unused: undefined,
      nested: { a: 1, b: undefined },
      arr: [10, undefined, 30]
    });

    expect(cleaned).toEqual({
      notes: 'Bajé a 250 lb para mejor forma',
      nested: { a: 1 },
      arr: [10, null, 30]
    });
    expect('unused' in cleaned).toBe(false);
  });

  it('stripSensitiveKeys elimina API keys y tokens de cualquier nivel', () => {
    const safe = stripSensitiveKeys({
      store: {
        coachv2_deepseek_api_key: 'sk-secret-123',
        coachv2_machine_configs: { ok: true },
        nested: { accessToken: 'tok_xyz', floor: 'Planta Baja' }
      }
    });

    expect(safe.store.coachv2_deepseek_api_key).toBeUndefined();
    expect(safe.store.nested.accessToken).toBeUndefined();
    expect(safe.store.coachv2_machine_configs).toEqual({ ok: true });
    expect(safe.store.nested.floor).toBe('Planta Baja');
  });

  it('assertNonEmptyWrite bloquea escrituras con {}, [], null o undefined', () => {
    expect(() => assertNonEmptyWrite({}, 'test')).toThrow();
    expect(() => assertNonEmptyWrite([], 'test')).toThrow();
    expect(() => assertNonEmptyWrite(null, 'test')).toThrow();
    expect(() => assertNonEmptyWrite(undefined, 'test')).toThrow();
    expect(() => assertNonEmptyWrite({ notes: 'ok' }, 'test')).not.toThrow();
  });

  it('detecta sesiones sintéticas de prueba sin marcar sesiones reales ni días de descanso', () => {
    const synthetic = { id: 'ses_fake', date: '2026-07-15', completedSets: 1, volume: 1000, exercises: {} };
    const real = {
      id: 'ses_real',
      date: '2026-12-09',
      completedSets: 12,
      volume: 18500,
      exercises: { d3_e1: { name: 'Hack Squat', '1': { weight: 250, reps: 8, completed: true } } }
    };
    const restDay = { id: 'ses_rest', date: '2026-12-06', isRestDay: true, completedSets: 0, volume: 0 };

    expect(isSyntheticTestSession(synthetic)).toBe(true);
    expect(isSyntheticTestSession(real)).toBe(false);
    expect(isSyntheticTestSession(restDay)).toBe(false);
  });

  it('analyzeDatabaseSnapshot reporta sesiones activas, duplicados, sintéticas y notas pendientes', () => {
    const report = analyzeDatabaseSnapshot({
      uid: 'uid_test',
      history: [
        { id: 's1', date: '2026-12-09', dayId: 'd3', completedSets: 10, volume: 12000, exercises: { d3_e1: { '1': { weight: 250, reps: 8, completed: true } } } },
        { id: 's2', date: '2026-12-09', dayId: 'd3', completedSets: 10, volume: 12000, exercises: { d3_e1: { '1': { weight: 250, reps: 8, completed: true } } } },
        { id: 's3', date: '2026-07-15', dayId: 'd1', completedSets: 1, volume: 1000, exercises: {} },
        { id: 's4', date: '2026-11-01', dayId: 'd2', deletedAt: '2026-11-02T00:00:00Z' }
      ],
      store: {
        coachv2_machine_configs: { value: { coachv2_machine_d1_e1: { plateStep: 10 }, '[PECH-CHEST_PRESS-CONV_01]': { plateStep: 15 } } },
        coachv2_machine_profiles: { value: {} },
        coachv2_machine_inbox: { value: [{ id: 'n1', text: 'Remo 10,30,50,70', processedByAI: false }, { id: 'n2', text: 'Vieja', processedByAI: true }] }
      },
      meta: { migrations: { v2_single_source_of_truth: true } }
    });

    expect(report.activeSessions).toBe(3);
    expect(report.softDeletedSessions).toBe(1);
    expect(report.duplicateDateDayCount).toBe(1);
    expect(report.syntheticSessionsCount).toBe(1);
    expect(report.legacyConfigKeysCount).toBe(1);
    expect(report.pendingMachineNotesCount).toBe(1);
  });
});
