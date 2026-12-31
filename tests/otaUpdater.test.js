import { describe, it, expect } from 'vitest';
import { compareSemver, isValidSha256Hex, shouldApplyOtaManifest } from '../src/services/otaUpdater.js';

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
    // Misma versión -> no actualiza
    expect(shouldApplyOtaManifest({
      manifest: { version: '1.1.0', minNativeVersion: '1.0.0', url: 'https://x/b.zip', sha256: VALID_SHA },
      currentBundleVersion: '1.1.0',
      nativeAppVersion: '1.0.0'
    }).shouldUpdate).toBe(false);

    // APK nativo más viejo que minNativeVersion -> bloqueado
    expect(shouldApplyOtaManifest({
      manifest: { version: '2.0.0', minNativeVersion: '2.0.0', url: 'https://x/b.zip', sha256: VALID_SHA },
      currentBundleVersion: '1.0.0',
      nativeAppVersion: '1.0.0'
    })).toEqual({ shouldUpdate: false, reason: 'native_version_too_old' });

    // Bundle web más viejo que APK nuevo (builtin 1.5.0) -> bloqueado
    expect(shouldApplyOtaManifest({
      manifest: { version: '1.2.0', minNativeVersion: '1.0.0', url: 'https://x/b.zip', sha256: VALID_SHA },
      currentBundleVersion: 'builtin',
      nativeAppVersion: '1.5.0'
    }).shouldUpdate).toBe(false);

    // Versión nueva válida -> permite actualización
    expect(shouldApplyOtaManifest({
      manifest: { version: '1.6.0', minNativeVersion: '1.0.0', url: 'https://x/b.zip', sha256: VALID_SHA },
      currentBundleVersion: 'builtin',
      nativeAppVersion: '1.5.0'
    })).toEqual({ shouldUpdate: true, reason: 'update_available' });
  });
});
