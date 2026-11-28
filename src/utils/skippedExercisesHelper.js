/**
 * Utilidades puras para gestionar omisiones temporales de ejercicios (`skippedExercises`)
 * acotadas al día calendario (`YYYY-MM-DD`) sin bloquear semanas posteriores.
 */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}/;

function toLocalDateKey(isoTimestamp) {
  if (typeof isoTimestamp !== 'string' || !ISO_DATE_RE.test(isoTimestamp)) {
    return null;
  }
  const parsed = new Date(isoTimestamp);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return isoTimestamp.slice(0, 10);
}

/**
 * Indica si una entrada de ejercicio omitido aplica únicamente a `selectedDateKey`.
 */
export function isSkipActiveForDate(skipEntry, selectedDateKey) {
  if (!skipEntry || typeof skipEntry !== 'object' || !selectedDateKey) return false;
  if (typeof skipEntry.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(skipEntry.date)) {
    return skipEntry.date === selectedDateKey;
  }
  const derivedDate = toLocalDateKey(skipEntry.skippedAt);
  if (derivedDate === selectedDateKey) return true;
  if (typeof skipEntry.skippedAt === 'string' && skipEntry.skippedAt.slice(0, 10) === selectedDateKey) {
    return true;
  }
  return false;
}

/**
 * Filtra las omisiones de un día base conservando solo las correspondientes a `selectedDateKey`.
 */
export function filterActiveSkippedExercisesForDay(daySkips = {}, selectedDateKey) {
  if (!daySkips || typeof daySkips !== 'object' || Array.isArray(daySkips)) return {};
  const active = {};
  for (const [exerciseId, entry] of Object.entries(daySkips)) {
    if (isSkipActiveForDate(entry, selectedDateKey)) {
      active[exerciseId] = entry;
    }
  }
  return active;
}

/**
 * Depura un diccionario de omisiones por día eliminando entradas caducadas de fechas anteriores
 * antes de aplicar una nueva actualización manual.
 */
export function pruneExpiredSkipsForDay(daySkips = {}, selectedDateKey) {
  return filterActiveSkippedExercisesForDay(daySkips, selectedDateKey);
}
