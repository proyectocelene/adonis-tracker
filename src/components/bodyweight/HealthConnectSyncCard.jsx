import React, { useEffect, useState } from 'react';
import { Activity, Footprints, Heart, Loader2, Moon, RefreshCw, Scale, Settings, ShieldCheck } from 'lucide-react';
import {
  isNativeAndroidPlatform,
  getHealthConnectStatus,
  requestHealthConnectPermissions,
  openHealthConnectSettings,
  syncHealthConnectSummary
} from '../../services/healthConnectService';

function formatSleepDuration(minutes) {
  if (!minutes || minutes <= 0) return '--';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

/**
 * Tarjeta nativa de Android Health Connect (báscula inteligente + reloj Redmi / Mi Fitness).
 * - En Peso (`alwaysShow = false`): se muestra solo dentro del APK Android.
 * - En Centro de Datos & Nube (`alwaysShow = true`): siempre visible con estado, permisos y acceso a Ajustes.
 */
export default function HealthConnectSyncCard({ onImportScaleData, alwaysShow = false }) {
  const isNativeAndroid = isNativeAndroidPlatform();
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(null);
  const [permStatus, setPermStatus] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  const refreshPermissionStatus = async () => {
    if (!isNativeAndroid) return;
    const status = await getHealthConnectStatus();
    setPermStatus(status);
  };

  useEffect(() => {
    refreshPermissionStatus();
  }, [isNativeAndroid]);

  if (!isNativeAndroid && !alwaysShow) {
    return null;
  }

  const handleRequestPerms = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await requestHealthConnectPermissions();
    await refreshPermissionStatus();
    setLoading(false);
    if (!res?.granted) {
      setErrorMsg(
        res?.reason === 'health_connect_unavailable'
          ? 'Health Connect no está disponible en este dispositivo.'
          : 'Concede los permisos en Health Connect para leer tu báscula y reloj.'
      );
    }
  };

  const handleSync = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await syncHealthConnectSummary(14);
    await refreshPermissionStatus();
    setLoading(false);
    if (res.ok) {
      setSummary(res.data || {});
    } else {
      setErrorMsg(
        res.reason === 'permissions_denied'
          ? 'Concede permisos en Health Connect para leer tu báscula y reloj.'
          : res.reason === 'health_connect_unavailable'
            ? 'Health Connect no está disponible o actualizado en este dispositivo.'
            : (res.error || 'No se pudo sincronizar Health Connect.')
      );
    }
  };

  return (
    <div
      style={{
        marginBottom: '14px',
        padding: '14px',
        borderRadius: '16px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Activity size={18} color="var(--accent-green)" />
          <div>
            <div style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-main)' }}>
              Health Connect (Báscula & Reloj)
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600' }}>
              {isNativeAndroid
                ? (permStatus
                    ? (permStatus.available
                        ? `${permStatus.grantedCount}/${permStatus.requiredCount} permisos activos`
                        : 'Health Connect no detectado')
                    : 'Importa peso/grasa, sueño, FC reposo y pasos desde Android')
                : 'Disponible exclusivamente en el APK Android (v1.0.2+)'}
            </div>
          </div>
        </div>

        {isNativeAndroid && (
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {(!permStatus || !permStatus.allGranted) && (
              <button
                type="button"
                disabled={loading}
                onClick={handleRequestPerms}
                data-telemetry="health-connect-permissions"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '7px 10px',
                  borderRadius: '10px',
                  border: '1px solid var(--accent-blue)',
                  background: 'var(--accent-blue-light)',
                  color: 'var(--accent-blue)',
                  fontSize: '11px',
                  fontWeight: '800',
                  cursor: loading ? 'wait' : 'pointer'
                }}
              >
                <ShieldCheck size={13} />
                Permisos
              </button>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleSync}
              data-telemetry="health-connect-sync"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '7px 11px',
                borderRadius: '10px',
                border: 'none',
                background: 'var(--accent-green)',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: '800',
                cursor: loading ? 'wait' : 'pointer',
                opacity: loading ? 0.8 : 1
              }}
            >
              {loading ? (
                <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <RefreshCw size={13} />
              )}
              {loading ? 'Sincronizando...' : 'Sincronizar'}
            </button>

            <button
              type="button"
              onClick={() => openHealthConnectSettings()}
              data-telemetry="health-connect-settings"
              title="Abrir Ajustes de Health Connect en Android"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '7px 9px',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface-secondary)',
                color: 'var(--text-secondary)',
                fontSize: '11px',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              <Settings size={13} />
              Ajustes
            </button>
          </div>
        )}
      </div>

      {!isNativeAndroid && (
        <div style={{ marginTop: '8px', fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
          Abre Adonis desde el <strong>APK de Android</strong> para conectar tu báscula inteligente y tu reloj Redmi (vía Mi Fitness → Health Connect).
        </div>
      )}

      {errorMsg && (
        <div style={{ marginTop: '10px', fontSize: '11.5px', color: 'var(--accent-red)', fontWeight: '700' }}>
          {errorMsg}
        </div>
      )}

      {summary && (
        <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
            <div style={{ padding: '8px', borderRadius: '10px', background: 'var(--bg-surface-secondary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: '700' }}>
                <Moon size={12} color="var(--accent-blue)" /> Sueño
              </div>
              <div className="font-mono-tech" style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-main)', marginTop: '2px' }}>
                {formatSleepDuration(summary.sleepMinutes)}
              </div>
            </div>

            <div style={{ padding: '8px', borderRadius: '10px', background: 'var(--bg-surface-secondary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: '700' }}>
                <Heart size={12} color="var(--accent-red)" /> FC Reposo
              </div>
              <div className="font-mono-tech" style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-main)', marginTop: '2px' }}>
                {summary.restingHrBpm ? `${summary.restingHrBpm} bpm` : '--'}
              </div>
            </div>

            <div style={{ padding: '8px', borderRadius: '10px', background: 'var(--bg-surface-secondary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: '700' }}>
                <Footprints size={12} color="var(--accent-green)" /> Pasos Hoy
              </div>
              <div className="font-mono-tech" style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-main)', marginTop: '2px' }}>
                {summary.stepsToday != null ? Number(summary.stepsToday).toLocaleString('es-MX') : '--'}
              </div>
            </div>
          </div>

          {summary.weightKg != null && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                padding: '10px',
                borderRadius: '10px',
                background: 'var(--accent-blue-light)',
                border: '1px solid var(--accent-blue)'
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: '800', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Scale size={15} />
                <span>
                  Báscula: {summary.weightKg} kg
                  {summary.bodyFatPct != null ? ` · ${summary.bodyFatPct}% grasa` : ''}
                </span>
              </div>
              {typeof onImportScaleData === 'function' && (
                <button
                  type="button"
                  onClick={() => onImportScaleData(summary)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'var(--accent-blue)',
                    color: '#ffffff',
                    fontSize: '11px',
                    fontWeight: '800',
                    cursor: 'pointer'
                  }}
                >
                  Cargar peso
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
