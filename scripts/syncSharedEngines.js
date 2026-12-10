#!/usr/bin/env node
/**
 * Sincroniza los 7 motores científicos puros desde `src/` hacia `functions/shared/`
 * para garantizar paridad matemática 100% entre la PWA y el servidor MCP remoto.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const SHARED_ENGINE_FILES = [
  'data/scientificProtocol.js',
  'data/unifiedExerciseLibrary.js',
  'utils/exerciseMatcher.js',
  'utils/machineManager.js',
  'hooks/useWorkoutCalculations.js',
  'utils/setLoggerHelpers.js',
  'utils/gamificationCalculations.js'
];

export function syncSharedEngines({ quiet = false } = {}) {
  const srcBase = path.join(ROOT, 'src');
  const destBase = path.join(ROOT, 'functions', 'shared');

  const copied = [];
  for (const relPath of SHARED_ENGINE_FILES) {
    const srcFile = path.join(srcBase, relPath);
    const destFile = path.join(destBase, relPath);

    if (!fs.existsSync(srcFile)) {
      throw new Error(`[syncSharedEngines] No existe el archivo origen: ${srcFile}`);
    }

    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    fs.copyFileSync(srcFile, destFile);
    copied.push(relPath);
  }

  if (!quiet) {
    console.log(`[syncSharedEngines] ✅ ${copied.length} motores sincronizados en functions/shared/:`);
    for (const f of copied) {
      console.log(`  - ${f}`);
    }
  }

  return copied;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  syncSharedEngines();
}
