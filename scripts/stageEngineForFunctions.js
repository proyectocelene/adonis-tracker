#!/usr/bin/env node
/**
 * Copia la única fuente de verdad (`packages/adonis-engine/src/`) hacia
 * `functions/vendor/adonis-engine/src/` (carpeta ignorada en Git) antes de
 * ejecutar `npm test` (`pretest`) o desplegar Cloud Functions (`predeploy`),
 * garantizando compatibilidad 100% con Cloud Build sin romper `functions/package-lock.json`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SRC_ENGINE_DIR = path.join(ROOT, 'packages', 'adonis-engine', 'src');
const DEST_VENDOR_DIR = path.join(ROOT, 'functions', 'vendor', 'adonis-engine', 'src');

export function stageEngineForFunctions({ quiet = false } = {}) {
  if (!fs.existsSync(SRC_ENGINE_DIR)) {
    throw new Error(`[stageEngineForFunctions] No existe el paquete origen: ${SRC_ENGINE_DIR}`);
  }

  fs.rmSync(DEST_VENDOR_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(DEST_VENDOR_DIR), { recursive: true });
  fs.cpSync(SRC_ENGINE_DIR, DEST_VENDOR_DIR, { recursive: true });

  if (!quiet) {
    console.log('[stageEngineForFunctions] ✅ @adonis/engine preparado en functions/vendor/adonis-engine/src/');
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  stageEngineForFunctions();
}
