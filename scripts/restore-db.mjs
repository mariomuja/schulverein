import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    process.env[match[1]] = match[2];
  }
}

loadEnv(path.join(root, '.env.local'));

const url = process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL;
const dump = process.argv[2];
if (!url || !dump) {
  console.error('Nutzung: node scripts/restore-db.mjs backups/schulverein-....dump');
  console.error('DATABASE_URL_OWNER oder DIRECT_URL muss in .env.local stehen.');
  process.exit(1);
}

const dumpPath = path.resolve(dump);
if (!fs.existsSync(dumpPath)) {
  console.error(`Datei fehlt: ${dumpPath}`);
  process.exit(1);
}

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: false });
  return result.status === 0;
}

const restoreArgs = ['--clean', '--if-exists', '--no-owner', '--no-acl', '-d', url, dumpPath];
if (run('pg_restore', restoreArgs)) {
  console.log('Restore abgeschlossen');
  process.exit(0);
}

const dockerArgs = [
  'run',
  '--rm',
  '-v',
  `${path.dirname(dumpPath)}:/in`,
  'postgres:16',
  'pg_restore',
  '--clean',
  '--if-exists',
  '--no-owner',
  '--no-acl',
  '-d',
  url,
  `/in/${path.basename(dumpPath)}`,
];
if (run('docker', dockerArgs)) {
  console.log('Restore abgeschlossen');
  process.exit(0);
}

console.error('Weder pg_restore noch docker gefunden.');
process.exit(1);
