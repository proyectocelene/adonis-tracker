import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  MAX_DIAGNOSTIC_LOGS,
  MAX_CLOUD_DIAGNOSTIC_ENTRIES,
  MAX_REMOTE_SESSIONS,
  recordFieldTransition,
  recordDiagnosticLog,
  getDiagnosticLogs,
  clearDiagnosticLogs,
  getDiagnosticSyncStatus,
  setDiagnosticUser,
  syncDiagnosticSessionToCloud,
  pruneRemoteDiagnosticSessions,
  __setFirestoreAdapterForTest,
  __resetDiagnosticHandlersForTest
} from '../src/services/diagnosticLogService.js';
import {
  mergeRemoteWithLocalDirty,
  buildSafeCloudPayloadValue
} from '../src/hooks/useSyncedStore.js';
import { pruneOldActiveWorkoutDrafts } from '../src/utils/sessionDataHelper.js';
import { validateDatasetChange } from '../src/services/dataGuardian.js';

describe('Flight Recorder & Concurrency Suite', () => {
  beforeEach(async () => {
    __resetDiagnosticHandlersForTest();
    await clearDiagnosticLogs();
  });

  it('recordFieldTransition: user_input queda solo en buffer local (sin disparar subida), remote_snapshot sí encola subida', async () => {
    setDiagnosticUser({ uid: 'u_test_forensic' });

    await recordFieldTransition({
      exerciseId: 'd1_e1',
      setNumber: 2,
      field: 'weight',
      prevValue: '135',
      nextValue: '',
      cause: 'user_input'
    });

    // user_input debe guardarse localmente, pero NO incrementar pendingCount para Firestore
    let logs = await getDiagnosticLogs();
    expect(logs.length).toBe(1);
    expect(logs[0].category).toBe('field');
    expect(logs[0].message).toContain('cause: user_input');
    expect(getDiagnosticSyncStatus().pendingCount).toBe(0);

    // Anomalía no iniciada por usuario sí incrementa pendingCount y dispara flush rápido
    await recordFieldTransition({
      exerciseId: 'd1_e1',
      setNumber: 2,
      field: 'weight',
      prevValue: '135',
      nextValue: '',
      cause: 'remote_snapshot'
    });

    logs = await getDiagnosticLogs();
    expect(logs.length).toBe(2);
    expect(logs[0].level).toBe('warn');
    expect(logs[0].message).toContain('cause: remote_snapshot');
    expect(getDiagnosticSyncStatus().pendingCount).toBe(1);
  });

  it('syncDiagnosticSessionToCloud recorta a MAX_CLOUD_DIAGNOSTIC_ENTRIES (<=200 firestore.rules) e incluye category', async () => {
    const written = [];
    __setFirestoreAdapterForTest({
      db: { name: 'mock' },
      doc: vi.fn((_db, ...p) => ({ path: p.join('/') })),
      setDoc: vi.fn(async (ref, payload) => { written.push({ ref, payload }); }),
      deleteDoc: vi.fn(async () => {}),
      collection: vi.fn((_db, ...p) => ({ path: p.join('/') })),
      query: vi.fn((c) => c),
      orderBy: vi.fn(),
      limit: vi.fn(),
      getDocs: vi.fn(async () => ({ forEach: () => {} }))
    });
    setDiagnosticUser({ uid: 'u_cap' });

    for (let i = 0; i < MAX_CLOUD_DIAGNOSTIC_ENTRIES + 25; i++) {
      await recordDiagnosticLog({ level: 'info', category: 'sync', source: `evt_${i}`, message: `msg_${i}` });
    }

    const res = await syncDiagnosticSessionToCloud({ force: true });
    expect(res.synced).toBe(true);
    expect(written.length).toBe(1);
    expect(written[0].payload.entries.length).toBe(MAX_CLOUD_DIAGNOSTIC_ENTRIES);
    expect(written[0].payload.entries.length).toBeLessThanOrEqual(200);
    expect(written[0].payload.entries[0].category).toBe('sync');
    expect(MAX_DIAGNOSTIC_LOGS).toBe(600);
  });

  it('pruneRemoteDiagnosticSessions conserva solo las últimas MAX_REMOTE_SESSIONS sesiones y borra el excedente', async () => {
    const deletedPaths = [];
    const fakeIds = Array.from({ length: MAX_REMOTE_SESSIONS + 4 }, (_, i) => `sess_${i}`);

    __setFirestoreAdapterForTest({
      db: { name: 'mock' },
      doc: vi.fn((_db, ...p) => ({ path: p.join('/') })),
      deleteDoc: vi.fn(async (ref) => { deletedPaths.push(ref.path); }),
      collection: vi.fn((_db, ...p) => ({ path: p.join('/') })),
      query: vi.fn((c) => c),
      orderBy: vi.fn(),
      limit: vi.fn(),
      getDocs: vi.fn(async () => ({
        forEach: (cb) => fakeIds.forEach((id) => cb({ id }))
      }))
    });

    const res = await pruneRemoteDiagnosticSessions('u_prune', MAX_REMOTE_SESSIONS);
    expect(res.deleted).toBe(4);
    expect(deletedPaths.length).toBe(4);
    expect(deletedPaths[0]).toBe(`users/u_prune/diagnostics/sess_${MAX_REMOTE_SESSIONS}`);
  });

  it('concurrencia: edición local durante snapshot remoto conserva ambos cambios sin emitir deleteField falso', () => {
    const DELETE_SENTINEL = { __del: true };
    const remote = {
      draft_2026_12_31: { d1_e1: { 1: { weight: 100 } } },
      draft_from_pc_mcp: { d2_e1: { 1: { weight: 200 } } }
    };
    const local = {
      draft_2026_12_31: { d1_e1: { 1: { weight: 105 } } }
    };

    const merged = mergeRemoteWithLocalDirty(
      remote,
      local,
      new Set(['draft_2026_12_31']),
      new Set()
    );
    expect(merged.draft_2026_12_31.d1_e1[1].weight).toBe(105);
    expect(merged.draft_from_pc_mcp.d2_e1[1].weight).toBe(200);

    const payload = buildSafeCloudPayloadValue(
      remote,
      merged,
      new Set(['draft_2026_12_31']),
      new Set(),
      () => DELETE_SENTINEL
    );
    expect(payload.draft_from_pc_mcp).not.toEqual(DELETE_SENTINEL);
  });

  it('poda masiva de 87 borradores viejos pasa DataGuardian gracias a __approvedDrop', () => {
    const sessions = { 'draft_2026-12-31': { active: true } };
    for (let i = 1; i <= 40; i++) {
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = i <= 28 ? '09' : '10';
      sessions[`draft_2026-${month}-${day}`] = { old: true };
    }
    const { prunedSessions, removedKeys } = pruneOldActiveWorkoutDrafts(sessions, [], {
      todayKey: '2026-12-31',
      maxAgeDays: 14,
      forcePruneAfterDays: 30
    });
    expect(removedKeys.length).toBeGreaterThan(20);
    expect(validateDatasetChange('coachv2_history', sessions, prunedSessions).allowed).toBe(true);
  });
});
