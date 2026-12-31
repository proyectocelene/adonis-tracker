import { getUnifiedCodeForExercise } from '@adonis/engine/utils/exerciseMatcher.js';

/**
 * Parsea una lista libre de pesos de placas (ej. "10, 30, 50, 70" o "10 30 50 70")
 * en un arreglo numérico único y ordenado ascendentemente.
 * @param {string|number[]} rawInput
 * @returns {number[]}
 */
export function parseAvailableWeightsInput(rawInput) {
  if (Array.isArray(rawInput)) {
    return Array.from(
      new Set(
        rawInput
          .map(v => parseFloat(v))
          .filter(n => !isNaN(n) && n > 0)
      )
    ).sort((a, b) => a - b);
  }
  if (typeof rawInput !== 'string' || !rawInput.trim()) return [];
  const matches = rawInput.match(/\d+(?:[.,]\d+)?/g) || [];
  return Array.from(
    new Set(
      matches
        .map(token => parseFloat(token.replace(',', '.')))
        .filter(n => !isNaN(n) && n > 0)
    )
  ).sort((a, b) => a - b);
}

/**
 * Formatea un arreglo de pesos disponibles en texto legible para inputs.
 * @param {number[]} weights
 * @returns {string}
 */
export function formatAvailableWeightsInput(weights) {
  if (!Array.isArray(weights) || weights.length === 0) return '';
  return weights.filter(n => !isNaN(parseFloat(n)) && parseFloat(n) > 0).join(', ');
}

/**
 * Infiere la torre completa de placas (hasta `totalPlates`) a partir de las primeras 2-4 placas.
 * Soporta torres no lineales: ej. "5, 25, 45" -> [5, 25, 45, 65, ...];
 * o "5, 15, 30, 45" -> [5, 15, 30, 45, 60, 75, ...].
 */
export function inferStackWeightsFromFirstPlates(rawInput, totalPlates = 18) {
  const seed = parseAvailableWeightsInput(rawInput);
  if (seed.length === 0) return [];
  if (seed.length === 1) {
    const first = seed[0];
    const step = first <= 5 ? 10 : first;
    return Array.from({ length: totalPlates }, (_, i) => Math.round((first + i * step) * 10) / 10);
  }
  const lastStep = seed[seed.length - 1] - seed[seed.length - 2];
  const safeStep = lastStep > 0 ? lastStep : 10;
  const out = [...seed];
  while (out.length < totalPlates) {
    const next = Math.round((out[out.length - 1] + safeStep) * 10) / 10;
    out.push(next);
  }
  return out;
}

/**
 * Construye una entrada estructurada para `coachv2_machine_inbox` lista para que la IA
 * la organice posteriormente en un perfil de máquina verificado.
 */
export function buildMachineInboxEntry({
  exercise = {},
  text = '',
  floor = '',
  machineCount = '',
  availableWeightsInput = '',
  dateKey = null
}) {
  const cleanText = String(text || '').trim();
  const parsedWeights = parseAvailableWeightsInput(availableWeightsInput);
  const resolvedCode = exercise?.unifiedCode || getUnifiedCodeForExercise(exercise)?.canonical || '';
  const nowIso = new Date().toISOString();
  const localDate = dateKey || nowIso.slice(0, 10);

  return {
    id: `mnote_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    date: localDate,
    createdAt: nowIso,
    exerciseId: exercise?.id || '',
    exerciseName: exercise?.name || 'Ejercicio',
    unifiedCode: resolvedCode,
    floor: String(floor || '').trim(),
    machineCount: String(machineCount || '').trim(),
    parsedWeights,
    text: cleanText,
    processedByAI: false
  };
}
