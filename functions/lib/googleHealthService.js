/**
 * Google Health API v4 (health.googleapis.com/v4) — Servicio Bidireccional
 * Documentación oficial:
 * - Scopes y degradación parcial: https://developers.google.com/health/scopes
 * - Especificaciones de tipos de datos: https://developers.google.com/health/migration/api-specifications
 * - DataPointsService: https://developers.google.com/health/reference/rpc/google.devicesandservices.health.v4
 */
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { resolveUid, sanitizeForFirestore } from './adonisCoachService.js';

export const GOOGLE_HEALTH_API_BASE = 'https://health.googleapis.com/v4';
export const GOOGLE_OAUTH_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';

export const GOOGLE_HEALTH_SCOPES = Object.freeze({
  ACTIVITY_READ: 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
  ACTIVITY_WRITE: 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.writeonly',
  METRICS_READ: 'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
  METRICS_WRITE: 'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.writeonly',
  SLEEP_READ: 'https://www.googleapis.com/auth/googlehealth.sleep.readonly'
});

export const ALL_REQUESTED_SCOPES = Object.values(GOOGLE_HEALTH_SCOPES);

function getDb() {
  if (getApps().length === 0) {
    initializeApp();
  }
  return getFirestore();
}

/**
 * Evalúa capacidades disponibles según los scopes otorgados (degradación parcial segura).
 */
export function evaluateScopeCapabilities(grantedScopes = []) {
  const set = new Set(Array.isArray(grantedScopes) ? grantedScopes : []);
  return {
    hasAnyScope: set.size > 0,
    canReadActivity: set.has(GOOGLE_HEALTH_SCOPES.ACTIVITY_READ),
    canWriteExercise: set.has(GOOGLE_HEALTH_SCOPES.ACTIVITY_WRITE),
    canReadMetrics: set.has(GOOGLE_HEALTH_SCOPES.METRICS_READ),
    canWriteBodyMetrics: set.has(GOOGLE_HEALTH_SCOPES.METRICS_WRITE),
    canReadSleep: set.has(GOOGLE_HEALTH_SCOPES.SLEEP_READ),
    missingScopes: ALL_REQUESTED_SCOPES.filter(s => !set.has(s))
  };
}

/**
 * Construye un DataPoint oficial de tipo `exercise` para Google Health API v4
 * a partir de una sesión de Adonis Tracker.
 */
export function buildExerciseDataPoint(session) {
  if (!session || !session.id) {
    throw new Error('Sesión inválida para exportar a Google Health.');
  }
  const dateStr = session.date || new Date().toISOString().slice(0, 10);
  const startIso = session.startTime || `${dateStr}T12:00:00.000Z`;
  const durationMinutes = Math.max(15, Math.min(240, parseInt(session.durationMinutes || session.elapsedMinutes || 60, 10) || 60));
  const startMs = new Date(startIso).getTime();
  const safeStartIso = isNaN(startMs) ? `${dateStr}T12:00:00.000Z` : new Date(startMs).toISOString();
  const safeEndIso = new Date((isNaN(startMs) ? Date.parse(`${dateStr}T12:00:00.000Z`) : startMs) + durationMinutes * 60000).toISOString();

  const isCardioOnly = Boolean(session.isCardioOnly);
  const exerciseType = isCardioOnly ? 'TREADMILL' : 'STRENGTH_TRAINING';
  const rawCalories = session.calories && typeof session.calories === 'object'
    ? (session.calories.totalKcal || session.calories.strengthKcal || 0)
    : session.calories;
  const caloriesKcal = Math.max(50, Math.round(parseFloat(rawCalories || session.smartwatchKcal || (durationMinutes * 5.5)) || 250));

  return {
    dataSource: 'adonis-tracker-pwa',
    interval: {
      startTime: safeStartIso,
      endTime: safeEndIso
    },
    exercise: {
      exerciseType,
      displayName: session.routineName || (isCardioOnly ? 'Cardio Zona 2 (Adonis)' : 'Hipertrofia Clínica (Adonis)'),
      metrics: {
        activeEnergyBurned: { kcal: caloriesKcal },
        ...(session.avgHr ? { averageHeartRateBpm: Math.round(Number(session.avgHr)) } : {})
      },
      notes: session.notes || `Volumen: ${session.volume || 0} lbs · Series: ${session.completedSets || 0}`
    }
  };
}

/**
 * Construye DataPoints de composición corporal (`weight` y opcionalmente `body-fat`).
 */
export function buildBodyMetricsDataPoints(metric = {}) {
  const weightKg = parseFloat(metric.weightKg || metric.weight);
  const timestamp = metric.timestamp || (metric.date ? `${metric.date}T08:00:00.000Z` : new Date().toISOString());
  const points = [];

  if (!isNaN(weightKg) && weightKg > 20 && weightKg < 300) {
    points.push({
      dataType: 'weight',
      payload: {
        dataSource: 'adonis-tracker-pwa',
        instant: { time: timestamp },
        weight: { grams: Math.round(weightKg * 1000) }
      }
    });
  }

  const bodyFatPct = parseFloat(metric.bodyFatPct);
  if (!isNaN(bodyFatPct) && bodyFatPct >= 3 && bodyFatPct <= 60) {
    points.push({
      dataType: 'body-fat',
      payload: {
        dataSource: 'adonis-tracker-pwa',
        instant: { time: timestamp },
        bodyFat: { percentage: Math.round(bodyFatPct * 10) / 10 }
      }
    });
  }

  return points;
}

export function buildOAuthConsentUrl({ state, redirectUri, scopes = ALL_REQUESTED_SCOPES }) {
  const clientId = process.env.GOOGLE_HEALTH_CLIENT_ID;
  if (!clientId) {
    throw new Error('Falta GOOGLE_HEALTH_CLIENT_ID en functions/.env para iniciar OAuth de Google Health.');
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    scope: scopes.join(' '),
    state
  });
  return `${GOOGLE_OAUTH_AUTH_URL}?${params.toString()}`;
}

export async function exchangeOAuthCode({ code, redirectUri }) {
  const clientId = process.env.GOOGLE_HEALTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_HEALTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Faltan GOOGLE_HEALTH_CLIENT_ID o GOOGLE_HEALTH_CLIENT_SECRET en functions/.env.');
  }

  const resp = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    })
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(`OAuth token exchange error: ${data.error_description || data.error || resp.status}`);
  }
  return data;
}

async function getValidAccessToken(db, uid) {
  const authRef = db.collection('users').doc(uid).collection('private').doc('google_health_auth');
  const snap = await authRef.get();
  if (!snap.exists) {
    return { connected: false, accessToken: null, capabilities: evaluateScopeCapabilities([]) };
  }
  const stored = snap.data() || {};
  const capabilities = evaluateScopeCapabilities(stored.grantedScopes || []);
  if (!capabilities.hasAnyScope) {
    return { connected: false, accessToken: null, capabilities };
  }

  const expiresAt = stored.expiresAtMs || 0;
  if (stored.accessToken && expiresAt > Date.now() + 60000) {
    return { connected: true, accessToken: stored.accessToken, capabilities };
  }

  if (!stored.refreshToken || !process.env.GOOGLE_HEALTH_CLIENT_ID || !process.env.GOOGLE_HEALTH_CLIENT_SECRET) {
    return { connected: Boolean(stored.accessToken), accessToken: stored.accessToken || null, capabilities };
  }

  const resp = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_HEALTH_CLIENT_ID,
      client_secret: process.env.GOOGLE_HEALTH_CLIENT_SECRET,
      refresh_token: stored.refreshToken,
      grant_type: 'refresh_token'
    })
  });
  const refreshed = await resp.json();
  if (!resp.ok) {
    return { connected: false, accessToken: null, capabilities, refreshError: refreshed.error || 'refresh_failed' };
  }

  const updatedScopes = refreshed.scope ? String(refreshed.scope).split(/\s+/).filter(Boolean) : (stored.grantedScopes || []);
  await authRef.set(
    sanitizeForFirestore({
      accessToken: refreshed.access_token,
      expiresAtMs: Date.now() + ((refreshed.expires_in || 3600) * 1000),
      grantedScopes: updatedScopes,
      updatedAt: new Date().toISOString()
    }),
    { merge: true }
  );

  return {
    connected: true,
    accessToken: refreshed.access_token,
    capabilities: evaluateScopeCapabilities(updatedScopes)
  };
}

export async function getGoogleHealthConnectionStatus(uid = null) {
  const db = getDb();
  const targetUid = await resolveUid(uid);
  const authSnap = await db.collection('users').doc(targetUid).collection('private').doc('google_health_auth').get();
  const configuredOAuth = Boolean(process.env.GOOGLE_HEALTH_CLIENT_ID && process.env.GOOGLE_HEALTH_CLIENT_SECRET);

  if (!authSnap.exists) {
    return {
      uid: targetUid,
      configuredOAuth,
      connected: false,
      capabilities: evaluateScopeCapabilities([])
    };
  }
  const data = authSnap.data() || {};
  const capabilities = evaluateScopeCapabilities(data.grantedScopes || []);
  return {
    uid: targetUid,
    configuredOAuth,
    connected: capabilities.hasAnyScope,
    updatedAt: data.updatedAt || null,
    capabilities
  };
}

export async function pushWorkoutToGoogleHealth({ uid = null, sessionId }) {
  if (!sessionId) throw new Error('sessionId es obligatorio.');
  const db = getDb();
  const targetUid = await resolveUid(uid);
  const sessionRef = db.collection('users').doc(targetUid).collection('history').doc(sessionId);
  const sesSnap = await sessionRef.get();
  if (!sesSnap.exists) throw new Error(`Sesión "${sessionId}" no encontrada.`);

  const session = { id: sesSnap.id, ...sesSnap.data() };
  if (session.googleHealthDataPointId) {
    return {
      success: true,
      alreadySynced: true,
      sessionId,
      googleHealthDataPointId: session.googleHealthDataPointId,
      syncedAt: session.googleHealthSyncedAt
    };
  }

  const tokenState = await getValidAccessToken(db, targetUid);
  if (!tokenState.connected || !tokenState.accessToken) {
    return { success: false, reason: 'google_health_not_connected', capabilities: tokenState.capabilities };
  }
  if (!tokenState.capabilities.canWriteExercise) {
    return {
      success: false,
      reason: 'missing_write_scope',
      missingScope: GOOGLE_HEALTH_SCOPES.ACTIVITY_WRITE,
      capabilities: tokenState.capabilities
    };
  }

  const payload = buildExerciseDataPoint(session);
  const resp = await fetch(`${GOOGLE_HEALTH_API_BASE}/users/me/dataTypes/exercise/dataPoints`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenState.accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  const body = await resp.json();
  if (!resp.ok) {
    throw new Error(`Google Health write error (${resp.status}): ${body?.error?.message || JSON.stringify(body)}`);
  }

  const nowIso = new Date().toISOString();
  const dpId = body?.name || body?.id || `gh_${sessionId}`;
  await sessionRef.set(
    sanitizeForFirestore({
      googleHealthDataPointId: dpId,
      googleHealthSyncedAt: nowIso,
      updatedAt: nowIso
    }),
    { merge: true }
  );

  return { success: true, alreadySynced: false, sessionId, googleHealthDataPointId: dpId, syncedAt: nowIso };
}

export async function getHealthRecoverySummary({ uid = null, days = 7 } = {}) {
  const db = getDb();
  const targetUid = await resolveUid(uid);
  const status = await getGoogleHealthConnectionStatus(targetUid);
  const healthSnap = await db.collection('users').doc(targetUid).collection('health').get();
  const entries = [];
  healthSnap.forEach(d => {
    entries.push({ date: d.id, ...d.data() });
  });
  entries.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  return {
    uid: targetUid,
    connection: status,
    daysCount: Math.min(days, entries.length),
    recentDays: entries.slice(0, Math.max(1, Math.min(30, days))),
    docsReference: 'https://developers.google.com/health'
  };
}
