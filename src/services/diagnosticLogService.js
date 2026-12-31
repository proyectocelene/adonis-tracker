import { get, set, del } from 'idb-keyval';
import { PROTOCOL_VERSION } from '@adonis/engine/data/scientificProtocol.js';

export const DIAGNOSTIC_LOG_KEY = 'adonis_diagnostic_logs';
export const MAX_DIAGNOSTIC_LOGS = 600;
export const MAX_CLOUD_DIAGNOSTIC_ENTRIES = 180;
export const MAX_REMOTE_SESSIONS = 10;

const LOOP_WINDOW_MS = 3000;
const LOOP_THRESHOLD = 20;
const CLOUD_FLUSH_DEBOUNCE_MS = 10000;
const CLOUD_ERROR_FLUSH_MS = 600;

export const NON_USER_FIELD_CAUSES = new Set([
  'remote_snapshot',
  'local_prune',
  'data_guardian_block',
  'state_reset',
  'component_remount'
]);

let memoryLogs = [];
let handlersInstalled = false;
let isInterceptingConsole = false;
let originalConsoleError = null;
let originalConsoleWarn = null;

// Estado de sesión y sincronización remota a Firestore
let currentSessionId = createSessionId();
let sessionStartedAt = new Date().toISOString();
let activeUserUid = null;
let lastCloudSyncedAt = null;
let pendingCloudSyncCount = 0;
let cloudFlushTimer = null;
let hasPrunedRemoteSessions = false;
let firestoreAdapterOverride = null;

// Detector de bucles / tormentas de eventos
const recentEventHits = new Map();

function createSessionId() {
  const datePart = new Date().toISOString().slice(0, 10);
  const randPart = Math.random().toString(36).slice(2, 8);
  return `${datePart}_${randPart}`;
}

export function detectRuntimePlatform() {
  if (typeof window === 'undefined') return 'node';
  try {
    const cap = window.Capacitor;
    if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
      const plat = typeof cap.getPlatform === 'function' ? cap.getPlatform() : 'native';
      return `capacitor-${plat}`;
    }
    const isStandalone = Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone
    );
    return isStandalone ? 'pwa-standalone' : 'web-browser';
  } catch {
    return 'web-unknown';
  }
}

/**
 * Elimina credenciales o tokens accidentales de cualquier mensaje de diagnóstico.
 */
export function sanitizeDiagnosticText(input) {
  if (input === null || input === undefined) return '';
  let text = '';
  try {
    text = typeof input === 'string' ? input : JSON.stringify(input);
  } catch {
    text = String(input);
  }
  text = text
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_KEY]')
    .replace(/\bAIza[0-9A-Za-z_-]{12,}\b/g, '[REDACTED_FIREBASE_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{12,}\b/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/(deepseek_api_key|apiKey|apikey|token|password|secret)\s*[:=]\s*["']?[^\s"',}]+["']?/gi, '$1=[REDACTED]');
  return text.length > 600 ? `${text.slice(0, 600)}…` : text;
}

function inferCategory(source, level) {
  const s = String(source || '').toLowerCase();
  if (s.includes('field')) return 'field';
  if (s.includes('sync') || s.includes('guardian') || s.includes('store') || s.includes('history')) return 'sync';
  if (s.includes('timer') || s.includes('notif')) return 'timer';
  if (s.includes('ota') || s.includes('sw.') || s.includes('preload')) return 'ota';
  if (s.includes('lifecycle') || s.includes('nav') || s.includes('network')) return 'lifecycle';
  if (s.includes('ui.')) return 'ui';
  if (level === 'error') return 'error';
  return 'app';
}

function checkLoopGuard(source, message) {
  if (source === 'loop_detector') return 'ok';
  const now = Date.now();
  const signature = `${source}::${String(message || '').slice(0, 120)}`;
  const record = recentEventHits.get(signature);

  if (!record || now - record.windowStart > LOOP_WINDOW_MS) {
    recentEventHits.set(signature, { count: 1, windowStart: now, alerted: false });
    if (recentEventHits.size > 120) {
      for (const [k, v] of recentEventHits.entries()) {
        if (now - v.windowStart > LOOP_WINDOW_MS) recentEventHits.delete(k);
      }
    }
    return 'ok';
  }

  record.count += 1;
  if (record.count >= LOOP_THRESHOLD) {
    if (!record.alerted) {
      record.alerted = true;
      return 'loop_triggered';
    }
    return 'suppressed';
  }
  return 'ok';
}

function getCurrentRoute() {
  if (typeof window === 'undefined' || !window.location) return '/';
  return window.location.hash || window.location.pathname || '/';
}

async function getFirestoreAdapter() {
  if (firestoreAdapterOverride) return firestoreAdapterOverride;
  const [firestoreMod, firebaseMod] = await Promise.all([
    import('firebase/firestore'),
    import('./firebase.js')
  ]);
  return {
    db: firebaseMod.db,
    doc: firestoreMod.doc,
    setDoc: firestoreMod.setDoc,
    deleteDoc: firestoreMod.deleteDoc,
    collection: firestoreMod.collection,
    query: firestoreMod.query,
    orderBy: firestoreMod.orderBy,
    limit: firestoreMod.limit,
    getDocs: firestoreMod.getDocs
  };
}

function scheduleCloudFlush(immediate = false) {
  if (!activeUserUid) return;
  if (cloudFlushTimer) {
    clearTimeout(cloudFlushTimer);
    cloudFlushTimer = null;
  }
  const delay = immediate ? CLOUD_ERROR_FLUSH_MS : CLOUD_FLUSH_DEBOUNCE_MS;
  cloudFlushTimer = setTimeout(() => {
    cloudFlushTimer = null;
    syncDiagnosticSessionToCloud().catch(() => {});
  }, delay);
}

/**
 * Vincula el usuario autenticado de Firebase para habilitar la sincronización automática
 * de logs de diagnóstico hacia `users/{uid}/diagnostics/{sessionId}`.
 */
export function setDiagnosticUser(user) {
  const nextUid = user?.uid || null;
  if (nextUid === activeUserUid) return;

  if (activeUserUid && pendingCloudSyncCount > 0) {
    syncDiagnosticSessionToCloud({ force: true }).catch(() => {});
  }

  activeUserUid = nextUid;
  hasPrunedRemoteSessions = false;
  if (activeUserUid) {
    scheduleCloudFlush(false);
  }
}

export function getDiagnosticSyncStatus() {
  return {
    sessionId: currentSessionId,
    uid: activeUserUid,
    lastSyncedAt: lastCloudSyncedAt,
    pendingCount: pendingCloudSyncCount,
    platform: detectRuntimePlatform()
  };
}

/**
 * Poda sesiones antiguas en `users/{uid}/diagnostics` conservando únicamente las últimas `maxSessions`.
 */
export async function pruneRemoteDiagnosticSessions(uid = activeUserUid, maxSessions = MAX_REMOTE_SESSIONS) {
  if (!uid) return { deleted: 0 };
  try {
    const adapter = await getFirestoreAdapter();
    if (!adapter?.db || !adapter.deleteDoc) return { deleted: 0 };

    const colRef = adapter.collection(adapter.db, 'users', uid, 'diagnostics');
    const q = adapter.query(colRef, adapter.orderBy('updatedAt', 'desc'), adapter.limit(maxSessions + 20));
    const snap = await adapter.getDocs(q);

    const ids = [];
    snap.forEach((docSnap) => {
      if (docSnap?.id) ids.push(docSnap.id);
    });

    if (ids.length <= maxSessions) return { deleted: 0 };

    const toDelete = ids.slice(maxSessions);
    await Promise.all(
      toDelete.map((id) =>
        adapter.deleteDoc(adapter.doc(adapter.db, 'users', uid, 'diagnostics', id)).catch(() => {})
      )
    );
    return { deleted: toDelete.length };
  } catch {
    return { deleted: 0 };
  }
}

/**
 * Sincroniza los últimos `MAX_CLOUD_DIAGNOSTIC_ENTRIES` (180) eventos a Firestore
 * (`users/{uid}/diagnostics/{sessionId}`), respetando el límite <= 200 de firestore.rules.
 */
export async function syncDiagnosticSessionToCloud({ force = false } = {}) {
  if (!activeUserUid) return { synced: false, reason: 'no_user' };
  if (!force && pendingCloudSyncCount === 0) return { synced: false, reason: 'no_changes' };

  try {
    const adapter = await getFirestoreAdapter();
    if (!adapter?.db) return { synced: false, reason: 'no_db' };

    const logs = await getDiagnosticLogs();
    const entries = logs.slice(0, MAX_CLOUD_DIAGNOSTIC_ENTRIES).map((item) => ({
      id: String(item.id || ''),
      timestamp: String(item.timestamp || ''),
      level: String(item.level || 'info'),
      category: String(item.category || inferCategory(item.source, item.level)),
      source: String(item.source || 'app'),
      route: String(item.route || '/'),
      message: sanitizeDiagnosticText(item.message || ''),
      details: item.details ? sanitizeDiagnosticText(item.details) : null
    }));

    const nowIso = new Date().toISOString();
    const errorCount = entries.filter((e) => e.level === 'error').length;
    const warnCount = entries.filter((e) => e.level === 'warn').length;

    const docRef = adapter.doc(adapter.db, 'users', activeUserUid, 'diagnostics', currentSessionId);
    const payload = {
      uid: activeUserUid,
      sessionId: currentSessionId,
      protocolVersion: PROTOCOL_VERSION,
      platform: detectRuntimePlatform(),
      userAgent: typeof navigator !== 'undefined' ? String(navigator.userAgent || '').slice(0, 300) : 'unknown',
      url: typeof window !== 'undefined' && window.location ? String(window.location.href || '').slice(0, 300) : 'unknown',
      online: typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : true,
      startedAt: sessionStartedAt,
      updatedAt: nowIso,
      totalEntries: entries.length,
      errorCount,
      warnCount,
      entries
    };

    await adapter.setDoc(docRef, payload, { merge: true });
    lastCloudSyncedAt = nowIso;
    pendingCloudSyncCount = 0;

    if (!hasPrunedRemoteSessions) {
      hasPrunedRemoteSessions = true;
      pruneRemoteDiagnosticSessions(activeUserUid, MAX_REMOTE_SESSIONS).catch(() => {});
    }

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('adonis_diagnostic_synced', { detail: getDiagnosticSyncStatus() }));
    }

    return { synced: true, sessionId: currentSessionId, count: entries.length, updatedAt: nowIso };
  } catch (err) {
    return { synced: false, reason: err?.message || 'sync_error' };
  }
}

/**
 * Consulta las sesiones de diagnóstico guardadas en Firestore para el usuario.
 */
export async function fetchRemoteDiagnosticSessions(uid = activeUserUid, maxSessions = MAX_REMOTE_SESSIONS) {
  if (!uid) return [];
  try {
    const adapter = await getFirestoreAdapter();
    if (!adapter?.db) return [];

    const colRef = adapter.collection(adapter.db, 'users', uid, 'diagnostics');
    const q = adapter.query(colRef, adapter.orderBy('updatedAt', 'desc'), adapter.limit(maxSessions));
    const snap = await adapter.getDocs(q);

    const sessions = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (data) {
        sessions.push({
          id: docSnap.id,
          ...data,
          entries: Array.isArray(data.entries) ? data.entries : []
        });
      }
    });
    return sessions;
  } catch {
    return [];
  }
}

/**
 * Registra un evento forense de transición de casilla (`weight`, `reps`, `rpe`, `completed`).
 * - `cause === 'user_input'`: se guarda SOLO en el buffer circular local (600 eventos) sin disparar flush rápido a Firestore.
 * - Causas no iniciadas por el usuario (`remote_snapshot`, `local_prune`, `data_guardian_block`, `state_reset`, `component_remount`):
 *   disparan flush rápido (600ms) a Firestore para auditoría remota inmediata.
 */
export async function recordFieldTransition({
  exerciseId = 'unknown',
  setNumber = '?',
  field = 'value',
  prevValue = null,
  nextValue = null,
  cause = 'user_input'
} = {}) {
  const isNonUserAnomaly = NON_USER_FIELD_CAUSES.has(cause);
  return recordDiagnosticLog({
    level: isNonUserAnomaly ? 'warn' : 'info',
    category: 'field',
    source: 'field.tracker',
    message: `set.${exerciseId}.${setNumber}.${field}: ${JSON.stringify(prevValue)} -> ${JSON.stringify(nextValue)} (cause: ${cause})`,
    localOnly: !isNonUserAnomaly,
    urgentCloudFlush: isNonUserAnomaly
  });
}

/**
 * Registra un evento o error de diagnóstico en el ring buffer circular local (`idb-keyval`, máx. 600)
 * y programa sincronización a Firestore salvo cuando `localOnly: true`.
 */
export async function recordDiagnosticLog({
  level = 'error',
  category = null,
  source = 'app',
  message = '',
  details = null,
  localOnly = false,
  urgentCloudFlush = false
} = {}) {
  try {
    const cleanSource = String(source || 'app').slice(0, 60);
    const cleanMessage = sanitizeDiagnosticText(message || 'Evento sin mensaje');
    const loopState = checkLoopGuard(cleanSource, cleanMessage);

    if (loopState === 'suppressed') {
      return null;
    }

    const effectiveLevel = loopState === 'loop_triggered'
      ? 'error'
      : (['info', 'warn', 'error'].includes(level) ? level : 'error');

    const effectiveSource = loopState === 'loop_triggered' ? 'loop_detector' : cleanSource;
    const effectiveCategory = loopState === 'loop_triggered'
      ? 'error'
      : String(category || inferCategory(effectiveSource, effectiveLevel)).slice(0, 24);
    const effectiveMessage = loopState === 'loop_triggered'
      ? `Posible bucle detectado en ${cleanSource}: "${cleanMessage.slice(0, 120)}" (${LOOP_THRESHOLD}+ veces en ${LOOP_WINDOW_MS / 1000}s)`
      : cleanMessage;

    const entry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      protocolVersion: PROTOCOL_VERSION,
      level: effectiveLevel,
      category: effectiveCategory,
      source: effectiveSource,
      route: getCurrentRoute(),
      message: effectiveMessage,
      details: details ? sanitizeDiagnosticText(details) : null
    };

    let current = memoryLogs;
    try {
      const stored = await get(DIAGNOSTIC_LOG_KEY);
      if (Array.isArray(stored)) {
        current = stored;
      }
    } catch {
      // Usar buffer en memoria si IndexedDB no está disponible
    }

    const nextLogs = [entry, ...current].slice(0, MAX_DIAGNOSTIC_LOGS);
    memoryLogs = nextLogs;

    if (!localOnly) {
      pendingCloudSyncCount += 1;
    }

    try {
      await set(DIAGNOSTIC_LOG_KEY, nextLogs);
    } catch {
      // Ignorar fallo de escritura en IndexedDB
    }

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('adonis_diagnostic_logged', { detail: entry }));
    }

    if (activeUserUid && !localOnly) {
      const shouldFlushFast = urgentCloudFlush || effectiveLevel === 'error';
      scheduleCloudFlush(shouldFlushFast);
    }

    return entry;
  } catch {
    return null;
  }
}

export async function getDiagnosticLogs() {
  try {
    const stored = await get(DIAGNOSTIC_LOG_KEY);
    if (Array.isArray(stored)) {
      memoryLogs = stored;
      return stored;
    }
  } catch {
    // Fallback al buffer en memoria
  }
  return [...memoryLogs];
}

export async function clearDiagnosticLogs() {
  memoryLogs = [];
  pendingCloudSyncCount = 0;
  try {
    await del(DIAGNOSTIC_LOG_KEY);
  } catch {
    // Ignorar fallo en IndexedDB
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('adonis_diagnostic_logged'));
  }
}

export function buildDiagnosticReport(logs = [], extraContext = {}) {
  return {
    exportedAt: new Date().toISOString(),
    sessionId: currentSessionId,
    platform: detectRuntimePlatform(),
    protocolVersion: PROTOCOL_VERSION,
    online: typeof navigator !== 'undefined' ? navigator.onLine : null,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
    url: typeof window !== 'undefined' && window.location ? window.location.href : 'unknown',
    totalLogs: Array.isArray(logs) ? logs.length : 0,
    ...extraContext,
    logs: Array.isArray(logs) ? logs : []
  };
}

export function downloadDiagnosticLogsJson(logs = [], extraContext = {}) {
  if (typeof document === 'undefined') return;
  const payload = buildDiagnosticReport(logs, extraContext);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStr = new Date().toISOString().split('T')[0];
  link.href = url;
  link.download = `ADONIS_FlightRecorder_${dateStr}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exportación en 1 toque: intenta compartir nativo (`navigator.share`) en móvil,
 * con fallback a descarga JSON o portapapeles.
 */
export async function shareOrExportDiagnosticReport(logs = [], extraContext = {}) {
  const payload = buildDiagnosticReport(logs, extraContext);
  const jsonText = JSON.stringify(payload, null, 2);

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({
        title: `Adonis Flight Recorder (${payload.totalLogs} eventos)`,
        text: jsonText.slice(0, 60000)
      });
      return { method: 'share' };
    }
  } catch {
    // Usuario canceló share o no soportado -> caer a descarga/copiado
  }

  try {
    downloadDiagnosticLogsJson(logs, extraContext);
    return { method: 'download' };
  } catch {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(jsonText);
      return { method: 'clipboard' };
    }
    return { method: 'none' };
  }
}

export async function forceClearAppCacheAndReload({ skipReload = false } = {}) {
  const result = {
    deletedCaches: [],
    unregisteredWorkers: 0,
    removedLocalKeys: []
  };

  try {
    const cacheApi = typeof globalThis !== 'undefined' ? globalThis.caches : undefined;
    if (cacheApi && typeof cacheApi.keys === 'function') {
      const cacheNames = await cacheApi.keys();
      await Promise.all(cacheNames.map(async (name) => {
        await cacheApi.delete(name);
        result.deletedCaches.push(name);
      }));
    }
  } catch (err) {
    await recordDiagnosticLog({ level: 'warn', category: 'ota', source: 'cache_reset', message: 'Error limpiando Cache Storage', details: err?.message });
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker?.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(reg => reg.unregister()));
      result.unregisteredWorkers = regs.length;
    }
  } catch (err) {
    await recordDiagnosticLog({ level: 'warn', category: 'ota', source: 'cache_reset', message: 'Error desregistrando Service Worker', details: err?.message });
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.clear();
    }
  } catch {
    // Ignorar
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const preservedKeys = new Set(['coachv2_theme']);
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && !preservedKeys.has(key)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => {
        localStorage.removeItem(key);
        result.removedLocalKeys.push(key);
      });
    }
  } catch {
    // Ignorar
  }

  await recordDiagnosticLog({
    level: 'info',
    category: 'ota',
    source: 'cache_reset',
    message: `Limpieza de caché PWA ejecutada (${result.deletedCaches.length} caches, ${result.unregisteredWorkers} SW, ${result.removedLocalKeys.length} claves localStorage)`
  });

  if (activeUserUid) {
    await syncDiagnosticSessionToCloud({ force: true }).catch(() => {});
  }

  if (!skipReload && typeof window !== 'undefined' && window.location) {
    const hash = window.location.hash || '';
    const cleanUrl = `${window.location.origin}${window.location.pathname}?v=${Date.now()}${hash}`;
    window.location.href = cleanUrl;
  }

  return result;
}

function extractClickLabel(target) {
  if (!target || typeof target.closest !== 'function') return null;
  const interactive = target.closest('button, a, [role="button"], [data-telemetry], select, input[type="checkbox"], input[type="radio"]');
  if (!interactive) return null;

  const tag = String(interactive.tagName || '').toLowerCase();
  const telemetryAttr = interactive.getAttribute?.('data-telemetry');
  const aria = interactive.getAttribute?.('aria-label') || interactive.getAttribute?.('title');
  const idPart = interactive.id ? `#${interactive.id}` : '';
  const textPart = (interactive.innerText || interactive.textContent || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

  const label = telemetryAttr || aria || textPart || idPart || tag;
  return {
    tag,
    label: sanitizeDiagnosticText(label)
  };
}

function formatConsoleArgs(args) {
  return args
    .map((arg) => {
      if (arg instanceof Error) return `${arg.name}: ${arg.message}`;
      if (typeof arg === 'string') return arg;
      try {
        return JSON.stringify(arg);
      } catch {
        return String(arg);
      }
    })
    .join(' ')
    .slice(0, 600);
}

export function installGlobalDiagnosticHandlers() {
  if (handlersInstalled || typeof window === 'undefined') return;
  handlersInstalled = true;

  window.addEventListener('error', (event) => {
    const msg = event?.message || event?.error?.message || 'Error global no capturado';
    if (msg.includes('ResizeObserver loop')) return;
    recordDiagnosticLog({
      level: 'error',
      category: 'error',
      source: 'window.onerror',
      message: msg,
      details: event?.error?.stack || `${event?.filename || ''}:${event?.lineno || 0}:${event?.colno || 0}`
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg = reason?.message || String(reason || 'Promesa rechazada sin capturar');
    recordDiagnosticLog({
      level: 'error',
      category: 'error',
      source: 'unhandledrejection',
      message: msg,
      details: reason?.stack || null
    });
  });

  window.addEventListener('adonis_guardian_blocked', (event) => {
    const detail = event?.detail || {};
    recordDiagnosticLog({
      level: 'warn',
      category: 'sync',
      source: 'DataGuardian',
      message: `Bloqueo preventivo en ${detail.datasetKey || 'dataset'}: ${detail.reason || 'caída anómala'}`,
      details: `${detail.prevCount ?? '?'} -> ${detail.newCount ?? '?'}`,
      urgentCloudFlush: true
    });
  });

  window.addEventListener('vite:preloadError', (event) => {
    recordDiagnosticLog({
      level: 'warn',
      category: 'ota',
      source: 'vite:preloadError',
      message: 'Fallo cargando chunk tras despliegue; evaluando recarga',
      details: event?.payload?.message || null
    });
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('click', (event) => {
      const info = extractClickLabel(event?.target);
      if (!info) return;
      recordDiagnosticLog({
        level: 'info',
        category: 'ui',
        source: 'ui.click',
        message: `[${info.tag}] ${info.label}`,
        localOnly: true
      });
    }, true);

    document.addEventListener('visibilitychange', () => {
      const state = document.visibilityState;
      recordDiagnosticLog({
        level: 'info',
        category: 'lifecycle',
        source: 'lifecycle',
        message: `visibilitychange -> ${state}`
      });
      if (state === 'hidden') {
        syncDiagnosticSessionToCloud({ force: true }).catch(() => {});
      }
    });
  }

  window.addEventListener('hashchange', () => {
    recordDiagnosticLog({
      level: 'info',
      category: 'lifecycle',
      source: 'nav',
      message: `Ruta -> ${getCurrentRoute()}`,
      localOnly: true
    });
  });

  window.addEventListener('online', () => {
    recordDiagnosticLog({ level: 'info', category: 'sync', source: 'network', message: 'Conexión restaurada (online)' });
    syncDiagnosticSessionToCloud({ force: true }).catch(() => {});
  });
  window.addEventListener('offline', () => {
    recordDiagnosticLog({ level: 'warn', category: 'sync', source: 'network', message: 'Dispositivo sin conexión (offline)' });
  });

  window.addEventListener('pagehide', () => {
    syncDiagnosticSessionToCloud({ force: true }).catch(() => {});
  });

  if (typeof console !== 'undefined') {
    if (!originalConsoleError && typeof console.error === 'function') {
      originalConsoleError = console.error.bind(console);
      console.error = (...args) => {
        originalConsoleError(...args);
        if (isInterceptingConsole) return;
        isInterceptingConsole = true;
        try {
          recordDiagnosticLog({
            level: 'error',
            category: 'error',
            source: 'console.error',
            message: formatConsoleArgs(args)
          });
        } finally {
          isInterceptingConsole = false;
        }
      };
    }

    if (!originalConsoleWarn && typeof console.warn === 'function') {
      originalConsoleWarn = console.warn.bind(console);
      console.warn = (...args) => {
        originalConsoleWarn(...args);
        if (isInterceptingConsole) return;
        isInterceptingConsole = true;
        try {
          recordDiagnosticLog({
            level: 'warn',
            category: 'app',
            source: 'console.warn',
            message: formatConsoleArgs(args),
            localOnly: true
          });
        } finally {
          isInterceptingConsole = false;
        }
      };
    }
  }
}

export function __setFirestoreAdapterForTest(adapter) {
  firestoreAdapterOverride = adapter;
}

export function __resetDiagnosticHandlersForTest() {
  handlersInstalled = false;
  memoryLogs = [];
  recentEventHits.clear();
  activeUserUid = null;
  lastCloudSyncedAt = null;
  pendingCloudSyncCount = 0;
  hasPrunedRemoteSessions = false;
  firestoreAdapterOverride = null;
  currentSessionId = createSessionId();
  sessionStartedAt = new Date().toISOString();
  if (cloudFlushTimer) {
    clearTimeout(cloudFlushTimer);
    cloudFlushTimer = null;
  }
  if (originalConsoleError) {
    console.error = originalConsoleError;
    originalConsoleError = null;
  }
  if (originalConsoleWarn) {
    console.warn = originalConsoleWarn;
    originalConsoleWarn = null;
  }
}
