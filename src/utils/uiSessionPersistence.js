const UI_SESSION_STORAGE_KEY = 'adonis_ui_session_state_v1';
const MAX_SESSION_AGE_MS = 6 * 60 * 60 * 1000; // 6 horas

export function getLocalTodayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Carga el último estado de navegación/ejercicio guardado en localStorage.
 * Expira automáticamente si el día guardado ya no es hoy o si pasaron más de 6 horas.
 */
export function loadPersistedUiSession(todayStr = getLocalTodayKey(), nowMs = Date.now()) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(UI_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : 0;
    const isExpiredByAge = !savedAt || (nowMs - savedAt) > MAX_SESSION_AGE_MS;
    const isDifferentDay = Boolean(parsed.selectedDateKey && parsed.selectedDateKey !== todayStr);

    if (isExpiredByAge || isDifferentDay) {
      localStorage.removeItem(UI_SESSION_STORAGE_KEY);
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

/**
 * Persiste parcialmente el estado UI activo con marca de tiempo para sobrevivir
 * recargas o descartes del WebView en segundo plano.
 */
export function savePersistedUiSession(patch = {}, nowMs = Date.now()) {
  try {
    if (typeof localStorage === 'undefined') return;
    let current = {};
    try {
      const raw = localStorage.getItem(UI_SESSION_STORAGE_KEY);
      if (raw) current = JSON.parse(raw) || {};
    } catch {
      current = {};
    }

    const next = {
      ...current,
      ...patch,
      route: typeof window !== 'undefined' && window.location ? (window.location.hash || '#/') : (patch.route || '#/'),
      savedAt: nowMs
    };
    localStorage.setItem(UI_SESSION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

export function clearPersistedUiSession() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(UI_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignorar
  }
}
