import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

import { PROTOCOL_VERSION } from '@adonis/engine/data/scientificProtocol.js'
import { installGlobalDiagnosticHandlers } from './services/diagnosticLogService.js'

installGlobalDiagnosticHandlers();

const isCapacitorNative = Boolean(
  typeof window !== 'undefined' &&
  window.Capacitor &&
  typeof window.Capacitor.isNativePlatform === 'function' &&
  window.Capacitor.isNativePlatform()
);

// En desarrollo o dentro de APK Capacitor nativo, desregistrar Service Workers para evitar cachés duplicadas
if ((import.meta.env.DEV || isCapacitorNative) && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    for (let reg of registrations) reg.unregister();
  }).catch(() => {});
}

// Gestión controlada de actualizaciones del Service Worker en PWA (sin recargar de golpe en medio de un entreno)
if (!isCapacitorNative && import.meta.env.PROD && 'serviceWorker' in navigator) {
  let userRequestedReload = false;
  let waitingWorker = null;

  const notifyUpdateReady = (worker) => {
    waitingWorker = worker;
    window.dispatchEvent(new CustomEvent('adonis_sw_update_available'));
  };

  window.__applyAdonisSwUpdate = () => {
    userRequestedReload = true;
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (userRequestedReload) {
      userRequestedReload = false;
      window.location.reload();
    }
  });

  try {
    const prevVer = localStorage.getItem('adonis_sw_build_ver');
    if (prevVer !== PROTOCOL_VERSION) {
      localStorage.setItem('adonis_sw_build_ver', PROTOCOL_VERSION);
    }
  } catch {}

  navigator.serviceWorker.getRegistrations().then(registrations => {
    for (let reg of registrations) {
      if (reg.waiting) {
        notifyUpdateReady(reg.waiting);
      }
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            notifyUpdateReady(installing);
          }
        });
      });
      reg.update().catch(() => {});
    }
  }).catch(() => {});
}

// Manejador global para recargas limpias automáticas ante nuevos despliegues de chunks
// (solo si hay conexión y con tope máximo de reintentos para evitar bucles en mala señal)
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    console.warn('Fallo cargando chunk en modo offline; se omite recarga automática.');
    return;
  }
  const MAX_PRELOAD_RELOADS = 2;
  const retries = parseInt(sessionStorage.getItem('adonis_vite_preload_retries') || '0', 10) || 0;
  if (retries >= MAX_PRELOAD_RELOADS) {
    console.warn('Límite de recargas por vite:preloadError alcanzado en esta sesión.');
    return;
  }
  console.warn('Vite detectó una nueva versión desplegada en el servidor. Recargando con la última versión...');
  const lastReload = sessionStorage.getItem('last_vite_preload_reload');
  const now = Date.now();
  if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
    sessionStorage.setItem('last_vite_preload_reload', String(now));
    sessionStorage.setItem('adonis_vite_preload_retries', String(retries + 1));
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then(registrations => {
        for (let reg of registrations) reg.update();
      });
    }
    window.location.reload();
  }
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
