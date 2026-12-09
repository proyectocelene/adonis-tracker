#!/usr/bin/env node
/**
 * Adonis Tracker — Servidor MCP Local (stdio) para Antigravity y Gemini CLI.
 * Permite auditar, respaldar, consultar, editar y sanitizar Firestore (`coachv2-app`)
 * respetando estrictamente las Reglas de Seguridad de Datos (auto-backup + { merge: true }).
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import {
  auditDatabase,
  createAutoBackup,
  querySessions,
  getExerciseHistoryAdmin,
  updateSessionSafe,
  listMachineNotes,
  upsertMachineProfileSafe,
  sanitizeDatabaseSafe
} from '../scripts/lib/adminFirestore.js';

const TOOLS = [
  {
    name: 'adonis_audit_db',
    description: 'Audita la base de datos Firestore de Adonis Tracker: sesiones activas, duplicados, sesiones sintéticas, claves legadas y notas de máquinas pendientes.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string', description: 'UID opcional del usuario (por defecto se resuelve automáticamente).' }
      }
    }
  },
  {
    name: 'adonis_backup_db',
    description: 'Genera un backup JSON completo y sanitizado (sin API keys) de Firestore en base de datos pruebas/.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string', description: 'UID opcional del usuario.' },
        prefix: { type: 'string', description: 'Prefijo opcional del archivo de backup.' }
      }
    }
  },
  {
    name: 'adonis_query_sessions',
    description: 'Consulta sesiones de entrenamiento filtrando por rango de fechas (YYYY-MM-DD), dayId o nombre/código de ejercicio.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        fromDate: { type: 'string', description: 'Fecha inicial YYYY-MM-DD' },
        toDate: { type: 'string', description: 'Fecha final YYYY-MM-DD' },
        dayId: { type: 'string', description: 'Ej. d1, d2, d3, d4, d5, d6' },
        exerciseQuery: { type: 'string', description: 'Texto parcial del nombre o código unificado del ejercicio' },
        limit: { type: 'number', description: 'Máximo de sesiones a devolver (default 20, max 100)' }
      }
    }
  },
  {
    name: 'adonis_get_exercise_history',
    description: 'Obtiene el historial biomecánico exacto de un ejercicio usando el motor oficial exerciseMatcher.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        exerciseName: { type: 'string', description: 'Nombre del ejercicio' },
        unifiedCode: { type: 'string', description: 'Código canónico ej. [PECH-INC_PRESS-MANC_30]' },
        matchFamily: { type: 'boolean', description: 'Si true incluye la familia biomecánica; por defecto false (estación exacta).' }
      }
    }
  },
  {
    name: 'adonis_update_session',
    description: 'Actualiza una sesión existente con { merge: true } generando primero un backup automático obligatorio.',
    inputSchema: {
      type: 'object',
      required: ['sessionId', 'patch'],
      properties: {
        uid: { type: 'string' },
        sessionId: { type: 'string', description: 'ID del documento en users/{uid}/history/{sessionId}' },
        patch: { type: 'object', description: 'Campos a fusionar con { merge: true } (ej. notas o correcciones de series)' }
      }
    }
  },
  {
    name: 'adonis_list_machine_notes',
    description: 'Lista notas crudas de máquinas guardadas en coachv2_machine_inbox y notas de máquina en sesiones recientes.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        includeProcessed: { type: 'boolean', description: 'Si true incluye notas ya procesadas por IA.' }
      }
    }
  },
  {
    name: 'adonis_upsert_machine_profile',
    description: 'Guarda o actualiza un perfil de máquina verificado (availableWeights, floor, maxWeight, machineCount, supportType) con backup previo obligatorio.',
    inputSchema: {
      type: 'object',
      required: ['unifiedCode', 'profileData'],
      properties: {
        uid: { type: 'string' },
        unifiedCode: { type: 'string', description: 'Código canónico de 3 segmentos ej. [ESPA-SEATED_ROW-GIRONDA_01]' },
        profileData: { type: 'object', description: 'Propiedades estructuradas del perfil de máquina' },
        markInboxNoteIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'IDs de notas de coachv2_machine_inbox que quedan procesadas por este perfil'
        }
      }
    }
  },
  {
    name: 'adonis_sanitize_db',
    description: 'Sanitiza sesiones sintéticas de prueba (soft-delete) con backup previo. Por defecto corre en dryRun=true.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        dryRun: { type: 'boolean', description: 'Por defecto true (simulación sin escribir). Pasar false solo para ejecutar.' },
        softDeleteSynthetic: { type: 'boolean', description: 'Marcar deletedAt en sesiones sintéticas de prueba.' }
      }
    }
  }
];

const server = new Server(
  { name: 'adonis-tracker-db', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;
  try {
    let result;
    switch (name) {
      case 'adonis_audit_db':
        result = await auditDatabase(args.uid);
        break;
      case 'adonis_backup_db':
        result = await createAutoBackup(args.uid, args.prefix || 'MANUAL_BACKUP_MCP');
        break;
      case 'adonis_query_sessions':
        result = await querySessions(args);
        break;
      case 'adonis_get_exercise_history':
        result = await getExerciseHistoryAdmin(args);
        break;
      case 'adonis_update_session':
        result = await updateSessionSafe(args);
        break;
      case 'adonis_list_machine_notes':
        result = await listMachineNotes(args);
        break;
      case 'adonis_upsert_machine_profile':
        result = await upsertMachineProfileSafe(args);
        break;
      case 'adonis_sanitize_db':
        result = await sanitizeDatabaseSafe({
          uid: args.uid,
          dryRun: args.dryRun !== false,
          softDeleteSynthetic: args.softDeleteSynthetic !== false
        });
        break;
      default:
        throw new Error(`Herramienta desconocida: ${name}`);
    }

    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
    };
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: `Error en ${name}: ${err?.message || String(err)}` }]
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[adonis-mcp-server] Fatal:', err);
  process.exit(1);
});
