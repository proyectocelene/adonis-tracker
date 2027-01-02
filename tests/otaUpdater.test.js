import { describe, it, expect } from 'vitest';
import {
  compareSemver,
  isValidSha256Hex,
  shouldApplyOtaManifest,
  evaluateUpdateManifest,
  checkOtaUpdates
} from '../src/services/otaUpdater.js';

const VALID_SHA = 'a'.repeat(64);

describe('otaUpdater', () => {
  it('compareSemver compara versiones correctamente', () => {
    expect(compareSemver('1.2.3', '1.2.2')).toBe(1);
    expect(compareSemver('1.2.0', '1.2.0')).toBe(0);
    expect(compareSemver('1.0.9', '1.1.0')).toBe(-1);
  });

  it('valida checksum SHA-256 hexadecimal en minúsculas', () => {
    expect(isValidSha256Hex(VALID_SHA)).toBe(true);
    expect(isValidSha256Hex('A'.repeat(64))).toBe(false);
    expect(isValidSha256Hex('short')).toBe(false);
  });

  it('bloquea downgrades, misma versión y minNativeVersion incompatible', () => {
    expect(shouldApplyOtaManifest({
      manifest: { version: '1.1.0', minNativeVersion: '1.0.0', url: 'https://x/b.zip', sha256: VALID_SHA },
      currentBundleVersion: '1.1.0',
      nativeAppVersion: '1.0.0'
    }).shouldUpdate).toBe(false);

    expect(shouldApplyOtaManifest({
      manifest: { version: '2.0.0', minNativeVersion: '2.0.0', url: 'https://x/b.zip', sha256: VALID_SHA },
      currentBundleVersion: '1.0.0',
      nativeAppVersion: '1.0.0'
    })).toEqual({ shouldUpdate: false, reason: 'native_version_too_old' });

    expect(shouldApplyOtaManifest({
      manifest: { version: '1.2.0', minNativeVersion: '1.0.0', url: 'https://x/b.zip', sha256: VALID_SHA },
      currentBundleVersion: 'builtin',
      nativeAppVersion: '1.5.0'
    }).shouldUpdate).toBe(false);

    expect(shouldApplyOtaManifest({
      manifest: { version: '1.6.0', minNativeVersion: '1.0.0', url: 'https://x/b.zip', sha256: VALID_SHA },
      currentBundleVersion: 'builtin',
      nativeAppVersion: '1.5.0'
    })).toEqual({ shouldUpdate: true, reason: 'update_available' });
  });

  it('evaluateUpdateManifest prioriza aviso de nuevo APK nativo y luego bundle OTA', () => {
    const nativeRes = evaluateUpdateManifest({
      manifest: {
        version: '1.2612.311400',
        minNativeVersion: '1.0.0',
        latestNativeVersion: '1.0.2',
        apkUrl: 'https://example.com/adonis.apk',
        url: 'https://x/b.zip',
        sha256: VALID_SHA
      },
      currentBundleVersion: 'builtin',
      nativeAppVersion: '1.0.0'
    });
    expect(nativeRes.kind).toBe('native_apk');
    expect(nativeRes.version).toBe('1.0.2');
    expect(nativeRes.apkUrl).toBe('https://example.com/adonis.apk');

    const otaRes = evaluateUpdateManifest({
      manifest: {
        version: '1.2612.311400',
        minNativeVersion: '1.0.0',
        latestNativeVersion: '1.0.2',
        url: 'https://x/b.zip',
        sha256: VALID_SHA
      },
      currentBundleVersion: 'builtin',
      nativeAppVersion: '1.0.2'
    });
    expect(otaRes.kind).toBe('ota_bundle');
    expect(otaRes.version).toBe('1.2612.311400');
  });

  it('checkOtaUpdates en web consulta el manifiesto y actualiza estado up_to_date', async () => {
    const fakeFetch = async () => ({
      ok: true,
      json: async () => ({
        version: '1.2701.12204',
        minNativeVersion: '1.0.0',
        latestNativeVersion: '1.0.4',
        apkUrl: 'https://example.com/adonis.apk',
        url: 'https://example.com/b.zip',
        sha256: VALID_SHA
      })
    });
    const status = await checkOtaUpdates({ force: true, fetchImpl: fakeFetch });
    expect(status.status).toBe('up_to_date');
    expect(status.latestNativeVersion).toBe('1.0.4');
    expect(status.latestOtaVersion).toBe('1.2701.12204');
  });
});
