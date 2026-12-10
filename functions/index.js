import { onRequest } from 'firebase-functions/v2/https';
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
  createCloudBackup
} from './lib/adonisCoachService.js';

function buildMcpServer() {
  const server = new Server(
    { name: 'adonis-tracker-coach-mcp', version: '2.2.0' },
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
      res.status(200).json({ status: 'ok', service: 'adonis-tracker-coach-mcp', version: '2.2.0', tools: MCP_TOOLS.length });
      return;
    }

    const expectedToken = process.env.ADONIS_MCP_TOKEN;
    if (!verifyBearerToken(req, expectedToken)) {
      res.status(401).json({ error: 'Unauthorized: Bearer token inválido o ausente.' });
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
