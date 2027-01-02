import { Capacitor } from '@capacitor/core';
import { recordDiagnosticLog } from './diagnosticLogService.js';

export const OTA_MANIFEST_URL = 'https://coachv2-app.web.app/ota/ota-manifest.json';
export const DEFAULT_APK_URL = 'https://github.com/proyectocelene/adonis-tracker/releases/latest/download/adonis-tracker.apk';
const RESUME_CHECK_COOLDOWN_MS = 2 * 60 * 1000;

function parseSemver(v) {
  const parts = String(v || '0.0.0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

/**
 * Compara dos versiones semánticas (ej. "1.2.3" vs "1.2.0").
 * Devuelve 1 si a > b, -1 si a < b, 0 si son iguales.
 */
export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

export function isValidSha256Hex(hash) {
  return typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash);
}

/**
 * Decide de forma segura si un manifiesto OTA debe descargarse y aplicarse.
 * - Nunca descarga si el SHA-256 no es hexadecimal minúsculo de 64 chars.
 * - Nunca aplica si el APK nativo actual es menor a `minNativeVersion`.
 * - Nunca sobrescribe si `manifest.version <= currentBundleVersion` ni si es <= `nativeAppVersion` cuando corre el bundle builtin.
 */
export function shouldApplyOtaManifest({
  manifest,
  currentBundleVersion = '0.0.0',
  nativeAppVersion = '1.0.0'
}) {
  if (!manifest || typeof manifest !== 'object') {
    return { shouldUpdate: false, reason: 'invalid_manifest' };
  }
  if (!manifest.version || !manifest.url) {
    return { shouldUpdate: false, reason: 'missing_fields' };
  }
  if (!isValidSha256Hex(manifest.sha256)) {
    return { shouldUpdate: false, reason: 'invalid_checksum' };
  }
  if (manifest.minNativeVersion && compareSemver(nativeAppVersion, manifest.minNativeVersion) < 0) {
    return { shouldUpdate: false, reason: 'native_version_too_old' };
  }
  const effectiveCurrent = currentBundleVersion && currentBundleVersion !== 'builtin'
    ? currentBundleVersion
    : nativeAppVersion;

  if (compareSemver(manifest.version, effectiveCurrent) <= 0) {
    return { shouldUpdate: false, reason: 'already_up_to_date' };
  }
  return { shouldUpdate: true, reason: 'update_available' };
}

/**
 * Evalúa qué tipo de aviso mostrar al usuario en el APK:
 * 1. Si hay un APK nativo más nuevo (`latestNativeVersion > nativeAppVersion`), prioriza avisar descarga de APK.
 * 2. Si no, evalúa si hay actualización web OTA descargable.
 */
export function evaluateUpdateManifest({
  manifest,
  currentBundleVersion = 'builtin',
  nativeAppVersion = '1.0.0'
}) {
  if (!manifest || typeof manifest !== 'object') {
    return { kind: 'none', reason: 'invalid_manifest' };
  }
  if (manifest.latestNativeVersion && compareSemver(manifest.latestNativeVersion, nativeAppVersion) > 0) {
    return {
      kind: 'native_apk',
      version: manifest.latestNativeVersion,
      currentNativeVersion: nativeAppVersion,
      apkUrl: manifest.apkUrl || DEFAULT_APK_URL,
      reason: 'native_apk_available'
    };
  }
  const otaDecision = shouldApplyOtaManifest({
    manifest,
    currentBundleVersion,
    nativeAppVersion
  });
  if (otaDecision.shouldUpdate) {
    return {
      kind: 'ota_bundle',
      version: manifest.version,
      currentBundleVersion,
      manifest,
      reason: 'ota_available'
    };
  }
  return { kind: 'none', reason: otaDecision.reason };
}

function isNativeApp() {
  try {
    return Boolean(Capacitor && typeof Capacitor.isNativePlatform === 'function' && Capacitor.isNativePlatform());
  } catch {
    return false;
  }
}

// Estado reactivo global del banner y centro de actualizaciones OTA/APK
let otaStatus = {
  kind: 'none', // 'none' | 'ota_bundle' | 'native_apk'
  version: null,
  apkUrl: DEFAULT_APK_URL,
  manifest: null,
  status: 'idle', // 'idle' | 'checking' | 'up_to_date' | 'available' | 'downloading' | 'error'
  errorMessage: null,
  dismissed: false,
  isNative: false,
  nativeAppVersion: null,
  currentBundleVersion: null,
  latestNativeVersion: null,
  latestOtaVersion: null,
  lastCheckedAt: null
};
const otaListeners = new Set();
let lastCheckTimestampMs = 0;
let appReadyNotified = false;

function emitOtaStatus(patch) {
  otaStatus = { ...otaStatus, ...patch };
  otaListeners.forEach((fn) => {
    try { fn(otaStatus); } catch {}
  });
}

export function getOtaStatus() {
  return otaStatus;
}

export function subscribeOtaStatus(listener) {
  if (typeof listener !== 'function') return () => {};
  otaListeners.add(listener);
  try { listener(otaStatus); } catch {}
  return () => {
    otaListeners.delete(listener);
  };
}

export function dismissOtaBanner() {
  emitOtaStatus({ dismissed: true });
}

/**
 * Descarga y aplica inmediatamente el bundle OTA disponible cuando el usuario pulsa "Actualizar".
 */
export async function applyPendingOtaUpdate() {
  if (otaStatus.kind !== 'ota_bundle' || !otaStatus.manifest) {
    return { applied: false, reason: 'no_pending_ota' };
  }
  if (otaStatus.status === 'downloading') {
    return { applied: false, reason: 'already_downloading' };
  }
  const manifest = otaStatus.manifest;
  emitOtaStatus({ status: 'downloading', errorMessage: null });

  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    recordDiagnosticLog({
      level: 'info',
      category: 'ota',
      source: 'ota.updater',
      message: `Usuario inició descarga OTA v${manifest.version}`
    });

    const bundle = await CapacitorUpdater.download({
      url: manifest.url,
      version: manifest.version,
      checksum: manifest.sha256
    });

    if (bundle?.id) {
      recordDiagnosticLog({
        level: 'info',
        category: 'ota',
        source: 'ota.updater',
        message: `Aplicando OTA v${manifest.version} de inmediato`
      });
      await CapacitorUpdater.set({ id: bundle.id });
      return { applied: true, version: manifest.version };
    }
    throw new Error('Bundle OTA sin ID válido');
  } catch (err) {
    const msg = err?.message || 'Error al descargar actualización';
    recordDiagnosticLog({
      level: 'error',
      category: 'ota',
      source: 'ota.updater',
      message: 'Error aplicando actualización OTA',
      details: msg
    });
    emitOtaStatus({ status: 'error', errorMessage: msg });
    return { applied: false, error: msg };
  }
}

/**
 * Consulta ota-manifest.json en vivo (tanto en APK nativo como en PWA/web).
 * - Con `force: false` respeta cooldown de 2 min al reanudar desde segundo plano.
 * - Con `force: true` (botón manual) siempre consulta y actualiza el estado visible.
 */
export async function checkOtaUpdates({ force = false, fetchImpl = null } = {}) {
  const nowMs = Date.now();
  if (!force && lastCheckTimestampMs > 0 && (nowMs - lastCheckTimestampMs) < RESUME_CHECK_COOLDOWN_MS) {
    return otaStatus;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (force) {
      emitOtaStatus({
        status: 'error',
        errorMessage: 'Sin conexión a internet para verificar actualizaciones.'
      });
    }
    return otaStatus;
  }

  lastCheckTimestampMs = nowMs;
  const native = isNativeApp();
  emitOtaStatus({ status: 'checking', errorMessage: null, isNative: native });

  try {
    let nativeAppVersion = null;
    let currentBundleVersion = 'web-pwa';

    if (native) {
      const [{ CapacitorUpdater }, { App }] = await Promise.all([
        import('@capgo/capacitor-updater'),
        import('@capacitor/app')
      ]);

      if (!appReadyNotified) {
        appReadyNotified = true;
        await CapacitorUpdater.notifyAppReady().catch(() => {});
      }

      const [currentInfo, appInfo] = await Promise.all([
        CapacitorUpdater.current().catch(() => ({ bundle: { version: 'builtin' }, native: '1.0.0' })),
        App.getInfo().catch(() => ({ version: '1.0.0' }))
      ]);

      nativeAppVersion = appInfo?.version || currentInfo?.native || '1.0.0';
      currentBundleVersion = currentInfo?.bundle?.version || 'builtin';
    } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      // En PWA también forzamos chequeo de actualización del Service Worker
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.update().catch(() => {}));
      }).catch(() => {});
    }

    const doFetch = fetchImpl || fetch;
    const resp = await doFetch(`${OTA_MANIFEST_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} al consultar manifiesto`);
    }
    const manifest = await resp.json();
    const checkedIso = new Date().toISOString();

    if (!native) {
      emitOtaStatus({
        kind: 'none',
        status: 'up_to_date',
        manifest,
        isNative: false,
        nativeAppVersion: null,
        currentBundleVersion: 'web-pwa',
        latestNativeVersion: manifest.latestNativeVersion || null,
        latestOtaVersion: manifest.version || null,
        apkUrl: manifest.apkUrl || DEFAULT_APK_URL,
        lastCheckedAt: checkedIso,
        errorMessage: null
      });
      return otaStatus;
    }

    const evaluation = evaluateUpdateManifest({
      manifest,
      currentBundleVersion,
      nativeAppVersion
    });

    if (evaluation.kind === 'native_apk') {
      recordDiagnosticLog({
        level: 'info',
        category: 'ota',
        source: 'ota.updater',
        message: `Nuevo APK nativo v${evaluation.version} disponible (actual: v${nativeAppVersion})`
      });
      emitOtaStatus({
        kind: 'native_apk',
        version: evaluation.version,
        apkUrl: evaluation.apkUrl,
        manifest,
        status: 'available',
        dismissed: false,
        isNative: true,
        nativeAppVersion,
        currentBundleVersion,
        latestNativeVersion: manifest.latestNativeVersion || null,
        latestOtaVersion: manifest.version || null,
        lastCheckedAt: checkedIso,
        errorMessage: null
      });
      return otaStatus;
    }

    if (evaluation.kind === 'ota_bundle') {
      recordDiagnosticLog({
        level: 'info',
        category: 'ota',
        source: 'ota.updater',
        message: `Actualización OTA v${manifest.version} disponible (actual: ${currentBundleVersion})`
      });
      emitOtaStatus({
        kind: 'ota_bundle',
        version: manifest.version,
        apkUrl: manifest.apkUrl || DEFAULT_APK_URL,
        manifest,
        status: 'available',
        dismissed: false,
        isNative: true,
        nativeAppVersion,
        currentBundleVersion,
        latestNativeVersion: manifest.latestNativeVersion || null,
        latestOtaVersion: manifest.version || null,
        lastCheckedAt: checkedIso,
        errorMessage: null
      });
      return otaStatus;
    }

    emitOtaStatus({
      kind: 'none',
      version: null,
      apkUrl: manifest.apkUrl || DEFAULT_APK_URL,
      manifest,
      status: 'up_to_date',
      isNative: true,
      nativeAppVersion,
      currentBundleVersion,
      latestNativeVersion: manifest.latestNativeVersion || null,
      latestOtaVersion: manifest.version || null,
      lastCheckedAt: checkedIso,
      errorMessage: null
    });
    return otaStatus;
  } catch (err) {
    const msg = err?.message || 'Error verificando actualizaciones';
    recordDiagnosticLog({
      level: 'warn',
      category: 'ota',
      source: 'ota.updater',
      message: 'Aviso comprobando actualización OTA',
      details: msg
    });
    emitOtaStatus({
      status: force ? 'error' : 'idle',
      errorMessage: force ? msg : null,
      lastCheckedAt: new Date().toISOString()
    });
    return otaStatus;
  }
}

/**
 * Inicializa @capgo/capacitor-updater en el arranque de la app.
 */
export async function initOtaUpdater() {
  if (!isNativeApp()) return;
  await checkOtaUpdates({ force: true });
}
