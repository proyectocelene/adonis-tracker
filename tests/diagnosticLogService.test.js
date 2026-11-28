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
