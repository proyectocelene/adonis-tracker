import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Bug, Copy, Download, Trash2, ChevronDown, ChevronUp, Check, Cloud, Smartphone } from 'lucide-react';
import { useModal } from '../common/UIComponents';
import {
  getDiagnosticLogs,
  clearDiagnosticLogs,
  buildDiagnosticReport,
  downloadDiagnosticLogsJson,
  shareOrExportDiagnosticReport,
  forceClearAppCacheAndReload,
  syncDiagnosticSessionToCloud,
  fetchRemoteDiagnosticSessions,
  getDiagnosticSyncStatus
} from '../../services/diagnosticLogService';
import { isNativePlatform } from '../../services/nativeBridge';

const APK_RELEASE_URL = 'https://github.com/proyectocelene/adonis-tracker/releases/latest/download/adonis-tracker.apk';

function isAndroidWebBrowser() {
  if (typeof navigator === 'undefined') return false;
  return !isNativePlatform() && /Android/i.test(navigator.userAgent || '');
}

export default function DiagnosticToolsSection({ currentUser }) {
  const modal = useModal();
  const [logs, setLogs] = useState([]);
  const [remoteSessions, setRemoteSessions] = useState([]);
  const [viewMode, setViewMode] = useState('local'); // 'local' | 'cloud'
  const [levelFilter, setLevelFilter] = useState('all'); // 'all' | 'error' | 'warn' | 'info'
  const [categoryFilter, setCategoryFilter] = useState('all'); // 'all' | 'field' | 'sync' | 'timer' | 'ota' | 'error'
  const [isLogsOpen, setIsLogsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [syncStatus, setSyncStatus] = useState(() => getDiagnosticSyncStatus());

  const refreshLogs = useCallback(async () => {
    const next = await getDiagnosticLogs();
    setLogs(next);
    setSyncStatus(getDiagnosticSyncStatus());
  }, []);

  const loadRemoteSessions = useCallback(async () => {
    if (!currentUser?.uid) return;
    setIsLoadingCloud(true);
    try {
      const sessions = await fetchRemoteDiagnosticSessions(currentUser.uid, 10);
      setRemoteSessions(sessions);
    } finally {
      setIsLoadingCloud(false);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    refreshLogs();
    const handleNewLog = () => refreshLogs();
    const handleSynced = () => setSyncStatus(getDiagnosticSyncStatus());
    window.addEventListener('adonis_diagnostic_logged', handleNewLog);
    window.addEventListener('adonis_diagnostic_synced', handleSynced);
    return () => {
      window.removeEventListener('adonis_diagnostic_logged', handleNewLog);
      window.removeEventListener('adonis_diagnostic_synced', handleSynced);
    };
  }, [refreshLogs]);

  useEffect(() => {
    if (isLogsOpen && viewMode === 'cloud' && currentUser?.uid) {
      loadRemoteSessions();
    }
  }, [isLogsOpen, viewMode, currentUser?.uid, loadRemoteSessions]);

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

  const handleForceCloudSync = async () => {
    if (!currentUser?.uid) return;
    setIsSyncingCloud(true);
    try {
      await syncDiagnosticSessionToCloud({ force: true });
      setSyncStatus(getDiagnosticSyncStatus());
      if (viewMode === 'cloud') {
        await loadRemoteSessions();
      }
    } finally {
      setIsSyncingCloud(false);
    }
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
  const filteredLocalLogs = logs.filter(l => {
    const okLevel = levelFilter === 'all' || l.level === levelFilter;
    const okCat = categoryFilter === 'all' || (l.category || 'app') === categoryFilter;
    return okLevel && okCat;
  });
  const showAndroidApkDownload = isAndroidWebBrowser();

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
          🛠️ Diagnóstico, Telemetría Cloud y Caché
        </strong>
        <span style={{ fontSize: '10px', color: errorCount > 0 ? 'var(--accent-amber)' : 'var(--accent-emerald)', fontWeight: '800' }}>
          {logs.length} evento{logs.length === 1 ? '' : 's'} · {syncStatus.lastSyncedAt ? '☁️ Sync OK' : 'Local'}
        </span>
      </div>

      {/* Forzar borrado de caché PWA sin perder datos */}
      <div style={{ display: 'flex', gap: '6px' }}>
        <button
          type="button"
          data-telemetry="diag-clear-cache"
          disabled={isClearingCache}
          onClick={handleForceCacheReset}
          style={{
            flex: 1,
            padding: '10px 10px',
            fontSize: '11px',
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
          <RefreshCw size={13} className={isClearingCache ? 'animate-spin' : ''} />
          {isClearingCache ? 'Limpiando...' : 'Limpiar Caché PWA'}
        </button>

        {currentUser?.uid && (
          <button
            type="button"
            data-telemetry="diag-sync-cloud"
            disabled={isSyncingCloud}
            onClick={handleForceCloudSync}
            style={{
              padding: '10px 10px',
              fontSize: '11px',
              borderRadius: '10px',
              background: 'var(--accent-emerald-subtle)',
              color: 'var(--accent-emerald)',
              border: '1px solid var(--accent-emerald)',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px'
            }}
          >
            <Cloud size={13} />
            {isSyncingCloud ? 'Subiendo...' : 'Subir Logs'}
          </button>
        )}
      </div>

      {/* Botón Descargar APK (solo visible en web/PWA Android, oculto dentro de Capacitor nativo) */}
      {showAndroidApkDownload && (
        <a
          href={APK_RELEASE_URL}
          target="_blank"
          rel="noopener noreferrer"
          data-telemetry="download-android-apk"
          style={{
            width: '100%',
            padding: '10px 12px',
            fontSize: '11.5px',
            borderRadius: '10px',
            background: 'var(--accent-emerald-subtle)',
            color: 'var(--accent-emerald)',
            border: '1px solid var(--accent-emerald)',
            fontWeight: '800',
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <Smartphone size={14} />
          Descargar App Android (APK · Reloj nativo + OTA)
        </a>
      )}

      {/* Acordeón del registro de errores y telemetría */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '12px', overflow: 'hidden' }}>
        <button
          type="button"
          data-telemetry="diag-toggle-drawer"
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
            Telemetría y Auditoría ({logs.length})
          </span>
          {isLogsOpen ? <ChevronUp size={15} color="var(--text-muted)" /> : <ChevronDown size={15} color="var(--text-muted)" />}
        </button>

        {isLogsOpen && (
          <div style={{ padding: '0 10px 10px 10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {/* Selector Local vs Nube */}
            <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-surface-secondary)', padding: '3px', borderRadius: '9px' }}>
              <button
                type="button"
                onClick={() => setViewMode('local')}
                style={{
                  flex: 1,
                  padding: '5px 8px',
                  borderRadius: '7px',
                  border: 'none',
                  background: viewMode === 'local' ? 'var(--accent-blue)' : 'transparent',
                  color: viewMode === 'local' ? '#fff' : 'var(--text-secondary)',
                  fontSize: '10.5px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px'
                }}
              >
                <Smartphone size={11} /> Este Dispositivo
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cloud')}
                disabled={!currentUser?.uid}
                style={{
                  flex: 1,
                  padding: '5px 8px',
                  borderRadius: '7px',
                  border: 'none',
                  background: viewMode === 'cloud' ? 'var(--accent-blue)' : 'transparent',
                  color: viewMode === 'cloud' ? '#fff' : 'var(--text-secondary)',
                  fontSize: '10.5px',
                  fontWeight: '800',
                  cursor: currentUser?.uid ? 'pointer' : 'not-allowed',
                  opacity: currentUser?.uid ? 1 : 0.5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px'
                }}
              >
                <Cloud size={11} /> Nube Firebase
              </button>
            </div>

            {viewMode === 'local' ? (
              <>
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  {['all', 'error', 'warn', 'info'].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLevelFilter(lvl)}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '999px',
                        border: '1px solid var(--border-subtle)',
                        background: levelFilter === lvl ? 'var(--accent-blue-light)' : 'var(--bg-surface-secondary)',
                        color: levelFilter === lvl ? 'var(--accent-blue)' : 'var(--text-muted)',
                        fontSize: '9.5px',
                        fontWeight: '800',
                        cursor: 'pointer',
                        textTransform: 'uppercase'
                      }}
                    >
                      {lvl === 'all' ? 'Todos' : lvl}
                    </button>
                  ))}
                  {['all', 'field', 'sync', 'timer', 'ota'].map((cat) => (
                    <button
                      key={`cat-${cat}`}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '999px',
                        border: '1px solid var(--border-subtle)',
                        background: categoryFilter === cat ? 'var(--accent-emerald-subtle)' : 'var(--bg-surface-secondary)',
                        color: categoryFilter === cat ? 'var(--accent-emerald)' : 'var(--text-muted)',
                        fontSize: '9.5px',
                        fontWeight: '800',
                        cursor: 'pointer',
                        textTransform: 'uppercase'
                      }}
                    >
                      {cat === 'all' ? 'Cat: Todas' : cat}
                    </button>
                  ))}
                </div>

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
                    onClick={() => shareOrExportDiagnosticReport(logs, { userEmail: currentUser?.email || 'anon' })}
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
                    <Download size={12} /> Exportar Forense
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

                {filteredLocalLogs.length === 0 ? (
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 4px' }}>
                    Sin eventos registrados para este filtro.
                  </div>
                ) : (
                  <div style={{ maxHeight: '210px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {filteredLocalLogs.slice(0, 40).map((item) => (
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
                            {new Date(item.timestamp).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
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
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: '700' }}>
                    Últimas sesiones en Firestore (`users/uid/diagnostics`)
                  </span>
                  <button
                    type="button"
                    onClick={loadRemoteSessions}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-surface-secondary)',
                      color: 'var(--text-main)',
                      fontSize: '10px',
                      fontWeight: '800',
                      cursor: 'pointer'
                    }}
                  >
                    {isLoadingCloud ? 'Cargando...' : 'Refrescar'}
                  </button>
                </div>

                {isLoadingCloud ? (
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 4px' }}>
                    Consultando sesiones en Firebase...
                  </div>
                ) : remoteSessions.length === 0 ? (
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 4px' }}>
                    Aún no hay sesiones de diagnóstico subidas a la nube.
                  </div>
                ) : (
                  <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {remoteSessions.map((sess) => (
                      <div
                        key={sess.id}
                        style={{
                          padding: '8px',
                          borderRadius: '8px',
                          background: 'var(--bg-surface-secondary)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '10.5px'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                          <strong style={{ color: 'var(--text-main)', fontSize: '10.5px' }}>
                            {sess.platform || 'web'} · {sess.sessionId || sess.id}
                          </strong>
                          <span style={{ fontSize: '9.5px', fontWeight: '800', color: (sess.errorCount || 0) > 0 ? 'var(--accent-red)' : 'var(--accent-emerald)' }}>
                            {sess.errorCount || 0} err / {sess.totalEntries || sess.entries?.length || 0} ev
                          </span>
                        </div>
                        <div className="font-mono-tech" style={{ fontSize: '9px', color: 'var(--text-muted)', marginBottom: '4px' }}>
                          {sess.updatedAt ? new Date(sess.updatedAt).toLocaleString('es-ES') : 'Sin fecha'}
                        </div>
                        {(sess.entries || []).slice(0, 3).map((ev, idx) => (
                          <div key={ev.id || idx} style={{ fontSize: '9.5px', color: 'var(--text-secondary)', marginTop: '2px', wordBreak: 'break-word' }}>
                            <strong style={{ color: ev.level === 'error' ? 'var(--accent-red)' : 'var(--text-muted)' }}>[{ev.source}]</strong> {ev.message}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
