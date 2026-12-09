import crypto from 'node:crypto';
import { onRequest } from 'firebase-functions/v2/https';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import {
  auditDb,
  getRoutine,
  getTodayWorkout,
  querySessions,
  getExerciseHistory,
  addWorkoutNote,
  updateSessionSafe,
  swapExerciseSafe,
  reorderDayExercisesSafe,
  modifyDayExercisesSafe,
  updateRoutineSafe,
  listMachineNotes,
  upsertMachineProfileSafe,
  createCloudBackup
} from './lib/adonisCoachService.js';

export const MCP_TOOLS = [
  {
    name: 'adonis_audit_db',
    description: 'Resumen y estado general de la base de datos de Adonis Tracker (sesiones activas, última fecha, claves y notas de máquinas pendientes).',
    inputSchema: { type: 'object', properties: { uid: { type: 'string' } } }
  },
  {
    name: 'adonis_get_routine',
    description: 'Obtiene la configuración de rutina activa: rutina personalizada, sustituciones, ejercicios agregados por día, orden de ejercicios y overrides semanales.',
    inputSchema: { type: 'object', properties: { uid: { type: 'string' } } }
  },
  {
    name: 'adonis_get_today_workout',
    description: 'Lee el entrenamiento activo de hoy (borrador en curso) y cualquier sesión ya guardada en esa fecha.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        dateKey: { type: 'string', description: 'Fecha YYYY-MM-DD (por defecto hoy)' }
      }
    }
  },
  {
    name: 'adonis_query_sessions',
    description: 'Consulta sesiones históricas filtrando por fecha, día (d1..d6) o nombre/código de ejercicio.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        fromDate: { type: 'string', description: 'YYYY-MM-DD' },
        toDate: { type: 'string', description: 'YYYY-MM-DD' },
        dayId: { type: 'string', description: 'Ej. d1, d2, d3, d4, d5, d6' },
        exerciseQuery: { type: 'string' },
        limit: { type: 'number' }
      }
    }
  },
  {
    name: 'adonis_get_exercise_history',
    description: 'Devuelve historial, series, peso máximo, volumen y 1RM estimado (Epley) de un ejercicio específico para analizar progresión.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        exerciseQuery: { type: 'string', description: 'Nombre parcial o completo del ejercicio' },
        unifiedCode: { type: 'string', description: 'Código canónico ej. [PECH-INC_PRESS-MANC_30]' },
        limit: { type: 'number' }
      }
    }
  },
  {
    name: 'adonis_add_workout_note',
    description: 'Guarda un comentario o nota sobre el ejercicio actual en el entrenamiento de hoy y opcionalmente lo encola como nota de máquina para organizar su perfil.',
    inputSchema: {
      type: 'object',
      required: ['exerciseId', 'noteText'],
      properties: {
        uid: { type: 'string' },
        dateKey: { type: 'string', description: 'YYYY-MM-DD (default hoy)' },
        exerciseId: { type: 'string', description: 'ID del slot ej. d1_e1, d2_e1, d3_e2' },
        exerciseName: { type: 'string' },
        unifiedCode: { type: 'string' },
        noteText: { type: 'string', description: 'Comentario o nota del usuario' },
        saveToMachineInbox: { type: 'boolean', description: 'True si describe una máquina (placas, piso, apoyo, tope)' },
        floor: { type: 'string', description: 'Planta Baja o Planta Alta' },
        machineCount: { type: 'string', description: 'única o múltiples' },
        availableWeights: { type: 'string', description: 'Lista de placas ej. "10, 30, 50, 70"' }
      }
    }
  },
  {
    name: 'adonis_update_session',
    description: 'Edita o anota una sesión histórica existente con { merge: true } y respaldo automático previo.',
    inputSchema: {
      type: 'object',
      required: ['sessionId', 'patch'],
      properties: {
        uid: { type: 'string' },
        sessionId: { type: 'string' },
        patch: { type: 'object' }
      }
    }
  },
  {
    name: 'adonis_swap_exercise',
    description: 'Sustituye un ejercicio en un día específico (o restaura el original) respetando unifiedCode.',
    inputSchema: {
      type: 'object',
      required: ['dayId', 'exerciseId'],
      properties: {
        uid: { type: 'string' },
        dayId: { type: 'string', description: 'd1..d6' },
        exerciseId: { type: 'string', description: 'Ej. d4_e1' },
        restoreOriginal: { type: 'boolean' },
        newExercise: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            unifiedCode: { type: 'string' },
            muscleGroup: { type: 'string' },
            sets: { type: 'number' },
            reps: { type: 'string' },
            restTime: { type: 'string' },
            biomechanics: { type: 'string' }
          }
        }
      }
    }
  },
  {
    name: 'adonis_reorder_day_exercises',
    description: 'Cambia el orden de los ejercicios de un día específico (d1..d6).',
    inputSchema: {
      type: 'object',
      required: ['dayId', 'orderedExerciseIds'],
      properties: {
        uid: { type: 'string' },
        dayId: { type: 'string' },
        orderedExerciseIds: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  {
    name: 'adonis_modify_day_exercises',
    description: 'Agrega o elimina un ejercicio personalizado en un día específico.',
    inputSchema: {
      type: 'object',
      required: ['dayId', 'action'],
      properties: {
        uid: { type: 'string' },
        dayId: { type: 'string' },
        action: { type: 'string', enum: ['add', 'remove'] },
        exerciseId: { type: 'string', description: 'Requerido para action="remove"' },
        exercise: { type: 'object', description: 'Objeto ejercicio (name, unifiedCode, sets, reps, muscleGroup) para action="add"' }
      }
    }
  },
  {
    name: 'adonis_update_routine',
    description: 'Actualiza la rutina completa personalizada o el split semanal override con respaldo automático previo.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        customRoutine: { type: 'array', items: { type: 'object' } },
        weekSplitOverride: { type: 'object' }
      }
    }
  },
  {
    name: 'adonis_list_machine_notes',
    description: 'Lista notas crudas de máquinas pendientes de organizar en coachv2_machine_inbox.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        includeProcessed: { type: 'boolean' }
      }
    }
  },
  {
    name: 'adonis_upsert_machine_profile',
    description: 'Crea o actualiza un perfil ultra-específico de máquina (placas exactas, tope máximo, piso, cantidad de máquinas, apoyo, asiento) y marca notas procesadas.',
    inputSchema: {
      type: 'object',
      required: ['unifiedCode', 'profileData'],
      properties: {
        uid: { type: 'string' },
        unifiedCode: { type: 'string' },
        profileData: { type: 'object' },
        markInboxNoteIds: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  {
    name: 'adonis_create_backup',
    description: 'Crea un respaldo completo del store en Firestore (users/{uid}/backups/).',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        label: { type: 'string' }
      }
    }
  }
];

export function verifyBearerToken(req, expectedToken) {
  if (!expectedToken) return false;
  const authHeader = String(req.headers?.authorization || '');
  const apiKeyHeader = String(req.headers?.['x-api-key'] || '');
  const queryToken = String(req.query?.token || '');

  let candidate = '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    candidate = authHeader.slice(7).trim();
  } else if (apiKeyHeader) {
    candidate = apiKeyHeader.trim();
  } else if (queryToken) {
    candidate = queryToken.trim();
  }

  if (!candidate) return false;
  const bufA = Buffer.from(candidate, 'utf8');
  const bufB = Buffer.from(expectedToken, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function buildMcpServer() {
  const server = new Server(
    { name: 'adonis-tracker-coach-mcp', version: '2.0.0' },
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
        case 'adonis_reorder_day_exercises':
          result = await reorderDayExercisesSafe(args);
          break;
        case 'adonis_modify_day_exercises':
          result = await modifyDayExercisesSafe(args);
          break;
        case 'adonis_update_routine':
          result = await updateRoutineSafe(args);
          break;
        case 'adonis_list_machine_notes':
          result = await listMachineNotes(args);
          break;
        case 'adonis_upsert_machine_profile':
          result = await upsertMachineProfileSafe(args);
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
    if (req.method === 'GET' && (req.path === '/health' || req.path === '/')) {
      res.status(200).json({ status: 'ok', service: 'adonis-tracker-coach-mcp', tools: MCP_TOOLS.length });
      return;
    }

    const expectedToken = process.env.ADONIS_MCP_TOKEN;
    if (!verifyBearerToken(req, expectedToken)) {
      res.status(401).json({ error: 'Unauthorized: Bearer token inválido o ausente.' });
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed. Usa POST para MCP Streamable HTTP.' });
      return;
    }

    const server = buildMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || 'Error interno en MCP server.' });
      }
    }
  }
);
