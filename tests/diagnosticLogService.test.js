import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DIAGNOSTIC_LOG_KEY,
  MAX_DIAGNOSTIC_LOGS,
  sanitizeDiagnosticText,
  recordDiagnosticLog,
  getDiagnosticLogs,
  clearDiagnosticLogs,
  buildDiagnosticReport,
  forceClearAppCacheAndReload,
  setDiagnosticUser,
  syncDiagnosticSessionToCloud,
  fetchRemoteDiagnosticSessions,
  __setFirestoreAdapterForTest,
  __resetDiagnosticHandlersForTest
} from '../src/services/diagnosticLogService.js';

describe('diagnosticLogService', () => {
  beforeEach(async () => {
    __resetDiagnosticHandlersForTest();
    await clearDiagnosticLogs();
  });

  it('sanitiza API keys y tokens antes de persistir logs', async () => {
    const clean = sanitizeDiagnosticText('Error con sk-secret123456789 y AIzaSyCnnVOMmrh2caF0OiMk');
    expect(clean).not.toContain('sk-secret123456789');
    expect(clean).not.toContain('AIzaSyCnnVOMmrh2caF0OiMk');
    expect(clean).toContain('[REDACTED_KEY]');
    expect(clean).toContain('[REDACTED_FIREBASE_KEY]');

    const entry = await recordDiagnosticLog({
      level: 'error',
      source: 'test',
      message: 'Fallo deepseek_api_key=sk-abcdef123456'
    });
    expect(entry.message).not.toContain('sk-abcdef123456');
  });

  it('mantiene un ring buffer acotado de máximo MAX_DIAGNOSTIC_LOGS entradas', async () => {
    for (let i = 0; i < MAX_DIAGNOSTIC_LOGS + 15; i++) {
      await recordDiagnosticLog({ level: 'warn', source: 'ring', message: `evt_${i}` });
    }
    const logs = await getDiagnosticLogs();
    expect(logs.length).toBe(MAX_DIAGNOSTIC_LOGS);
    expect(logs[0].message).toBe(`evt_${MAX_DIAGNOSTIC_LOGS + 14}`);

    const report = buildDiagnosticReport(logs, { userEmail: 'test@example.com' });
    expect(report.totalLogs).toBe(MAX_DIAGNOSTIC_LOGS);
    expect(report.userEmail).toBe('test@example.com');
    expect(DIAGNOSTIC_LOG_KEY).toBe('adonis_diagnostic_logs');
  });

  it('detecta y frena tormentas de eventos repetidos (loop_detector)', async () => {
    for (let i = 0; i < 30; i++) {
      await recordDiagnosticLog({ level: 'warn', source: 'render', message: 'Same repeated warning' });
    }
    const logs = await getDiagnosticLogs();
    const loopAlert = logs.find(l => l.source === 'loop_detector');
    expect(loopAlert).toBeDefined();
    expect(loopAlert.level).toBe('error');
    // No deben almacenarse los 30 duplicados; debe cortarse al alcanzar el umbral
    expect(logs.length).toBeLessThanOrEqual(21);
  });

  it('sincroniza sesiones de diagnóstico hacia Firestore y permite consultarlas remotamente', async () => {
    const writtenDocs = [];
    const mockAdapter = {
      db: { name: 'mock-db' },
      doc: vi.fn((_db, ...path) => ({ path: path.join('/') })),
      setDoc: vi.fn(async (ref, payload) => {
        writtenDocs.push({ ref, payload });
      }),
      collection: vi.fn((_db, ...path) => ({ path: path.join('/') })),
      query: vi.fn((colRef) => colRef),
      orderBy: vi.fn(),
      limit: vi.fn(),
      getDocs: vi.fn(async () => ({
        forEach: (cb) => {
          writtenDocs.forEach((d, idx) => cb({ id: `sess_${idx}`, data: () => d.payload }));
        }
      }))
    };

    __setFirestoreAdapterForTest(mockAdapter);
    setDiagnosticUser({ uid: 'user_test_123' });

    await recordDiagnosticLog({ level: 'info', source: 'ui.click', message: '[button] Guardar Serie' });
    await recordDiagnosticLog({ level: 'error', source: 'sync', message: 'Timeout escribiendo serie' });

    const res = await syncDiagnosticSessionToCloud({ force: true });
    expect(res.synced).toBe(true);
    expect(writtenDocs.length).toBe(1);
    expect(writtenDocs[0].ref.path).toMatch(/^users\/user_test_123\/diagnostics\//);
    expect(writtenDocs[0].payload.errorCount).toBe(1);
    expect(writtenDocs[0].payload.entries.length).toBe(2);

    const remoteSessions = await fetchRemoteDiagnosticSessions('user_test_123', 5);
    expect(remoteSessions.length).toBe(1);
    expect(remoteSessions[0].entries[0].source).toBe('sync');
  });

  it('forceClearAppCacheAndReload borra caches, SW y localStorage preservando coachv2_theme', async () => {
    const deletedCaches = [];
    const unregisterMock = vi.fn().mockResolvedValue(true);

    const storageMap = new Map([
      ['coachv2_theme', 'dark'],
      ['coachv2_chart_timeframe', '10ses'],
      ['adonis_sw_build_ver', '4.5.1']
    ]);
    vi.stubGlobal('localStorage', {
      get length() { return storageMap.size; },
      key: (idx) => Array.from(storageMap.keys())[idx] ?? null,
      getItem: (k) => storageMap.get(k) ?? null,
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    });
    vi.stubGlobal('caches', {
      keys: vi.fn().mockResolvedValue(['workbox-precache-v2', 'runtime-cache']),
      delete: vi.fn(async (name) => { deletedCaches.push(name); return true; })
    });
    vi.stubGlobal('navigator', {
      onLine: true,
      userAgent: 'vitest',
      serviceWorker: {
        getRegistrations: vi.fn().mockResolvedValue([{ unregister: unregisterMock }])
      }
    });

    const res = await forceClearAppCacheAndReload({ skipReload: true });

    expect(deletedCaches).toEqual(['workbox-precache-v2', 'runtime-cache']);
    expect(unregisterMock).toHaveBeenCalledTimes(1);
    expect(res.removedLocalKeys).toContain('coachv2_chart_timeframe');
    expect(res.removedLocalKeys).toContain('adonis_sw_build_ver');
    expect(storageMap.get('coachv2_theme')).toBe('dark');

    vi.unstubAllGlobals();
  });
});
