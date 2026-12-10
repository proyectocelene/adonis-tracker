import crypto from 'node:crypto';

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
    name: 'adonis_add_exercise_alternative',
    description: 'Agrega un ejercicio nuevo como alternativa equivalente para un ejercicio existente (aparece en tiempo real en el menú 🔄 Cambiar de la PWA).',
    inputSchema: {
      type: 'object',
      required: ['targetKey', 'alternative'],
      properties: {
        uid: { type: 'string' },
        targetKey: { type: 'string', description: 'unifiedCode del ejercicio objetivo (ej. [ESPA-SEATED_ROW-GIRONDA_01]) o su id (ej. d3_e2)' },
        alternative: {
          type: 'object',
          required: ['name'],
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            unifiedCode: { type: 'string', description: 'Código canónico [GRUPO-MAQUINA-ESPEC] de la nueva alternativa' },
            desc: { type: 'string', description: 'Descripción biomecánica o ubicación de la máquina' },
            equipment: { type: 'string' },
            muscleGroup: { type: 'string' },
            defaultSets: { type: 'number' },
            defaultReps: { type: 'string' },
            defaultRest: { type: 'string' },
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
    name: 'adonis_get_machine_profiles',
    description: 'Lee todos los perfiles de máquinas guardados (configs activas y multi-perfiles) o filtra por unifiedCode.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        unifiedCode: { type: 'string', description: 'Opcional: filtrar por un código canónico específico' }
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
    description: 'Crea o actualiza un perfil ultra-específico de máquina (ej. desde comentario o foto del usuario) y se refleja en tiempo real en la PWA. Acepta unifiedCode o exerciseName, soporta múltiples estaciones por piso (Planta Baja / Planta Alta) e infiere torres completas desde firstPlates (ej. "5, 15, 30, 45").',
    inputSchema: {
      type: 'object',
      required: ['profileData'],
      properties: {
        uid: { type: 'string' },
        unifiedCode: { type: 'string', description: 'Código canónico ej. [PECH-CHEST_PRESS-CONV_01] (opcional si pasas exerciseName)' },
        exerciseName: { type: 'string', description: 'Nombre del ejercicio en lenguaje natural para resolver unifiedCode automáticamente' },
        profileData: {
          type: 'object',
          description: 'floor, station, type (stack|plates|dumbbells), firstPlates (ej. [10,20,30,40]), availableWeights, microWeight, maxWeight, seat, backrest, notch, notes, isDefault'
        },
        markInboxNoteIds: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  {
    name: 'adonis_get_day_coach_brief',
    description: 'Genera el brief clínico completo del día usando los motores exactos de la PWA: lista de ejercicios efectiva (con swaps/orden), máquinas (placas exactas, availableWeights, availablePlates), calentamientos C1/C2 y metas serie por serie (perSetTargets). Usa EXCLUSIVAMENTE esos pesos reales; nunca inventes cargas.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        dayId: { type: 'string', description: 'Opcional: d1..d7 (si se omite usa el día correspondiente a dateKey/hoy)' },
        dateKey: { type: 'string', description: 'Opcional: YYYY-MM-DD' }
      }
    }
  },
  {
    name: 'adonis_get_exercise_plan',
    description: 'Ejecuta el pipeline científico exacto de SetLogger.jsx para un ejercicio: máquina efectiva (placas exactas, availableWeights, availablePlates, maxWeight), C1/C2 de calentamiento, análisis de progresión, perSetTargets y mejor e1RM. Usa EXCLUSIVAMENTE esos pesos reales; nunca inventes cargas.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        exerciseQuery: { type: 'string', description: 'Nombre del ejercicio (ej. Hack Squat, Dumbbell Incline)' },
        unifiedCode: { type: 'string', description: 'Código canónico opcional [GRUPO-MAQUINA-ESPEC]' },
        dayId: { type: 'string', description: 'Opcional si buscas por slot (d1..d6)' },
        exerciseId: { type: 'string', description: 'Opcional ej. d2_e1' },
        dateKey: { type: 'string', description: 'Opcional YYYY-MM-DD' }
      }
    }
  },
  {
    name: 'adonis_get_body_goals',
    description: 'Calcula metas de recomposición corporal, peso ideal (66.5 kg / 12%), semanas proyectadas, calorías/macros Bartolo v4.5.1 (piso BMR, TDEE, proteína) y nivel Adonis.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' }
      }
    }
  },
  {
    name: 'adonis_get_health_recovery',
    description: 'Consulta métricas de recuperación de Google Health (sueño, FC en reposo, HRV, pasos, calorías activas) y estado de conexión OAuth.',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'string' },
        days: { type: 'number', description: 'Cantidad de días recientes a consultar (default 7, max 30)' }
      }
    }
  },
  {
    name: 'adonis_sync_workout_to_google_health',
    description: 'Exporta una sesión de Adonis Tracker hacia Google Health API v4 (tipo exercise) de forma idempotente sin duplicados.',
    inputSchema: {
      type: 'object',
      required: ['sessionId'],
      properties: {
        uid: { type: 'string' },
        sessionId: { type: 'string', description: 'ID de la sesión en users/{uid}/history/{sessionId}' }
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
