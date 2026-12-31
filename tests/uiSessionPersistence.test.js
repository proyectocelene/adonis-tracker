import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  loadPersistedUiSession,
  savePersistedUiSession,
  clearPersistedUiSession
} from '../src/utils/uiSessionPersistence.js';

describe('uiSessionPersistence', () => {
  const storageMap = new Map();

  beforeEach(() => {
    storageMap.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k) => storageMap.get(k) ?? null,
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    });
  });

  it('restaura estado UI dentro del mismo día y ventana de 6 horas', () => {
    const t0 = Date.now();
    savePersistedUiSession({
      selectedDateKey: '2026-12-31',
      showMonthlyCalendar: false,
      expandedExerciseId: 'd1_e2',
      activeSubTab: 'logger'
    }, t0);

    const restored = loadPersistedUiSession('2026-12-31', t0 + 30 * 60 * 1000);
    expect(restored).not.toBeNull();
    expect(restored.showMonthlyCalendar).toBe(false);
    expect(restored.expandedExerciseId).toBe('d1_e2');
  });

  it('expira si el día guardado ya no es hoy o si pasaron más de 6 horas', () => {
    const t0 = Date.now();
    savePersistedUiSession({
      selectedDateKey: '2026-12-30',
      showMonthlyCalendar: false,
      expandedExerciseId: 'd1_e1'
    }, t0);

    // Día distinto
    expect(loadPersistedUiSession('2026-12-31', t0 + 1000)).toBeNull();

    // Mismo día pero > 6 horas
    savePersistedUiSession({
      selectedDateKey: '2026-12-31',
      showMonthlyCalendar: false,
      expandedExerciseId: 'd1_e1'
    }, t0);
    expect(loadPersistedUiSession('2026-12-31', t0 + 7 * 60 * 60 * 1000)).toBeNull();

    clearPersistedUiSession();
  });
});
