import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

import { PROTOCOL_VERSION } from './data/scientificProtocol.js'
import { installGlobalDiagnosticHandlers } from './services/diagnosticLogService.js'

installGlobalDiagnosticHandlers();

// En desarrollo, desregistrar Service Workers anteriores para evitar bucles de caché
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    for (let reg of registrations) reg.unregister();
  });
}

// Escuchar cambios de controlador y forzar actualización de Service Worker en producción al subir versión
if ('serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });

  if (import.meta.env.PROD) {
    try {
      const prevVer = localStorage.getItem('adonis_sw_build_ver');
      if (prevVer !== PROTOCOL_VERSION) {
        localStorage.setItem('adonis_sw_build_ver', PROTOCOL_VERSION);
      }
    } catch {}
    navigator.serviceWorker.getRegistrations().then(registrations => {
      for (let reg of registrations) {
        reg.update().catch(() => {});
      }
    }).catch(() => {});
  }
}

// Manejador global para recargas limpias automáticas ante nuevos despliegues de chunks
window.addEventListener('vite:preloadError', (event) => {
  console.warn('Vite detectó una nueva versión desplegada en el servidor. Recargando con la última versión...');
  event.preventDefault();
  const lastReload = sessionStorage.getItem('last_vite_preload_reload');
  const now = Date.now();
  if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
    sessionStorage.setItem('last_vite_preload_reload', String(now));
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
