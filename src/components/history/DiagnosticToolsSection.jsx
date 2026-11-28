import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Bug, Copy, Download, Trash2, ChevronDown, ChevronUp, Check } from 'lucide-react';
import { useModal } from '../common/UIComponents';
import {
  getDiagnosticLogs,
  clearDiagnosticLogs,
  buildDiagnosticReport,
  downloadDiagnosticLogsJson,
  forceClearAppCacheAndReload
} from '../../services/diagnosticLogService';

export default function DiagnosticToolsSection({ currentUser }) {
  const modal = useModal();
  const [logs, setLogs] = useState([]);
  const [isLogsOpen, setIsLogsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);

  const refreshLogs = useCallback(async () => {
    const next = await getDiagnosticLogs();
    setLogs(next);
  }, []);

  useEffect(() => {
    refreshLogs();
    const handleNewLog = () => refreshLogs();
    window.addEventListener('adonis_diagnostic_logged', handleNewLog);
    return () => window.removeEventListener('adonis_diagnostic_logged', handleNewLog);
  }, [refreshLogs]);

  const handleForceCacheReset = () => {
    modal.showConfirm({
      title: '🧹 Forzar Limpieza de Caché PWA',
      message:
        'Se eliminarán el Service Worker, Cache Storage y preferencias temporales de la interfaz para descargar la versión más reciente desde el servidor.\n\n✅ Tu historial de entrenamientos, rutinas y datos en la nube quedan 100% intactos.',
      confirmText: 'Limpiar Caché y Recargar',
      cancelText: 'Cancelar',
      variant: 'info',
      onConfirm: async () => {
        setIsClearingCache(true);
        await forceClearAppCacheAndReload();
      }
    });
  };

  const handleCopyLogs = async () => {
    try {
      const report = buildDiagnosticReport(logs, { userEmail: currentUser?.email || 'anon' });
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      downloadDiagnosticLogsJson(logs, { userEmail: currentUser?.email || 'anon' });
    }
  };

  const handleClearLogs = async () => {
    await clearDiagnosticLogs();
    setLogs([]);
  };

  const errorCount = logs.filter(l => l.level === 'error').length;

  return (
    <div style={{
      background: 'var(--bg-surface-secondary)',
      border: '1px solid var(--border-subtle)',
      borderRadius: '16px',
      padding: '12px',
      marginBottom: '14px',
      display: 'flex',
      flexDirection: 'column',
      gap: '10px'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <strong style={{ fontSize: '11.5px', color: 'var(--text-secondary)', fontWeight: '900' }}>
          🛠️ Diagnóstico, Caché PWA y Logs
        </strong>
        <span style={{ fontSize: '10px', color: errorCount > 0 ? 'var(--accent-amber)' : 'var(--accent-emerald)', fontWeight: '800' }}>
          {logs.length} evento{logs.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Forzar borrado de caché PWA sin perder datos */}
      <button
        type="button"
        disabled={isClearingCache}
        onClick={handleForceCacheReset}
        style={{
          width: '100%',
          padding: '10px 12px',
          fontSize: '11.5px',
          borderRadius: '10px',
          background: 'var(--accent-blue-light)',
          color: 'var(--accent-blue)',
          border: '1px solid var(--accent-blue)',
          fontWeight: '800',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px'
        }}
      >
        <RefreshCw size={14} className={isClearingCache ? 'animate-spin' : ''} />
        {isClearingCache ? 'Limpiando caché...' : 'Forzar Limpieza de Caché PWA y Recargar'}
      </button>

      {/* Acordeón del registro de errores */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '12px', overflow: 'hidden' }}>
        <button
          type="button"
          onClick={() => setIsLogsOpen(prev => !prev)}
          style={{
            width: '100%',
            padding: '9px 10px',
            background: 'transparent',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            color: 'var(--text-main)',
            fontSize: '11.5px',
            fontWeight: '800'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Bug size={14} color={errorCount > 0 ? 'var(--accent-red)' : 'var(--text-muted)'} />
            Registro de Errores y Auditoría ({logs.length})
          </span>
          {isLogsOpen ? <ChevronUp size={15} color="var(--text-muted)" /> : <ChevronDown size={15} color="var(--text-muted)" />}
        </button>

        {isLogsOpen && (
          <div style={{ padding: '0 10px 10px 10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={handleCopyLogs}
                disabled={logs.length === 0}
                style={{
                  flex: 1,
                  padding: '6px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface-secondary)',
                  color: 'var(--text-main)',
                  fontSize: '10.5px',
                  fontWeight: '800',
                  cursor: logs.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: logs.length === 0 ? 0.5 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px'
                }}
              >
                {copied ? <Check size={12} color="var(--accent-emerald)" /> : <Copy size={12} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
              <button
                type="button"
                onClick={() => downloadDiagnosticLogsJson(logs, { userEmail: currentUser?.email || 'anon' })}
                disabled={logs.length === 0}
                style={{
                  flex: 1,
                  padding: '6px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface-secondary)',
                  color: 'var(--text-main)',
                  fontSize: '10.5px',
                  fontWeight: '800',
                  cursor: logs.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: logs.length === 0 ? 0.5 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px'
                }}
              >
                <Download size={12} /> JSON
              </button>
              <button
                type="button"
                onClick={handleClearLogs}
                disabled={logs.length === 0}
                style={{
                  padding: '6px 9px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface-secondary)',
                  color: 'var(--accent-red)',
                  fontSize: '10.5px',
                  fontWeight: '800',
                  cursor: logs.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: logs.length === 0 ? 0.5 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px'
                }}
                title="Limpiar registro de logs"
              >
                <Trash2 size={12} />
              </button>
            </div>

            {logs.length === 0 ? (
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 4px' }}>
                Sin errores ni bloqueos registrados en este dispositivo.
              </div>
            ) : (
              <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {logs.slice(0, 30).map((item) => (
                  <div
                    key={item.id}
                    style={{
                      padding: '7px 8px',
                      borderRadius: '8px',
                      background: 'var(--bg-surface-secondary)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '10.5px',
                      lineHeight: '1.35'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                      <span style={{
                        fontWeight: '900',
                        textTransform: 'uppercase',
                        fontSize: '9px',
                        color: item.level === 'error' ? 'var(--accent-red)' : (item.level === 'warn' ? 'var(--accent-amber)' : 'var(--accent-emerald)')
                      }}>
                        {item.level} · {item.source}
                      </span>
                      <span className="font-mono-tech" style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
                        {new Date(item.timestamp).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div style={{ color: 'var(--text-main)', fontWeight: '700', wordBreak: 'break-word' }}>
                      {item.message}
                    </div>
                    {item.details && (
                      <div className="font-mono-tech" style={{ color: 'var(--text-muted)', fontSize: '9.5px', marginTop: '2px', wordBreak: 'break-word' }}>
                        {item.details.slice(0, 180)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
