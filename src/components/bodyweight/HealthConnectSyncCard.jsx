import React, { useState } from 'react';
import { Activity, Footprints, Heart, Loader2, Moon, RefreshCw, Scale } from 'lucide-react';
import {
  isNativeAndroidPlatform,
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
 * Solo se muestra dentro del APK Android.
 */
export default function HealthConnectSyncCard({ onImportScaleData }) {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  if (!isNativeAndroidPlatform()) {
    return null;
  }

  const handleSync = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await syncHealthConnectSummary(14);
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
              Importa peso/grasa, sueño, FC reposo y pasos desde Android
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleSync}
          data-telemetry="health-connect-sync"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 12px',
            borderRadius: '10px',
            border: 'none',
            background: 'var(--accent-green)',
            color: '#ffffff',
            fontSize: '11.5px',
            fontWeight: '800',
            cursor: loading ? 'wait' : 'pointer',
            opacity: loading ? 0.8 : 1
          }}
        >
          {loading ? (
            <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
          ) : (
            <RefreshCw size={14} />
          )}
          {loading ? 'Sincronizando...' : 'Sincronizar'}
        </button>
      </div>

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
