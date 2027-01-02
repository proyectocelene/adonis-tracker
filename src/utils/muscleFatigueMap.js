import { getExercisesFromSession } from '@adonis/engine/utils/exerciseMatcher.js';

const MUSCLE_SPANISH_LABELS = {
  chest: 'Pecho',
  'upper-back': 'Espalda Alta / Dorsal',
  'lower-back': 'Espalda Baja',
  trapezius: 'Trapecio',
  'front-deltoids': 'Hombro Frontal / Lateral',
  'back-deltoids': 'Deltoides Posterior',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearm: 'Antebrazos',
  quadriceps: 'Cuádriceps',
  hamstring: 'Isquiotibiales',
  gluteal: 'Glúteos',
  adductor: 'Aductores',
  abductors: 'Abductores',
  calves: 'Pantorrillas',
  abs: 'Abdomen / Core',
  obliques: 'Oblicuos'
};

/**
 * Mapea los textos de muscleGroup de Adonis Tracker a los slugs anatómicos de `react-body-highlighter`.
 */
export function mapMuscleGroupToSlugs(muscleGroupText = '') {
  const norm = String(muscleGroupText || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const slugs = new Set();
  if (/pecho|pectoral|chest/.test(norm)) slugs.add('chest');
  if (/espalda|dorsal|jalon|remo|back|lat/.test(norm)) slugs.add('upper-back');
  if (/lumbar|espalda baja|erector|lower back/.test(norm)) slugs.add('lower-back');
  if (/trapecio|trap/.test(norm)) slugs.add('trapezius');
  if (/deltoide.*post|posterior|rear/.test(norm)) {
    slugs.add('back-deltoids');
  } else if (/hombro|deltoide|lateral|press militar|shoulder/.test(norm)) {
    slugs.add('front-deltoids');
    slugs.add('back-deltoids');
  }
  if (/bicep|braquial/.test(norm)) slugs.add('biceps');
  if (/tricep/.test(norm)) slugs.add('triceps');
  if (/antebrazo|forearm/.test(norm)) slugs.add('forearm');
  if (/cuadricep|quad|pierna anterior/.test(norm)) slugs.add('quadriceps');
  if (/isquio|femoral|hamstring|cadena posterior/.test(norm)) slugs.add('hamstring');
  if (/gluteo|glute|cadera/.test(norm)) slugs.add('gluteal');
  if (/aductor|adductor/.test(norm)) slugs.add('adductor');
  if (/abductor/.test(norm)) slugs.add('abductors');
  if (/pantorrilla|gemelo|soleo|calf|calves/.test(norm)) slugs.add('calves');
  if (/abdomen|core|plancha|crunch|abs/.test(norm)) {
    slugs.add('abs');
    slugs.add('obliques');
  }
  if (/oblicuo/.test(norm)) slugs.add('obliques');

  return [...slugs];
}

export function getMuscleLabel(slug) {
  return MUSCLE_SPANISH_LABELS[slug] || slug;
}

export function classifyMuscleFatigue(setsCount = 0) {
  if (setsCount >= 17) {
    return { tier: 'fatigued', frequency: 3, label: 'Volumen alto / Fatigado', color: '#ffb300' };
  }
  if (setsCount >= 10) {
    return { tier: 'optimal', frequency: 2, label: 'Zona óptima hipertrofia', color: '#00e676' };
  }
  if (setsCount >= 1) {
    return { tier: 'active', frequency: 1, label: 'Activo / En progreso', color: '#38bdf8' };
  }
  return { tier: 'fresh', frequency: 0, label: 'Fresco (0 series en 7d)', color: '#64748b' };
}

/**
 * Calcula las series efectivas de los últimos `windowDays` días por grupo muscular anatómico
 * para alimentar el mapa visual `react-body-highlighter`.
 */
export function buildWeeklyMuscleFatigueMap(workoutHistory = [], { windowDays = 7, nowMs = Date.now() } = {}) {
  const cutoffMs = nowMs - (windowDays * 24 * 60 * 60 * 1000);
  const setsBySlug = {};

  for (const session of workoutHistory || []) {
    if (!session || session.deletedAt || session.isRestDay || session.isMissedDay) continue;
    const ts = new Date(session.timestamp || session.date || 0).getTime();
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;

    const rawExercises = getExercisesFromSession(session);
    const exercises = Array.isArray(rawExercises) ? rawExercises : Object.values(rawExercises || {});
    for (const item of exercises) {
      const ex = item?.data && typeof item.data === 'object' ? item.data : item;
      if (!ex || typeof ex !== 'object') continue;
      const slugs = mapMuscleGroupToSlugs(ex.muscleGroup || ex.name || '');
      if (slugs.length === 0) continue;

      let effectiveSets = 0;
      const setsSource = ex.sets && typeof ex.sets === 'object' ? ex.sets : ex;
      for (const [k, s] of Object.entries(setsSource)) {
        if (!s || typeof s !== 'object' || k.startsWith('w') || s.isWarmup || s.type === 'warmup') continue;
        if (s.completed || Number(s.weight) > 0 || Number(s.reps) > 0) {
          effectiveSets += 1;
        }
      }
      if (effectiveSets === 0) continue;

      for (const slug of slugs) {
        setsBySlug[slug] = (setsBySlug[slug] || 0) + effectiveSets;
      }
    }
  }

  const highlighterData = [];
  const breakdown = [];

  for (const [slug, sets] of Object.entries(setsBySlug)) {
    const status = classifyMuscleFatigue(sets);
    breakdown.push({
      slug,
      label: getMuscleLabel(slug),
      sets,
      ...status
    });
    if (status.frequency > 0) {
      highlighterData.push({
        name: `${getMuscleLabel(slug)} (${sets} series)`,
        muscles: [slug],
        frequency: status.frequency
      });
    }
  }

  breakdown.sort((a, b) => b.sets - a.sets);

  return {
    highlighterData,
    setsBySlug,
    breakdown,
    totalSets7d: Object.values(setsBySlug).reduce((acc, n) => acc + n, 0)
  };
}
