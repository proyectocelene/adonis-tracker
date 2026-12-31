#!/usr/bin/env node
/**
 * Generador automático del Índice Completo Archivo-por-Archivo (docs/FILE_INDEX.md)
 * y herramienta de rastreo de dependencias (--trace <archivo>).
 *
 * Uso:
 *   node scripts/generateCodeMap.js                  -> Genera docs/FILE_INDEX.md
 *   node scripts/generateCodeMap.js --trace <texto>  -> Muestra cadena upstream/downstream de un archivo
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SCAN_ROOTS = [
  'src',
  'packages/adonis-engine/src',
  'functions',
  'mcp',
  'scripts',
  'android/app/src/main/java/com/donat/adonistracker',
];

const IGNORE_DIRS = new Set([
  'node_modules',
  'vendor',
  'dist',
  'build',
  '__tests__',
  '.git',
]);

const VALID_EXTS = new Set(['.js', '.jsx', '.css', '.java', '.kt']);

const ENTRY_POINTS = new Set([
  'src/main.jsx',
  'functions/index.js',
  'mcp/adonis-mcp-server.js',
  'android/app/src/main/java/com/donat/adonistracker/MainActivity.java',
  'android/app/src/main/java/com/donat/adonistracker/RestTimerService.java',
  'android/app/src/main/java/com/donat/adonistracker/SystemTimerPlugin.java',
  'android/app/src/main/java/com/donat/adonistracker/HealthConnectPlugin.kt',
  'android/app/src/main/java/com/donat/adonistracker/PermissionsRationaleActivity.java',
  'android/app/src/main/java/com/donat/adonistracker/AdonisWidgetProvider.java',
  'android/app/src/main/java/com/donat/adonistracker/AdonisWidgetPlugin.java',
]);

const MONOLITH_LINE_THRESHOLD = 450;

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function walkFiles(relDir, out = []) {
  const absDir = path.join(ROOT, relDir);
  if (!fs.existsSync(absDir)) return out;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const relPath = toPosix(path.join(relDir, entry.name));
    if (entry.isDirectory()) {
      walkFiles(relPath, out);
    } else if (VALID_EXTS.has(path.extname(entry.name)) && !entry.name.includes('.test.')) {
      out.push(relPath);
    }
  }
  return out;
}

function extractPurpose(content, relPath) {
  // 1. Buscar primer bloque JSDoc /** ... */ o comentario inicial //
  const trimmed = content.replace(/^#!.*\r?\n/, '').trimStart();
  const blockMatch = trimmed.match(/^\/\*\*?([\s\S]*?)\*\//);
  if (blockMatch) {
    const lines = blockMatch[1]
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*\*?\s?/, '').trim())
      .filter((l) => l && !l.startsWith('@') && !/^[-=*_]{3,}$/.test(l));
    if (lines.length > 0) {
      return lines.slice(0, 2).join(' ').slice(0, 180);
    }
  }
  const lineComments = [];
  for (const line of trimmed.split(/\r?\n/).slice(0, 8)) {
    const m = line.match(/^\s*\/\/\s*(.+)/);
    if (m) lineComments.push(m[1].trim());
    else if (line.trim() !== '') break;
  }
  if (lineComments.length > 0) {
    return lineComments.slice(0, 2).join(' ').slice(0, 180);
  }
  return inferPurposeFromPath(relPath);
}

function inferPurposeFromPath(relPath) {
  const base = path.basename(relPath, path.extname(relPath));
  if (relPath.endsWith('.css')) return `Estilos globales/base (${base})`;
  if (relPath.startsWith('src/hooks/')) return `Hook de React (${base})`;
  if (relPath.startsWith('src/contexts/')) return `Contexto global de estado (${base})`;
  if (relPath.startsWith('src/services/')) return `Servicio de infraestructura/persistencia (${base})`;
  if (relPath.startsWith('src/components/')) return `Componente de interfaz (${base})`;
  if (relPath.startsWith('packages/adonis-engine/')) return `Motor científico puro compartido (${base})`;
  if (relPath.startsWith('scripts/')) return `Script CLI de automatización/build (${base})`;
  if (relPath.startsWith('functions/')) return `Cloud Function / backend Firebase (${base})`;
  if (relPath.endsWith('.java')) return `Componente nativo Android (${base})`;
  return `Módulo (${base})`;
}

function extractExports(content, ext) {
  if (ext === '.css') return ['(estilos CSS)'];
  if (ext === '.java') {
    const classes = [...content.matchAll(/public\s+class\s+(\w+)/g)].map((m) => m[1]);
    const methods = [...content.matchAll(/@PluginMethod[\s\S]{0,40}?public\s+void\s+(\w+)/g)].map((m) => `@PluginMethod ${m[1]}`);
    return [...classes, ...methods];
  }
  const exports = new Set();
  for (const m of content.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) {
    exports.add(m[1]);
  }
  for (const m of content.matchAll(/export\s+default\s+(?:function|class)?\s*([A-Za-z0-9_$]+)?/g)) {
    exports.add(m[1] ? `default:${m[1]}` : 'default');
  }
  for (const m of content.matchAll(/export\s*\{([^}]+)\}/g)) {
    m[1]
      .split(',')
      .map((s) => s.trim().split(/\s+as\s+/i).pop().trim())
      .filter(Boolean)
      .forEach((name) => exports.add(name));
  }
  return [...exports].slice(0, 12);
}

function resolveImportTarget(fromRelPath, specifier, allFileSet) {
  // @adonis/engine o #adonis-engine
  if (specifier === '@adonis/engine') {
    return allFileSet.has('packages/adonis-engine/src/index.js')
      ? 'packages/adonis-engine/src/index.js'
      : null;
  }
  if (specifier.startsWith('@adonis/engine/') || specifier.startsWith('#adonis-engine/')) {
    const sub = specifier.replace(/^(@adonis\/engine|#adonis-engine)\//, '');
    const candidates = [
      `packages/adonis-engine/src/${sub}`,
      `packages/adonis-engine/src/${sub}.js`,
    ];
    for (const c of candidates) {
      if (allFileSet.has(c)) return c;
    }
    return null;
  }

  // Solo rutas relativas para internos
  if (!specifier.startsWith('.')) return null;

  const baseDir = path.posix.dirname(fromRelPath);
  const joined = path.posix.normalize(path.posix.join(baseDir, specifier));
  const candidates = [
    joined,
    `${joined}.js`,
    `${joined}.jsx`,
    `${joined}.css`,
    `${joined}/index.js`,
    `${joined}/index.jsx`,
  ];
  for (const c of candidates) {
    if (allFileSet.has(c)) return c;
  }
  return null;
}

function extractImports(content, relPath, allFileSet) {
  const ext = path.extname(relPath);
  const internal = new Set();
  const external = new Set();

  if (ext === '.java') {
    // Detectar referencias entre clases Java del mismo paquete
    for (const file of allFileSet) {
      if (!file.endsWith('.java') || file === relPath) continue;
      const cls = path.basename(file, '.java');
      if (new RegExp(`\\b${cls}\\b`).test(content)) {
        internal.add(file);
      }
    }
    return { internal: [...internal].sort(), external: [] };
  }

  if (ext === '.css') {
    for (const m of content.matchAll(/@import\s+['"]([^'"]+)['"]/g)) {
      const target = resolveImportTarget(relPath, m[1], allFileSet);
      if (target) internal.add(target);
      else external.add(m[1]);
    }
    return { internal: [...internal].sort(), external: [...external].sort() };
  }

  const patterns = [
    /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const regex of patterns) {
    for (const m of content.matchAll(regex)) {
      const spec = m[1];
      const target = resolveImportTarget(relPath, spec, allFileSet);
      if (target) internal.add(target);
      else if (!spec.startsWith('.')) {
        // Agrupar paquete npm base
        const pkg = spec.startsWith('@')
          ? spec.split('/').slice(0, 2).join('/')
          : spec.split('/')[0];
        external.add(pkg);
      }
    }
  }
  return { internal: [...internal].sort(), external: [...external].sort() };
}

function buildGraph() {
  const files = SCAN_ROOTS.flatMap((dir) => walkFiles(dir)).sort();
  const fileSet = new Set(files);
  const nodes = new Map();

  for (const relPath of files) {
    const absPath = path.join(ROOT, relPath);
    const content = fs.readFileSync(absPath, 'utf8');
    const lines = content.split(/\r?\n/).length;
    const ext = path.extname(relPath);
    const { internal, external } = extractImports(content, relPath, fileSet);
    nodes.set(relPath, {
      path: relPath,
      folder: path.posix.dirname(relPath),
      lines,
      purpose: extractPurpose(content, relPath),
      exports: extractExports(content, ext),
      imports: internal,
      externalImports: external,
      usedBy: [],
      isEntry: ENTRY_POINTS.has(relPath) || relPath.startsWith('scripts/'),
    });
  }

  // Calcular reverse dependencies (usedBy)
  for (const node of nodes.values()) {
    for (const target of node.imports) {
      const targetNode = nodes.get(target);
      if (targetNode) targetNode.usedBy.push(node.path);
    }
  }
  for (const node of nodes.values()) {
    node.usedBy.sort();
  }

  return nodes;
}

function printTrace(nodes, query) {
  const q = query.toLowerCase();
  const matches = [...nodes.values()].filter((n) => n.path.toLowerCase().includes(q));
  if (matches.length === 0) {
    console.error(`No se encontraron archivos que coincidan con "${query}".`);
    process.exit(1);
  }

  for (const node of matches) {
    console.log(`\n================================================================`);
    console.log(`ARCHIVO: ${node.path} (${node.lines} líneas)`);
    console.log(`ROL:     ${node.purpose}`);
    console.log(`EXPORTS: ${node.exports.join(', ') || '(ninguno)'}`);
    console.log(`----------------------------------------------------------------`);
    console.log(`⬆️  QUIÉN LO USA (Upstream - ${node.usedBy.length}):`);
    if (node.usedBy.length === 0) {
      console.log(`   (ninguno${node.isEntry ? ' — punto de entrada' : ' — ⚠️ posible huérfano'})`);
    } else {
      for (const u of node.usedBy) {
        const up2 = nodes.get(u)?.usedBy || [];
        const suffix = up2.length > 0 ? `  ← usado por: ${up2.slice(0, 4).join(', ')}${up2.length > 4 ? ` (+${up2.length - 4})` : ''}` : '';
        console.log(`   • ${u}${suffix}`);
      }
    }
    console.log(`⬇️  DE QUÉ DEPENDE (Downstream - ${node.imports.length}):`);
    if (node.imports.length === 0) {
      console.log(`   (sin imports internos)`);
    } else {
      for (const d of node.imports) {
        const dn = nodes.get(d);
        console.log(`   • ${d} (${dn?.lines ?? '?'}L)`);
      }
    }
  }
}

function generateMarkdown(nodes) {
  const all = [...nodes.values()];
  const totalLines = all.reduce((acc, n) => acc + n.lines, 0);
  const monoliths = all.filter((n) => n.lines >= MONOLITH_LINE_THRESHOLD).sort((a, b) => b.lines - a.lines);
  const orphans = all.filter((n) => !n.isEntry && n.usedBy.length === 0);

  const byFolder = new Map();
  for (const node of all) {
    if (!byFolder.has(node.folder)) byFolder.set(node.folder, []);
    byFolder.get(node.folder).push(node);
  }

  const md = [];
  md.push('# Índice Completo Archivo por Archivo (`docs/FILE_INDEX.md`)');
  md.push('');
  md.push('> **Generado automáticamente** por `npm run map:update` (`scripts/generateCodeMap.js`). No editar a mano.');
  md.push('> Para rastrear cualquier archivo al instante en consola: `npm run map:trace -- <nombre>`');
  md.push('> Para detectar código muerto/exports sin usar: `npm run audit:deadcode` (Knip)');
  md.push('');
  md.push('## 1. Resumen del Repositorio');
  md.push(`- **Archivos analizados:** ${all.length} (${totalLines.toLocaleString('en-US')} líneas totales)`);
  md.push(`- **Archivos grandes (≥ ${MONOLITH_LINE_THRESHOLD} líneas):** ${monoliths.length}`);
  md.push(`- **Posibles huérfanos (0 imports internos y no son entrypoint):** ${orphans.length}`);
  md.push('');

  if (orphans.length > 0) {
    md.push('### ⚠️ Posibles archivos huérfanos detectados');
    for (const o of orphans) {
      md.push(`- \`${o.path}\` (${o.lines}L) — ${o.purpose}`);
    }
    md.push('');
  }

  md.push('### 📦 Archivos más grandes (vigilar si crecen)');
  for (const m of monoliths.slice(0, 12)) {
    md.push(`- \`${m.path}\` — **${m.lines} líneas** (${m.usedBy.length} consumidores)`);
  }
  md.push('');

  md.push('## 2. Mapas de Rastreo por Síntoma (Cuándo falla algo, empieza aquí)');
  md.push('');
  md.push('| Síntoma reportado por el usuario | Cadena exacta de archivos implicados (orden de ejecución) |');
  md.push('|---|---|');
  md.push('| **Escribo un peso/reps/RPE y se borra o se pisa** | `SetRowInputs.jsx` → `SetLogger.jsx` → `useSessionUpdater.js` → `useSyncedStore.js` (Single-Store Registry + `dirtyKeys`) → `dataGuardian.js` → `storeSyncHelper.js` → `diagnosticLogService.js` (`recordFieldTransition`) |');
  md.push('| **El tema oscuro, colores, teclado o layout móvil se ven mal** | `index.html` (`viewport`) → `src/index.css` (variables CSS, `dvh`, `safe-area`) → `ThemeContext.jsx` → componente afectado (`App.jsx`, `WorkoutDay.jsx`, `SetRowInputs.jsx`, modales) → `AndroidManifest.xml` (`adjustResize`) |');
  md.push('| **El temporizador de descanso no suena, se pausa o abre otra app** | `RestTimer.jsx` / `FloatingRestTimer.jsx` → `GlobalTimerContext.jsx` → `nativeBridge.js` → `SystemTimerPlugin.java` → `RestTimerService.java` (`ForegroundService` + Audio Ducking) |');
  md.push('| **Al volver a la app me regresa al inicio o al Calendario** | `uiSessionPersistence.js` → `App.jsx` → `WorkoutDay.jsx` (`showMonthlyCalendar`, `expandedExerciseId`) → `main.jsx` (`vite:preloadError`) |');
  md.push('| **Cálculos de progresión, e1RM, placas o gráficas incorrectos** | `packages/adonis-engine/src/hooks/useWorkoutCalculations.js`, `exerciseMatcher.js`, `machineManager.js`, `gamificationCalculations.js` → `src/hooks/progressionEngine.js` → `useWorkoutSession.js` / `useProgressionAnalytics.js` → `ExerciseProgressionChart.jsx` |');
  md.push('| **Sincronización, offline, pérdida de datos o backups** | `firebase.js` (`persistentLocalCache`) → `useSyncedStore.js` + `useWorkoutHistory.js` → `dataGuardian.js` → `backupService.js` → `firestore.rules` |');
  md.push('| **Actualización OTA, PWA o botón de APK** | `otaUpdater.js` + `scripts/buildOtaBundle.js` + `vite.config.js` (`VitePWA`) + `firebase.json` + `DiagnosticToolsSection.jsx` |');
  md.push('| **Caja negra / logs forenses / errores en producción** | `diagnosticLogService.js` → `ErrorBoundary.jsx` / `main.jsx` → `DiagnosticToolsSection.jsx` → Firestore `users/{uid}/diagnostics` |');
  md.push('| **IA externa (`adonisMcp`) o Google Health** | `functions/index.js` → `functions/lib/adonisCoachService.js` + `functions/lib/googleHealthService.js` + `functions/lib/mcpDefinition.js` → `functions/vendor/adonis-engine/src/` (empaquetado por `scripts/stageEngineForFunctions.js`) |');
  md.push('');

  md.push('## 3. Catálogo Detallado Archivo por Archivo');
  md.push('');

  for (const [folder, folderNodes] of [...byFolder.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    md.push(`### 📁 \`${folder}/\``);
    md.push('');
    md.push('| Archivo | Líneas | Qué hace | Conecta hacia (imports internos) | Usado por (quién lo importa) |');
    md.push('|---|---:|---|---|---|');
    for (const n of folderNodes) {
      const name = path.posix.basename(n.path);
      const flags = [];
      if (n.lines >= MONOLITH_LINE_THRESHOLD) flags.push('🔴');
      if (!n.isEntry && n.usedBy.length === 0) flags.push('⚠️ HUÉRFANO');
      const label = flags.length ? `\`${name}\` ${flags.join(' ')}` : `\`${name}\``;
      const purposeClean = n.purpose.replace(/\|/g, '\\|');
      const importsStr = n.imports.length > 0
        ? n.imports.map((i) => `\`${path.posix.basename(i)}\``).join(', ')
        : '—';
      const usedByStr = n.usedBy.length > 0
        ? n.usedBy.slice(0, 8).map((u) => `\`${path.posix.basename(u)}\``).join(', ') + (n.usedBy.length > 8 ? ` (+${n.usedBy.length - 8})` : '')
        : (n.isEntry ? '*(entrypoint)*' : '**⚠️ 0 usos**');
      md.push(`| ${label} | ${n.lines} | ${purposeClean} | ${importsStr} | ${usedByStr} |`);
    }
    md.push('');
  }

  return md.join('\n');
}

const nodes = buildGraph();
const traceIdx = process.argv.indexOf('--trace');
if (traceIdx !== -1) {
  const query = process.argv[traceIdx + 1];
  if (!query) {
    console.error('Uso: node scripts/generateCodeMap.js --trace <archivo-o-termino>');
    process.exit(1);
  }
  printTrace(nodes, query);
} else {
  const outPath = path.join(ROOT, 'docs', 'FILE_INDEX.md');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const markdown = generateMarkdown(nodes);
  fs.writeFileSync(outPath, markdown, 'utf8');
  const orphans = [...nodes.values()].filter((n) => !n.isEntry && n.usedBy.length === 0);
  const monoliths = [...nodes.values()].filter((n) => n.lines >= MONOLITH_LINE_THRESHOLD);
  console.log(`[generateCodeMap] ✅ Generado docs/FILE_INDEX.md (${nodes.size} archivos, ${monoliths.length} ≥${MONOLITH_LINE_THRESHOLD}L, ${orphans.length} posibles huérfanos).`);
}
