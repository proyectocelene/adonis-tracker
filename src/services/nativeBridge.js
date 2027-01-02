import { Capacitor, registerPlugin } from '@capacitor/core';
import { recordDiagnosticLog, syncDiagnosticSessionToCloud } from './diagnosticLogService.js';
import { flushAllSyncedStores } from '../hooks/useSyncedStore.js';
import { initOtaUpdater, checkOtaUpdates, compareSemver } from './otaUpdater.js';

const SystemTimer = registerPlugin('SystemTimer');

const REST_NOTIFICATION_ID = 42001;
let webWakeLock = null;
let nativeLifecycleInitialized = false;

export function isNativePlatform() {
  try {
    return Boolean(Capacitor && typeof Capacitor.isNativePlatform === 'function' && Capacitor.isNativePlatform());
  } catch {
    return false;
  }
}

export async function keepScreenAwake() {
  try {
    if (isNativePlatform()) {
      const { KeepAwake } = await import('@capacitor-community/keep-awake');
      await KeepAwake.keepAwake();
      return true;
    }
    if (typeof navigator !== 'undefined' && navigator.wakeLock?.request) {
      webWakeLock = await navigator.wakeLock.request('screen');
      return true;
    }
  } catch {
    // Silencioso si el dispositivo bloquea wake lock
  }
  return false;
}

export async function allowScreenSleep() {
  try {
    if (isNativePlatform()) {
      const { KeepAwake } = await import('@capacitor-community/keep-awake');
      await KeepAwake.allowSleep();
      return true;
    }
    if (webWakeLock) {
      await webWakeLock.release();
      webWakeLock = null;
      return true;
    }
  } catch {
    // Ignorar error de liberación
  }
  return false;
}

export async function triggerNativeHaptics(type = 'success') {
  try {
    if (isNativePlatform()) {
      const { Haptics, NotificationType, ImpactStyle } = await import('@capacitor/haptics');
      if (type === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (type === 'warning') {
        await Haptics.notification({ type: NotificationType.Warning });
      } else {
        await Haptics.impact({ style: ImpactStyle.Medium });
      }
      return true;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(type === 'success' ? [200, 100, 200] : [50]);
      return true;
    }
  } catch {
    // Ignorar si no hay soporte háptico
  }
  return false;
}

export async function startNativeSystemTimer(seconds, exerciseName = '') {
  if (!isNativePlatform()) return { started: false, reason: 'web' };
  try {
    const safeSeconds = Math.max(1, Math.round(Number(seconds) || 90));
    const message = exerciseName ? `Descanso · ${exerciseName}` : 'Descanso Adonis';
    const res = await SystemTimer.startTimer({
      seconds: safeSeconds,
      message
    });
    const started = Boolean(res?.started);
    recordDiagnosticLog({
      level: started ? 'info' : 'warn',
      category: 'timer',
      source: 'native.system_timer',
      message: started
        ? `RestTimerService iniciado (${safeSeconds}s · ${message})`
        : `RestTimerService falló (${res?.reason || 'unknown'}); usando fallback LocalNotifications`,
      localOnly: started
    });
    return { started, reason: res?.reason || null };
  } catch (err) {
    recordDiagnosticLog({
      level: 'warn',
      category: 'timer',
      source: 'native.system_timer',
      message: 'No se pudo iniciar RestTimerService nativo',
      details: err?.message
    });
    return { started: false, reason: err?.message || 'error' };
  }
}

export async function addNativeSystemTimerSeconds(delta = 30) {
  if (!isNativePlatform()) return false;
  try {
    const res = await SystemTimer.addSeconds({ delta: Math.round(Number(delta) || 0) });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function stopNativeSystemTimer() {
  if (!isNativePlatform()) return false;
  try {
    const res = await SystemTimer.stopTimer();
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export function subscribeNativeTimerState(callback) {
  if (!isNativePlatform() || typeof callback !== 'function') return () => {};
  let handle = null;
  let disposed = false;
  Promise.resolve(SystemTimer.addListener('timerStateChanged', (payload) => {
    if (!disposed) callback(payload);
  })).then((h) => {
    if (disposed) {
      h?.remove?.();
    } else {
      handle = h;
    }
  }).catch(() => {});

  return () => {
    disposed = true;
    handle?.remove?.();
  };
}

export async function scheduleRestNotification(endTimeMs, exerciseName = '') {
  if (!isNativePlatform() || !endTimeMs) return false;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return false;
    }

    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] }).catch(() => {});

    const fireAt = new Date(Math.max(Date.now() + 1000, endTimeMs));
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_NOTIFICATION_ID,
          title: '⏱️ Descanso completado',
          body: exerciseName
            ? `Listo para tu siguiente serie de ${exerciseName}`
            : 'Listo para tu siguiente serie en Adonis Tracker',
          schedule: { at: fireAt, allowWhileIdle: true },
          sound: undefined,
          extra: { type: 'rest_timer_complete' }
        }
      ]
    });
    return true;
  } catch (err) {
    recordDiagnosticLog({
      level: 'warn',
      source: 'native.notif',
      message: 'No se pudo programar notificación local de descanso',
      details: err?.message
    });
    return false;
  }
}

export async function cancelRestNotification() {
  if (!isNativePlatform()) return false;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] });
    return true;
  } catch {
    return false;
  }
}

export async function nativeSignInWithGoogleIdToken() {
  if (!isNativePlatform()) return null;
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
  const result = await FirebaseAuthentication.signInWithGoogle();
  return result?.credential?.idToken || null;
}

export async function nativeSignOut() {
  if (!isNativePlatform()) return;
  try {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    await FirebaseAuthentication.signOut();
  } catch {
    // Continuar con signOut web
  }
}

export async function initNativeLifecycle() {
  if (nativeLifecycleInitialized || !isNativePlatform()) return;
  nativeLifecycleInitialized = true;

  // Confirmar arranque sano OTA (notifyAppReady) y buscar updates en segundo plano
  initOtaUpdater().catch(() => {});

  try {
    const { App } = await import('@capacitor/app');

    // Respaldo OTA para APKs Android < 1.0.3 que aún no aplican WindowInsets nativos en MainActivity
    if (Capacitor.getPlatform?.() === 'android' && typeof document !== 'undefined') {
      App.getInfo().then((info) => {
        const nativeVer = info?.version || '1.0.0';
        if (compareSemver(nativeVer, '1.0.3') < 0) {
          document.documentElement.style.setProperty('--native-safe-top', '38px');
        } else {
          document.documentElement.style.setProperty('--native-safe-top', '0px');
        }
      }).catch(() => {});
    }

    App.addListener('appStateChange', ({ isActive }) => {
      recordDiagnosticLog({
        level: 'info',
        source: 'capacitor.lifecycle',
        message: isActive ? 'App en primer plano (active)' : 'App en segundo plano (background)'
      });
      if (isActive) {
        checkOtaUpdates({ force: false }).catch(() => {});
      } else {
        flushAllSyncedStores();
        syncDiagnosticSessionToCloud({ force: true }).catch(() => {});
      }
    });

    App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else {
        App.minimizeApp().catch(() => {});
      }
    });
  } catch (err) {
    recordDiagnosticLog({
      level: 'warn',
      source: 'capacitor.lifecycle',
      message: 'Error inicializando listeners nativos de Capacitor',
      details: err?.message
    });
  }
}
