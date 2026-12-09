#!/usr/bin/env node
/**
 * Adonis Tracker — CLI de administración segura de Firestore.
 * Uso:
 *   npm run db:audit
 *   npm run db:backup
 *   npm run db:sanitize              (dry-run por defecto)
 *   npm run db:sanitize -- --apply   (ejecuta con backup previo)
 *   node scripts/adonis-db.js sessions --from=2026-12-01 --limit=10
 *   node scripts/adonis-db.js machine-notes
 */
import {
  auditDatabase,
  createAutoBackup,
  querySessions,
  listMachineNotes,
  sanitizeDatabaseSafe
} from './lib/adminFirestore.js';

function parseArgs(argv) {
  const [cmd = 'audit', ...rest] = argv;
  const flags = {};
  for (const arg of rest) {
    if (arg.startsWith('--')) {
      const [k, v] = arg.slice(2).split('=');
      flags[k] = v === undefined ? true : v;
    }
  }
  return { cmd, flags };
}

async function run() {
  const { cmd, flags } = parseArgs(process.argv.slice(2));

  switch (cmd) {
    case 'audit': {
      const report = await auditDatabase(flags.uid);
      console.log(JSON.stringify(report, null, 2));
      break;
    }
    case 'backup': {
      const res = await createAutoBackup(flags.uid, 'CLI_BACKUP_FIREBASE');
      console.log(JSON.stringify(res, null, 2));
      break;
    }
    case 'sessions': {
      const res = await querySessions({
        uid: flags.uid,
        fromDate: flags.from,
        toDate: flags.to,
        dayId: flags.day,
        exerciseQuery: flags.exercise,
        limit: flags.limit ? parseInt(flags.limit, 10) : 20
      });
      console.log(JSON.stringify(res, null, 2));
      break;
    }
    case 'machine-notes': {
      const res = await listMachineNotes({
        uid: flags.uid,
        includeProcessed: Boolean(flags.all)
      });
      console.log(JSON.stringify(res, null, 2));
      break;
    }
    case 'sanitize': {
      const dryRun = !flags.apply;
      const res = await sanitizeDatabaseSafe({
        uid: flags.uid,
        dryRun,
        softDeleteSynthetic: true
      });
      console.log(JSON.stringify(res, null, 2));
      break;
    }
    default:
      console.error(`Comando no reconocido: "${cmd}". Usa: audit | backup | sessions | machine-notes | sanitize`);
      process.exit(1);
  }
}

run().catch((err) => {
  console.error(`[adonis-db] Error: ${err?.message || err}`);
  process.exit(1);
});
