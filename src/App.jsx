import React, { useEffect, useState, lazy, Suspense } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import BottomNav from './components/BottomNav';
import { ModalProvider, PwaInstallBanner, useModal } from './components/common/UIComponents';
import OtaUpdateBanner from './components/common/OtaUpdateBanner';
import { ErrorBoundary } from './components/common/ErrorBoundary';

import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { GlobalTimerProvider } from './contexts/GlobalTimerContext';
import { ThemeProvider } from './contexts/ThemeContext';
import LoginScreen from './components/LoginScreen';
import { setDiagnosticUser, recordDiagnosticLog } from './services/diagnosticLogService';
import { initNativeLifecycle } from './services/nativeBridge';

import WorkoutDay from './components/WorkoutDay';

function lazyWithRetry(factory) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (error) {
      console.warn('Error al cargar módulo dinámico (posible nueva versión desplegada):', error);
      const isChunkError = error && (
        (error.message && (
          error.message.includes('Failed to fetch dynamically imported module') ||
          error.message.includes('Loading chunk') ||
          error.message.includes('preload')
        )) ||
        error.name === 'ChunkLoadError'
      );

      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const hasRefreshed = sessionStorage.getItem('chunk_retry_' + factory.toString());
      if (isChunkError && !hasRefreshed && !isOffline) {
        sessionStorage.setItem('chunk_retry_' + factory.toString(), 'true');
        if ('serviceWorker' in navigator) {
          try {
            const regs = await navigator.serviceWorker.getRegistrations();
            for (let r of regs) await r.update();
          } catch {}
        }
        window.location.reload();
        return new Promise(() => {});
      }
      sessionStorage.removeItem('chunk_retry_' + factory.toString());
      throw error;
    }
  });
}

const HistoryView = lazyWithRetry(() => import('./components/HistoryView'));
const BodyWeightView = lazyWithRetry(() => import('./components/BodyWeightView'));

function PageLoader() {
  return (
    <div style={{
      minHeight: '60dvh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '12px',
      color: '#0066ff'
    }}>
      <Loader2 size={32} style={{ animation: 'spin 1s linear infinite' }} />
      <span style={{ fontSize: '13px', fontWeight: '700', color: '#64748b' }}>Cargando rutina...</span>
    </div>
  );
}

function AppContent() {
  const { currentUser } = useAuth();
  const { showAlert } = useModal();
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);

  // Vincular usuario autenticado con telemetría remota en Firestore e iniciar listeners nativos Capacitor
  useEffect(() => {
    setDiagnosticUser(currentUser);
  }, [currentUser]);

  useEffect(() => {
    initNativeLifecycle();
  }, []);

  // Mostrar aviso discreto si hay una nueva versión del Service Worker (sin recargar en mitad del entreno)
  useEffect(() => {
    const handleSwUpdate = () => {
      setSwUpdateAvailable(true);
      recordDiagnosticLog({
        level: 'info',
        source: 'sw.update',
        message: 'Nueva versión PWA disponible esperando confirmación del usuario'
      });
    };
    window.addEventListener('adonis_sw_update_available', handleSwUpdate);
    return () => window.removeEventListener('adonis_sw_update_available', handleSwUpdate);
  }, []);

  // Escuchar alertas del Guardián de Datos (bloqueo preventivo de caídas masivas)
  useEffect(() => {
    function handleGuardianBlocked(e) {
      const { datasetKey, prevCount, newCount, reason } = e?.detail || {};
      console.error(`[DataGuardian] 🛑 Escritura bloqueada en "${datasetKey}": ${reason} (${prevCount} ➔ ${newCount} elementos).`);
      if (showAlert) {
        showAlert({
          title: "Protección de Datos Activada",
          message: `El Guardián de Adonis bloqueó un intento anómalo de reducir tus datos en "${datasetKey}" (${prevCount} ➔ ${newCount} elementos). Tus datos existentes han sido preservados intactos.`,
          variant: "danger",
          buttonText: "Entendido"
        });
      }
    }

    window.addEventListener('adonis_guardian_blocked', handleGuardianBlocked);
    return () => window.removeEventListener('adonis_guardian_blocked', handleGuardianBlocked);
  }, [showAlert]);

  // Migración y Sincronización Centralizada en Segundo Plano (Fase 2: users/{uid}/meta/migrations)
  // Se ejecuta en segundo plano sin bloquear el arranque de la app a 0ms con persistentLocalCache
  useEffect(() => {
    if (!currentUser) return;

    import('./services/migrationService').then(({ runV2FirestoreMigration }) => {
      runV2FirestoreMigration(currentUser).catch(err => {
        console.warn("[App] Aviso durante migración v2 en segundo plano:", err);
      });
    }).catch(() => {});
  }, [currentUser]);

  // Garantizar persistencia de almacenamiento contra desalojos del navegador
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().then(persisted => {
        if (persisted) {
          console.log("🔒 [Storage] Persistencia de almacenamiento concedida por el navegador.");
        }
      }).catch(e => console.warn("[Storage] Error solicitando persistencia:", e));
    }
  }, []);

  if (!currentUser) {
    return <LoginScreen />;
  }

  return (
    <Router>
      <div style={{ maxWidth: '640px', margin: '0 auto', padding: '0 4px' }}>
        <OtaUpdateBanner />
        {swUpdateAvailable && (
          <div style={{
            margin: '8px 8px 4px 8px',
            padding: '8px 12px',
            borderRadius: '12px',
            background: 'var(--accent-blue-light)',
            border: '1px solid var(--accent-blue)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '11.5px',
            fontWeight: '800',
            color: 'var(--accent-blue)'
          }}>
            <span>🚀 Nueva versión de Adonis lista</span>
            <button
              type="button"
              data-telemetry="sw-apply-update"
              onClick={() => {
                if (typeof window.__applyAdonisSwUpdate === 'function') {
                  window.__applyAdonisSwUpdate();
                } else {
                  window.location.reload();
                }
              }}
              style={{
                padding: '5px 10px',
                borderRadius: '8px',
                border: 'none',
                background: 'var(--accent-blue)',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: '900',
                cursor: 'pointer'
              }}
            >
              Actualizar
            </button>
          </div>
        )}
        <PwaInstallBanner />
      </div>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<WorkoutDay />} />
          <Route path="/history" element={<HistoryView />} />
          <Route path="/weight" element={<BodyWeightView />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <BottomNav />
    </Router>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <GlobalTimerProvider>
            <ModalProvider>
              <AppContent />
            </ModalProvider>
          </GlobalTimerProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
