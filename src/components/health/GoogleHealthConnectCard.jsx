import React from 'react';
import { Activity, ShieldCheck, AlertTriangle, ExternalLink } from 'lucide-react';

/**
 * Tarjeta de vinculación y estado de Google Health API v4 con degradación parcial elegante
 * siguiendo https://developers.google.com/health/scopes
 */
export default function GoogleHealthConnectCard({
  status = null,
  onConnect = null,
  onSyncWorkout = null,
  isSyncing = false
}) {
  const connected = Boolean(status?.connected);
  const caps = status?.capabilities || {};
  const missingCount = Array.isArray(caps.missingScopes) ? caps.missingScopes.length : 0;

  return (
    <div style={{
      background: 'var(--bg-surface-secondary)',
      border: '1px solid var(--border-subtle)',
      borderRadius: '14px',
      padding: '12px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Activity size={16} color="var(--accent-emerald)" />
          <strong style={{ fontSize: '12.5px', color: 'var(--text-main)' }}>
            Google Health Sync (Bidireccional)
          </strong>
        </div>
        <span className="font-mono-tech" style={{
          fontSize: '10px',
          fontWeight: '800',
          padding: '2px 7px',
          borderRadius: '999px',
          background: connected ? 'var(--accent-emerald-subtle)' : 'var(--bg-card)',
          color: connected ? 'var(--accent-emerald)' : 'var(--text-muted)',
          border: '1px solid var(--border-subtle)'
        }}>
          {connected ? 'Conectado ✓' : 'Sin vincular'}
        </span>
      </div>

      <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
        Exporta tus entrenamientos de fuerza, cardio Zona 2 y peso corporal hacia Google Health, y lee tu FC, sueño y HRV para ajustar tu recuperación.
      </p>

      {connected && missingCount > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '10.5px',
          color: 'var(--accent-amber)',
          background: 'var(--accent-amber-subtle)',
          padding: '6px 8px',
          borderRadius: '8px'
        }}>
          <AlertTriangle size={13} />
          <span>
            Permisos parciales: faltan {missingCount} permiso(s) opcionales. La app sigue funcionando con los datos autorizados.
          </span>
        </div>
      )}

      {!connected && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '10.5px',
          color: 'var(--text-muted)',
          background: 'var(--bg-card)',
          padding: '6px 8px',
          borderRadius: '8px'
        }}>
          <ShieldCheck size={13} color="var(--accent-blue)" />
          <span>
            Puedes otorgar permisos granulares (solo escritura de actividad, solo lectura de FC/sueño, o ambos).
          </span>
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {onConnect && (
          <button
            type="button"
            onClick={onConnect}
            style={{
              flex: 1,
              minHeight: '40px',
              padding: '8px 12px',
              borderRadius: '10px',
              border: 'none',
              background: 'var(--accent-blue)',
              color: '#ffffff',
              fontSize: '11.5px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px'
            }}
          >
            <ExternalLink size={13} />
            {connected ? (missingCount > 0 ? 'Re-autorizar permisos' : 'Gestionar conexión') : 'Conectar Google Health'}
          </button>
        )}

        {connected && caps.canWriteExercise && onSyncWorkout && (
          <button
            type="button"
            disabled={isSyncing}
            onClick={onSyncWorkout}
            style={{
              flex: 1,
              minHeight: '40px',
              padding: '8px 12px',
              borderRadius: '10px',
              border: '1px solid var(--accent-emerald)',
              background: 'var(--accent-emerald-subtle)',
              color: 'var(--accent-emerald)',
              fontSize: '11.5px',
              fontWeight: '800',
              cursor: isSyncing ? 'wait' : 'pointer'
            }}
          >
            {isSyncing ? 'Sincronizando…' : 'Subir entreno a Google Health'}
          </button>
        )}
      </div>
    </div>
  );
}
