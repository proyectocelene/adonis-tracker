import { get, set, del } from 'idb-keyval';
import { PROTOCOL_VERSION } from '../data/scientificProtocol.js';

export const DIAGNOSTIC_LOG_KEY = 'adonis_diagnostic_logs';
export const MAX_DIAGNOSTIC_LOGS = 150;

let memoryLogs = [];
let handlersInstalled = false;

/**
 * Elimina credenciales o tokens accidentales de cualquier mensaje de diagnóstico.
 */
export function sanitizeDiagnosticText(input) {
  if (input === null || input === undefined) return '';
  let text = typeof input === 'string' ? input : JSON.stringify(input);
  text = text
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_KEY]')
    .replace(/\bAIza[0-9A-Za-z_-]{12,}\b/g, '[REDACTED_FIREBASE_KEY]')
    .replace(/(deepseek_api_key|apiKey|apikey|token|password|secret)\s*[:=]\s*["']?[^\s"',}]+["']?/gi, '$1=[REDACTED]');
  return text.length > 800 ? `${text.slice(0, 800)}…` : text;
}

/**
 * Registra un evento o error de diagnóstico en el ring buffer local (`idb-keyval`).
 * Nunca lanza excepciones para no interferir con el flujo de la UI.
 */
export async function recordDiagnosticLog({
  level = 'error',
  source = 'app',
  message = '',
  details = null
} = {}) {
  try {
    const entry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      protocolVersion: PROTOCOL_VERSION,
      level: ['info', 'warn', 'error'].includes(level) ? level : 'error',
      source: String(source || 'app').slice(0, 60),
      message: sanitizeDiagnosticText(message || 'Evento sin mensaje'),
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

    try {
      await set(DIAGNOSTIC_LOG_KEY, nextLogs);
    } catch {
      // Ignorar fallo de escritura en IndexedDB
    }

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('adonis_diagnostic_logged', { detail: entry }));
    }

    return entry;
  } catch {
    return null;
  }
}

/**
 * Obtiene los registros de diagnóstico almacenados localmente (más recientes primero).
 */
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

/**
 * Limpia únicamente los logs de diagnóstico locales (no toca historial ni nube).
 */
export async function clearDiagnosticLogs() {
  memoryLogs = [];
  try {
    await del(DIAGNOSTIC_LOG_KEY);
  } catch {
    // Ignorar fallo en IndexedDB
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('adonis_diagnostic_logged'));
  }
}

/**
 * Construye el reporte completo de diagnóstico listo para copiar o descargar en JSON.
 */
export function buildDiagnosticReport(logs = [], extraContext = {}) {
  return {
    exportedAt: new Date().toISOString(),
    protocolVersion: PROTOCOL_VERSION,
    online: typeof navigator !== 'undefined' ? navigator.onLine : null,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
    url: typeof window !== 'undefined' && window.location ? window.location.href : 'unknown',
    totalLogs: Array.isArray(logs) ? logs.length : 0,
    ...extraContext,
    logs: Array.isArray(logs) ? logs : []
  };
}

/**
 * Descarga los logs de diagnóstico como archivo JSON sin datos sensibles.
 */
export function downloadDiagnosticLogsJson(logs = [], extraContext = {}) {
  if (typeof document === 'undefined') return;
  const payload = buildDiagnosticReport(logs, extraContext);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStr = new Date().toISOString().split('T')[0];
  link.href = url;
  link.download = `ADONIS_Diagnostic_Logs_${dateStr}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Borra exclusivamente cachés de PWA (Cache Storage, Service Workers y claves UI de localStorage),
 * preservando `coachv2_theme`, IndexedDB de Firestore (`persistentLocalCache`), API key local y la nube.
 */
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
    await recordDiagnosticLog({ level: 'warn', source: 'cache_reset', message: 'Error limpiando Cache Storage', details: err?.message });
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker?.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(reg => reg.unregister()));
      result.unregisteredWorkers = regs.length;
    }
  } catch (err) {
    await recordDiagnosticLog({ level: 'warn', source: 'cache_reset', message: 'Error desregistrando Service Worker', details: err?.message });
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.clear();
    }
  } catch {
    // Ignorar si sessionStorage no está disponible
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
    // Ignorar si localStorage está restringido
  }

  await recordDiagnosticLog({
    level: 'info',
    source: 'cache_reset',
    message: `Limpieza de caché PWA ejecutada (${result.deletedCaches.length} caches, ${result.unregisteredWorkers} SW, ${result.removedLocalKeys.length} claves localStorage)`
  });

  if (!skipReload && typeof window !== 'undefined' && window.location) {
    const hash = window.location.hash || '';
    const cleanUrl = `${window.location.origin}${window.location.pathname}?v=${Date.now()}${hash}`;
    window.location.href = cleanUrl;
  }

  return result;
}

/**
 * Instala capturadores globales de errores, promesas no manejadas, fallos de carga de chunks
 * y bloqueos de DataGuardian para auditoría posterior.
 */
export function installGlobalDiagnosticHandlers() {
  if (handlersInstalled || typeof window === 'undefined') return;
  handlersInstalled = true;

  window.addEventListener('error', (event) => {
    const msg = event?.message || event?.error?.message || 'Error global no capturado';
    if (msg.includes('ResizeObserver loop')) return;
    recordDiagnosticLog({
      level: 'error',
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
      source: 'unhandledrejection',
      message: msg,
      details: reason?.stack || null
    });
  });

  window.addEventListener('adonis_guardian_blocked', (event) => {
    const detail = event?.detail || {};
    recordDiagnosticLog({
      level: 'warn',
      source: 'DataGuardian',
      message: `Bloqueo preventivo en ${detail.datasetKey || 'dataset'}: ${detail.reason || 'caída anómala'}`,
      details: `${detail.prevCount ?? '?'} -> ${detail.newCount ?? '?'}`
    });
  });

  window.addEventListener('vite:preloadError', (event) => {
    recordDiagnosticLog({
      level: 'warn',
      source: 'vite:preloadError',
      message: 'Fallo cargando chunk tras despliegue; recargando versión nueva',
      details: event?.payload?.message || null
    });
  });
}

export function __resetDiagnosticHandlersForTest() {
  handlersInstalled = false;
  memoryLogs = [];
}
