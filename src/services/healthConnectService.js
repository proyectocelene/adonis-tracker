import { Capacitor, registerPlugin } from '@capacitor/core';
import { recordDiagnosticLog } from './diagnosticLogService.js';

const HealthConnectBridge = registerPlugin('HealthConnectBridge');
const AdonisWidget = registerPlugin('AdonisWidget');

export function isNativeAndroidPlatform() {
  try {
    return Boolean(
      Capacitor &&
      typeof Capacitor.isNativePlatform === 'function' &&
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android'
    );
  } catch {
    return false;
  }
}

export async function checkHealthConnectAvailability() {
  if (!isNativeAndroidPlatform()) {
    return { available: false, reason: 'not_android_native' };
  }
  try {
    return await HealthConnectBridge.checkAvailability();
  } catch (err) {
    return { available: false, error: err?.message };
  }
}

export async function getHealthConnectStatus() {
  if (!isNativeAndroidPlatform()) {
    return { available: false, grantedCount: 0, requiredCount: 7, allGranted: false, reason: 'not_android_native' };
  }
  try {
    return await HealthConnectBridge.getPermissionStatus();
  } catch (err) {
    return { available: false, grantedCount: 0, requiredCount: 7, allGranted: false, error: err?.message };
  }
}

export async function openHealthConnectSettings() {
  if (!isNativeAndroidPlatform()) {
    return { opened: false, reason: 'not_android_native' };
  }
  try {
    return await HealthConnectBridge.openHealthConnectSettings();
  } catch (err) {
    return { opened: false, error: err?.message };
  }
}

export async function requestHealthConnectPermissions() {
  if (!isNativeAndroidPlatform()) {
    return { granted: false, reason: 'not_android_native' };
  }
  try {
    const res = await HealthConnectBridge.requestHealthPermissions();
    recordDiagnosticLog({
      level: 'info',
      category: 'health_connect',
      source: 'health.connect',
      message: `Permisos Health Connect: ${res?.granted ? 'concedidos' : 'pendientes'}`,
      details: res
    });
    return res;
  } catch (err) {
    recordDiagnosticLog({
      level: 'error',
      category: 'health_connect',
      source: 'health.connect',
      message: 'Error solicitando permisos Health Connect',
      details: err?.message
    });
    return { granted: false, error: err?.message };
  }
}

export async function syncHealthConnectSummary(days = 14) {
  if (!isNativeAndroidPlatform()) {
    return { ok: false, reason: 'not_android_native' };
  }
  try {
    const perm = await requestHealthConnectPermissions();
    if (!perm?.granted) {
      return { ok: false, reason: perm?.reason || 'permissions_denied' };
    }
    const summary = await HealthConnectBridge.readRecentSummary({ days });
    recordDiagnosticLog({
      level: 'info',
      category: 'health_connect',
      source: 'health.connect',
      message: 'Resumen Health Connect sincronizado',
      details: summary
    });
    return { ok: true, data: summary };
  } catch (err) {
    recordDiagnosticLog({
      level: 'error',
      category: 'health_connect',
      source: 'health.connect',
      message: 'Error leyendo datos de Health Connect',
      details: err?.message
    });
    return { ok: false, error: err?.message || 'Error leyendo Health Connect' };
  }
}

export async function writeWorkoutToHealthConnect({ title, startTimeMs, endTimeMs }) {
  if (!isNativeAndroidPlatform()) return { saved: false, reason: 'not_android_native' };
  try {
    return await HealthConnectBridge.writeWorkoutSession({
      title: title || 'Adonis Tracker — Fuerza',
      startTimeMs,
      endTimeMs
    });
  } catch (err) {
    return { saved: false, error: err?.message };
  }
}

export async function updateNativeHomeWidget(payload) {
  if (!isNativeAndroidPlatform()) return;
  try {
    await AdonisWidget.updateSummary(payload);
  } catch {
    // Silencioso: nunca interrumpe la UI si el widget no está colocado
  }
}
