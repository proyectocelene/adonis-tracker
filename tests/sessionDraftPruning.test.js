import { describe, it, expect } from 'vitest';
import { pruneOldActiveWorkoutDrafts } from '../src/utils/sessionDataHelper.js';
import { validateDatasetChange } from '../src/services/dataGuardian.js';

describe('pruneOldActiveWorkoutDrafts', () => {
  it('poda borradores >14d archivados y >30d antiguos, pero nunca toca hoy ni borradores recientes', () => {
    const sessions = {
      'draft_2026-12-31': { d1_e1: { 1: { weight: 30 } } },       // hoy -> conservar
      'startTime_2026-12-31': '2026-12-31T10:00:00Z',              // hoy -> conservar
      'draft_2026-12-25': { d1_e1: { 1: { weight: 30 } } },       // 6 días -> conservar
      'draft_2026-12-10': { d1_e1: { 1: { weight: 30 } } },       // 21 días, archivado -> podar
      'draft_2026-12-11': { d1_e1: { 1: { weight: 30 } } },       // 20 días, NO archivado (<30d) -> conservar
      'draft_2026-09-17': { d1_e1: { 1: { weight: 25 } } },       // >30 días -> podar
      'startTime_2026-09-17': '2026-09-17T10:00:00Z',              // >30 días -> podar
      'week_1': { d1: {} }                                         // sin fecha -> conservar
    };

    const history = [{ id: 'ses_2026-12-10_d1', date: '2026-12-10' }];

    const { prunedSessions, removedKeys } = pruneOldActiveWorkoutDrafts(sessions, history, {
      todayKey: '2026-12-31',
      maxAgeDays: 14,
      forcePruneAfterDays: 30
    });

    expect(removedKeys).toEqual(['draft_2026-12-10', 'draft_2026-09-17', 'startTime_2026-09-17']);
    expect(prunedSessions['draft_2026-12-31']).toBeDefined();
    expect(prunedSessions['draft_2026-12-25']).toBeDefined();
    expect(prunedSessions['draft_2026-12-11']).toBeDefined();
    expect(prunedSessions['week_1']).toBeDefined();
    expect(prunedSessions.__approvedDrop).toBe(true);

    // Compatible con DataGuardian incluso si se redujera >50%
    const guardian = validateDatasetChange('coachv2_history', sessions, prunedSessions);
    expect(guardian.allowed).toBe(true);
  });
});
