import { onRequest } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { MCP_TOOLS, verifyBearerToken } from './lib/mcpDefinition.js';
import {
  auditDb,
  getRoutine,
  getTodayWorkout,
  querySessions,
  getExerciseHistory,
  addWorkoutNote,
  updateSessionSafe,
  swapExerciseSafe,
  addExerciseAlternativeSafe,
  reorderDayExercisesSafe,
  modifyDayExercisesSafe,
  updateRoutineSafe,
  getMachineProfiles,
  listMachineNotes,
  upsertMachineProfileSafe,
  getDayCoachBrief,
  getExerciseCoachPlan,
  getBodyGoalsAndNutrition,
  createCloudBackup,
  resolveUid,
  sanitizeForFirestore
} from './lib/adonisCoachService.js';
import {
  buildOAuthConsentUrl,
  exchangeOAuthCode,
  getHealthRecoverySummary,
  pushWorkoutToGoogleHealth
} from './lib/googleHealthService.js';
import {
  mergeSessionIntoExerciseStats,
  shouldAutoSyncSessionToGoogleHealth
} from './lib/exerciseStatsHelper.js';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

function buildMcpServer() {
  const server = new Server(
    { name: 'adonis-tracker-coach-mcp', version: '2.3.0' },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: MCP_TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args = {} } = request.params;
    try {
      let result;
      switch (name) {
        case 'adonis_audit_db':
          result = await auditDb(args.uid);
          break;
        case 'adonis_get_routine':
          result = await getRoutine(args.uid);
          break;
        case 'adonis_get_today_workout':
          result = await getTodayWorkout(args);
          break;
        case 'adonis_query_sessions':
          result = await querySessions(args);
          break;
        case 'adonis_get_exercise_history':
          result = await getExerciseHistory(args);
          break;
        case 'adonis_add_workout_note':
          result = await addWorkoutNote(args);
          break;
        case 'adonis_update_session':
          result = await updateSessionSafe(args);
          break;
        case 'adonis_swap_exercise':
          result = await swapExerciseSafe(args);
          break;
        case 'adonis_add_exercise_alternative':
          result = await addExerciseAlternativeSafe(args);
          break;
        case 'adonis_reorder_day_exercises':
          result = await reorderDayExercisesSafe(args);
          break;
        case 'adonis_modify_day_exercises':
          result = await modifyDayExercisesSafe(args);
          break;
        case 'adonis_update_routine':
          result = await updateRoutineSafe(args);
          break;
        case 'adonis_get_machine_profiles':
          result = await getMachineProfiles(args);
          break;
        case 'adonis_list_machine_notes':
          result = await listMachineNotes(args);
          break;
        case 'adonis_upsert_machine_profile':
          result = await upsertMachineProfileSafe(args);
          break;
        case 'adonis_get_day_coach_brief':
          result = await getDayCoachBrief(args);
          break;
        case 'adonis_get_exercise_plan':
          result = await getExerciseCoachPlan(args);
          break;
        case 'adonis_get_body_goals':
          result = await getBodyGoalsAndNutrition(args.uid);
          break;
        case 'adonis_get_health_recovery':
          result = await getHealthRecoverySummary(args);
          break;
        case 'adonis_sync_workout_to_google_health':
          result = await pushWorkoutToGoogleHealth(args);
          break;
        case 'adonis_create_backup':
          result = await createCloudBackup(args.uid, args.label || 'manual_mcp');
          break;
        default:
          throw new Error(`Herramienta desconocida: ${name}`);
      }
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Error en ${name}: ${err?.message || String(err)}` }]
      };
    }
  });

  return server;
}

const GOOGLE_HEALTH_REDIRECT_URI =
  process.env.GOOGLE_HEALTH_REDIRECT_URI ||
  'https://us-central1-coachv2-app.cloudfunctions.net/adonisMcp/google-health/callback';

export const adonisMcp = onRequest(
  {
    region: 'us-central1',
    memory: '512MiB',
    timeoutSeconds: 60,
    cors: true
  },
  async (req, res) => {
    const rpcMethod = req.body && typeof req.body === 'object' ? (req.body.method || 'unknown') : 'none';
    console.log(`[MCP_REQ] method=${req.method} path=${req.path} rpc=${rpcMethod} accept=${req.headers?.accept || ''}`);

    if (req.method === 'GET' && req.path === '/health') {
      res.status(200).json({ status: 'ok', service: 'adonis-tracker-coach-mcp', version: '2.3.0', tools: MCP_TOOLS.length });
      return;
    }

    if (req.method === 'GET' && req.path === '/google-health/callback') {
      try {
        const { code, state } = req.query;
        if (!code || !state) {
          res.status(400).send('Faltan parámetros OAuth (code/state).');
          return;
        }
        const tokens = await exchangeOAuthCode({ code: String(code), redirectUri: GOOGLE_HEALTH_REDIRECT_URI });
        if (getApps().length === 0) initializeApp();
        const db = getFirestore();
        const targetUid = await resolveUid(String(state));
        const grantedScopes = tokens.scope ? String(tokens.scope).split(/\s+/).filter(Boolean) : [];
        await db.collection('users').doc(targetUid).collection('private').doc('google_health_auth').set(
          sanitizeForFirestore({
            accessToken: tokens.access_token,
            ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
            expiresAtMs: Date.now() + ((tokens.expires_in || 3600) * 1000),
            grantedScopes,
            updatedAt: new Date().toISOString()
          }),
          { merge: true }
        );
        res.status(200).send('<h2>✅ Google Health conectado con Adonis Tracker</h2><p>Ya puedes cerrar esta ventana y volver a la PWA.</p>');
      } catch (err) {
        res.status(500).send(`Error vinculando Google Health: ${err?.message || err}`);
      }
      return;
    }

    const expectedToken = process.env.ADONIS_MCP_TOKEN;
    if (!verifyBearerToken(req, expectedToken)) {
      res.status(401).json({ error: 'Unauthorized: Bearer token inválido o ausente.' });
      return;
    }

    if (req.method === 'GET' && req.path === '/google-health/auth') {
      try {
        const uid = await resolveUid(req.query?.uid ? String(req.query.uid) : null);
        const url = buildOAuthConsentUrl({ state: uid, redirectUri: GOOGLE_HEALTH_REDIRECT_URI });
        res.redirect(302, url);
      } catch (err) {
        res.status(400).json({ error: err?.message || 'OAuth no configurado.' });
      }
      return;
    }

    // Según la especificación MCP Streamable HTTP, servidores stateless sin SSE en GET deben responder 405
    if (req.method === 'GET') {
      res.set('Allow', 'POST, DELETE, OPTIONS');
      res.status(405).json({ error: 'Method Not Allowed: este servidor MCP stateless opera vía POST.' });
      return;
    }

    if (req.method === 'DELETE') {
      res.status(204).end();
      return;
    }

    if (req.method !== 'POST') {
      res.set('Allow', 'POST, DELETE, OPTIONS');
      res.status(405).json({ error: 'Method not allowed. Usa POST para MCP Streamable HTTP.' });
      return;
    }

    const server = buildMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('[MCP_ERR]', err?.message || err);
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || 'Error interno en MCP server.' });
      }
    }
  }
);

/**
 * Trigger Firestore v2 (Fase 6A):
 * Cada vez que se archiva o actualiza una sesión en `users/{userId}/history/{sessionId}`:
 * 1. Actualiza el documento de pre-agregación `coachv2_exercise_stats` (PRs, 1RM, últimas cargas).
 * 2. Sincroniza automáticamente el entrenamiento con Google Health API v4 (idempotente).
 */
export const onHistorySessionArchived = onDocumentWritten(
  {
    document: 'users/{userId}/history/{sessionId}',
    region: 'us-central1'
  },
  async (event) => {
    const afterSnap = event.data?.after;
    if (!afterSnap || !afterSnap.exists) return;

    const { userId, sessionId } = event.params;
    const session = { id: sessionId, ...afterSnap.data() };

    if (session.deletedAt || session.isRestDay || session.isMissedDay || session.isCompleted === false) {
      return;
    }

    const adminApp = getApps().some((a) => a.name === '[DEFAULT]') ? getApp() : initializeApp();
    const db = getFirestore(adminApp);

    // 1. Pre-aggregation en `coachv2_exercise_stats`
    try {
      const statsRef = db.collection('users').doc(userId).collection('store').doc('coachv2_exercise_stats');
      const statsSnap = await statsRef.get();
      const prevStats = statsSnap.exists ? (statsSnap.data()?.value || {}) : {};
      const nextStats = mergeSessionIntoExerciseStats(prevStats, session);
      await statsRef.set(
        sanitizeForFirestore({
          value: nextStats,
          updatedAt: new Date().toISOString(),
          __cleared: false
        }),
        { merge: true }
      );
    } catch (err) {
      console.warn('[onHistorySessionArchived] Error actualizando coachv2_exercise_stats:', err?.message || err);
    }

    // 2. Auto-sync idempotente a Google Health
    if (shouldAutoSyncSessionToGoogleHealth(session)) {
      try {
        await pushWorkoutToGoogleHealth({ uid: userId, sessionId });
      } catch (err) {
        console.warn('[onHistorySessionArchived] Aviso auto-sync Google Health:', err?.message || err);
      }
    }
  }
);
