import { Capacitor } from '@capacitor/core';
import { recordDiagnosticLog } from './diagnosticLogService.js';

export const OTA_MANIFEST_URL = 'https://coachv2-app.web.app/ota/ota-manifest.json';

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

let otaInitialized = false;

/**
 * Inicializa @capgo/capacitor-updater en modo self-hosted:
 * 1. Llama inmediatamente a notifyAppReady() para confirmar arranque sano (evita rollbacks).
 * 2. Si hay conexión, consulta ota-manifest.json y descarga en segundo plano al disco local
 *    (aplicando en el siguiente reinicio sin interrumpir el entrenamiento).
 */
export async function initOtaUpdater() {
  if (otaInitialized) return;
  try {
    if (!Capacitor || typeof Capacitor.isNativePlatform !== 'function' || !Capacitor.isNativePlatform()) {
      return;
    }
    otaInitialized = true;

    const [{ CapacitorUpdater }, { App }] = await Promise.all([
      import('@capgo/capacitor-updater'),
      import('@capacitor/app')
    ]);

    // 1. Confirmar siempre que el bundle actual arrancó sano
    await CapacitorUpdater.notifyAppReady();

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }

    const [currentInfo, appInfo] = await Promise.all([
      CapacitorUpdater.current().catch(() => ({ bundle: { version: 'builtin' }, native: '1.0.0' })),
      App.getInfo().catch(() => ({ version: '1.0.0' }))
    ]);

    const nativeAppVersion = appInfo?.version || currentInfo?.native || '1.0.0';
    const currentBundleVersion = currentInfo?.bundle?.version || 'builtin';

    const resp = await fetch(`${OTA_MANIFEST_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return;

    const manifest = await resp.json();
    const decision = shouldApplyOtaManifest({
      manifest,
      currentBundleVersion,
      nativeAppVersion
    });

    if (!decision.shouldUpdate) return;

    recordDiagnosticLog({
      level: 'info',
      category: 'ota',
      source: 'ota.updater',
      message: `Descargando actualización OTA v${manifest.version} (actual: ${currentBundleVersion})`
    });

    const bundle = await CapacitorUpdater.download({
      url: manifest.url,
      version: manifest.version,
      checksum: manifest.sha256
    });

    if (bundle?.id) {
      // Programar para el siguiente inicio / reanudación (no interrumpe el entreno en curso)
      await CapacitorUpdater.next({ id: bundle.id });
      recordDiagnosticLog({
        level: 'info',
        category: 'ota',
        source: 'ota.updater',
        message: `OTA v${manifest.version} descargada y lista para el próximo reinicio`
      });
    }
  } catch (err) {
    recordDiagnosticLog({
      level: 'warn',
      category: 'ota',
      source: 'ota.updater',
      message: 'Aviso comprobando actualización OTA',
      details: err?.message
    });
  }
}
