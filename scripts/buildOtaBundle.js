#!/usr/bin/env node
/**
 * Empaqueta `dist/` (excluyendo cualquier carpeta `ota/`) en `ota-staging/ota/bundle-<version>.zip`
 * y genera `ota-staging/ota/ota-manifest.json` con checksum SHA-256 en hexadecimal minúsculo.
 *
 * IMPORTANTE: Se genera FUERA de `public/` para que Vite nunca copie zips viejos dentro del
 * siguiente `dist/` ni dentro del APK al ejecutar `npx cap sync android`.
 *
 * Uso:
 *   node scripts/buildOtaBundle.js [--publish-to-dist] [--version=1.0.1] [--min-native=1.0.0]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const STAGING_DIR = path.join(ROOT, 'ota-staging');
const STAGING_OTA_DIR = path.join(STAGING_DIR, 'ota');
const STAGING_TMP_CONTENT = path.join(STAGING_DIR, 'tmp-web');

const args = process.argv.slice(2);
if (args.includes('--clean-dist-ota')) {
  fs.rmSync(path.join(DIST_DIR, 'ota'), { recursive: true, force: true });
  console.log('[OTA] 🧹 dist/ota/ limpiado tras deploy.');
  process.exit(0);
}
const publishToDist = args.includes('--publish-to-dist');
const versionArg = args.find((a) => a.startsWith('--version='))?.split('=')[1];
const minNativeArg = args.find((a) => a.startsWith('--min-native='))?.split('=')[1] || '1.0.0';

if (!fs.existsSync(DIST_DIR)) {
  console.error('[OTA] Error: no existe dist/. Ejecuta `npm run build` primero.');
  process.exit(1);
}

const now = new Date();
const defaultVersion = `1.${now.getFullYear() % 100}${String(now.getMonth() + 1).padStart(2, '0')}.${now.getDate() * 10000 + now.getHours() * 100 + now.getMinutes()}`;
const version = versionArg || defaultVersion;

// 1. Preparar staging limpio (borrando zips anteriores para no acumular basura)
fs.rmSync(STAGING_TMP_CONTENT, { recursive: true, force: true });
fs.mkdirSync(STAGING_OTA_DIR, { recursive: true });
fs.mkdirSync(STAGING_TMP_CONTENT, { recursive: true });

for (const file of fs.readdirSync(STAGING_OTA_DIR)) {
  if (file.startsWith('bundle-') && file.endsWith('.zip')) {
    fs.rmSync(path.join(STAGING_OTA_DIR, file), { force: true });
  }
}

// 2. Copiar dist/ excluyendo ota/ para evitar cualquier zip recursivo
fs.cpSync(DIST_DIR, STAGING_TMP_CONTENT, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(DIST_DIR, src).replace(/\\/g, '/');
    return !rel.startsWith('ota') && !rel.endsWith('.zip');
  }
});

// 3. Crear bundle-<version>.zip
const zipFilename = `bundle-${version}.zip`;
const zipPath = path.join(STAGING_OTA_DIR, zipFilename);

if (process.platform === 'win32') {
  // PowerShell Compress-Archive escribe '\' (backslashes) que rompen unzip en Android/Linux.
  // Usamos System.IO.Compression.ZipArchive con separadores POSIX ('/') explícitos.
  const psScript = `
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $srcRoot = [System.IO.Path]::GetFullPath('${STAGING_TMP_CONTENT}')
    $zipFile = '${zipPath}'
    if (Test-Path $zipFile) { Remove-Item $zipFile -Force }
    $archive = [System.IO.Compression.ZipFile]::Open($zipFile, [System.IO.Compression.ZipArchiveMode]::Create)
    try {
      Get-ChildItem -Path $srcRoot -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($srcRoot.Length + 1).Replace('\\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
      }
    } finally {
      $archive.Dispose()
    }
  `;
  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: STAGING_TMP_CONTENT, stdio: 'inherit' });
}

fs.rmSync(STAGING_TMP_CONTENT, { recursive: true, force: true });

// 4. Calcular SHA-256 en hexadecimal minúsculo (formato requerido por @capgo/capacitor-updater)
const fileBuffer = fs.readFileSync(zipPath);
const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex').toLowerCase();

// Leer versionName real desde android/app/build.gradle para avisar en la app si hay un APK más nuevo
let latestNativeVersion = minNativeArg;
try {
  const gradlePath = path.join(ROOT, 'android', 'app', 'build.gradle');
  if (fs.existsSync(gradlePath)) {
    const gradleText = fs.readFileSync(gradlePath, 'utf8');
    const m = gradleText.match(/versionName\s+"([^"]+)"/);
    if (m?.[1]) latestNativeVersion = m[1];
  }
} catch {
  // fallback a minNativeArg
}

const manifest = {
  version,
  minNativeVersion: minNativeArg,
  latestNativeVersion,
  apkUrl: 'https://github.com/proyectocelene/adonis-tracker/releases/latest/download/adonis-tracker.apk',
  url: `https://coachv2-app.web.app/ota/${zipFilename}`,
  sha256,
  sizeBytes: fileBuffer.length,
  builtAt: now.toISOString()
};

const manifestPath = path.join(STAGING_OTA_DIR, 'ota-manifest.json');
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

console.log(`[OTA] ✅ Bundle generado en ota-staging/ota/${zipFilename} (${(fileBuffer.length / 1024 / 1024).toFixed(2)} MB)`);
console.log(`[OTA]    version=${version} minNativeVersion=${minNativeArg} sha256=${sha256}`);

// 5. Opcionalmente copiar ota-staging/ota -> dist/ota SOLO para deploy inmediato a Firebase Hosting
if (publishToDist) {
  const distOtaDir = path.join(DIST_DIR, 'ota');
  fs.rmSync(distOtaDir, { recursive: true, force: true });
  fs.cpSync(STAGING_OTA_DIR, distOtaDir, { recursive: true });
  console.log('[OTA] 📦 Copiado a dist/ota/ listo para `firebase deploy --only hosting`.');
}
