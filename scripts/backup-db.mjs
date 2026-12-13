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
if (!url) {
  console.error('DATABASE_URL_OWNER oder DIRECT_URL fehlt in .env.local');
  process.exit(1);
}

const outDir = path.join(root, 'backups');
fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const fileName = `schulverein-${stamp}.dump`;
const outFile = path.join(outDir, fileName);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: false,
    ...options,
  });
  return result.status === 0;
}

const pgDumpArgs = ['-Fc', '--no-owner', '--no-acl', '-f', outFile, url];
if (run('pg_dump', pgDumpArgs)) {
  console.log(`Backup geschrieben: backups/${fileName}`);
  process.exit(0);
}

const dockerArgs = [
  'run',
  '--rm',
  '-v',
  `${outDir}:/out`,
  'postgres:16',
  'pg_dump',
  '-Fc',
  '--no-owner',
  '--no-acl',
  '-d',
  url,
  '-f',
  `/out/${fileName}`,
];
if (run('docker', dockerArgs)) {
  console.log(`Backup geschrieben: backups/${fileName}`);
  process.exit(0);
}

console.error(
  'Weder pg_dump noch docker gefunden. Neon-Snapshot anlegen oder PostgreSQL-Client / Docker installieren.'
);
process.exit(1);
