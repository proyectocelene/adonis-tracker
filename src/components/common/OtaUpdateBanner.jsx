import React, { useEffect, useState } from 'react';
import { Download, Loader2, RefreshCw, X } from 'lucide-react';
import {
  subscribeOtaStatus,
  applyPendingOtaUpdate,
  dismissOtaBanner
} from '../../services/otaUpdater';

/**
 * Banner interactivo en la parte superior del APK Android:
 * - Si hay actualización web OTA -> botón "Actualizar" que descarga y aplica al instante.
 * - Si hay una nueva versión nativa del APK -> botón "Descargar APK" directo al Release.
 */
export default function OtaUpdateBanner() {
  const [ota, setOta] = useState({ kind: 'none', status: 'idle', dismissed: false });

  useEffect(() => {
    return subscribeOtaStatus(setOta);
  }, []);

  if (ota.dismissed || ota.kind === 'none') {
    return null;
  }

  const isNativeApk = ota.kind === 'native_apk';
  const isDownloading = ota.status === 'downloading';

  return (
    <div
      style={{
        margin: '8px 8px 4px 8px',
        padding: '10px 12px',
        borderRadius: '12px',
        background: isNativeApk ? 'rgba(16, 185, 129, 0.14)' : 'var(--accent-blue-light)',
        border: `1px solid ${isNativeApk ? 'var(--accent-green)' : 'var(--accent-blue)'}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        fontSize: '12px',
        fontWeight: '800',
        color: isNativeApk ? 'var(--accent-green)' : 'var(--accent-blue)'
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, flex: 1 }}>
        <span>
          {isNativeApk
            ? `📲 Nueva versión nativa v${ota.version} disponible`
            : `✨ Actualización OTA disponible (v${ota.version})`}
        </span>
        {ota.errorMessage && (
          <span style={{ fontSize: '10.5px', fontWeight: '600', color: 'var(--accent-red)' }}>
            {ota.errorMessage}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
        {isNativeApk ? (
          <a
            href={ota.apkUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-telemetry="ota-download-apk"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 10px',
              borderRadius: '8px',
              background: 'var(--accent-green)',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: '800',
              textDecoration: 'none'
            }}
          >
            <Download size={13} />
            Descargar APK
          </a>
        ) : (
          <button
            type="button"
            disabled={isDownloading}
            data-telemetry="ota-apply-update"
            onClick={() => applyPendingOtaUpdate()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 10px',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--accent-blue)',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: '800',
              cursor: isDownloading ? 'wait' : 'pointer',
              opacity: isDownloading ? 0.8 : 1
            }}
          >
            {isDownloading ? (
              <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <RefreshCw size={13} />
            )}
            {isDownloading ? 'Descargando...' : 'Actualizar'}
          </button>
        )}

        {!isDownloading && (
          <button
            type="button"
            aria-label="Posponer actualización"
            onClick={() => dismissOtaBanner()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '26px',
              height: '26px',
              borderRadius: '8px',
              border: 'none',
              background: 'transparent',
              color: 'inherit',
              cursor: 'pointer',
              opacity: 0.75
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
