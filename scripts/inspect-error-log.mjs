/**
 * Read-only summary of error_log / recent mail_log failures.
 * Requires DATABASE_URL (or DATABASE_URL_OWNER / DIRECT_URL).
 */
import pg from 'pg';

const url =
  process.env.DATABASE_URL || process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || '';
if (!url) {
  console.error('DATABASE_URL, DATABASE_URL_OWNER, or DIRECT_URL is required.');
  process.exit(1);
}

const ssl = process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: true };
const client = new pg.Client({ connectionString: url, ssl });
await client.connect();

const tables = await client.query(`
  SELECT c.relname AS name,
         has_table_privilege(current_user, c.oid, 'SELECT') AS can_select,
         has_table_privilege(current_user, c.oid, 'INSERT') AS can_insert,
         has_table_privilege(current_user, c.oid, 'DELETE') AS can_delete,
         has_table_privilege(current_user, c.oid, 'UPDATE') AS can_update
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relname IN ('rate_limits', 'mail_templates', 'error_log', 'mail_log')
  ORDER BY c.relname
`);
console.log(`connected as: ${(await client.query('SELECT current_user')).rows[0].current_user}`);
console.log('schema check:');
if (tables.rows.length === 0) console.log('- none of the checked tables visible');
for (const row of tables.rows) {
  console.log(
    `- ${row.name}  select=${row.can_select} insert=${row.can_insert} update=${row.can_update} delete=${row.can_delete}`
  );
}
for (const name of ['rate_limits', 'mail_templates', 'error_log', 'mail_log']) {
  if (!tables.rows.some((row) => row.name === name)) console.log(`- ${name}  MISSING`);
}

const total = await client.query(`SELECT count(*)::int AS n FROM error_log`);
const byScope = await client.query(`
  SELECT scope, code, count(*)::int AS n,
         to_char(min(occurred_at) AT TIME ZONE 'Europe/Berlin', 'YYYY-MM-DD HH24:MI') AS first_berlin,
         to_char(max(occurred_at) AT TIME ZONE 'Europe/Berlin', 'YYYY-MM-DD HH24:MI') AS last_berlin
  FROM error_log
  GROUP BY scope, code
  ORDER BY max(occurred_at) DESC
`);
const recent = await client.query(`
  SELECT id,
         to_char(occurred_at AT TIME ZONE 'Europe/Berlin', 'YYYY-MM-DD HH24:MI:SS') AS when_berlin,
         scope, code, message
  FROM error_log
  ORDER BY occurred_at DESC
  LIMIT 30
`);
const mailFails = await client.query(`
  SELECT id,
         to_char(occurred_at AT TIME ZONE 'Europe/Berlin', 'YYYY-MM-DD HH24:MI:SS') AS when_berlin,
         purpose, outcome, stage, smtp_code, recipient_mask, left(detail, 120) AS detail
  FROM mail_log
  WHERE outcome <> 'ok'
  ORDER BY occurred_at DESC
  LIMIT 20
`);

console.log(`error_log total: ${total.rows[0].n}`);
console.log('\nBy scope/code (Europe/Berlin):');
for (const row of byScope.rows) {
  console.log(
    `- ${row.n}x  ${row.scope}  code=${row.code || '-'}  first=${row.first_berlin}  last=${row.last_berlin}`
  );
}
console.log('\nRecent errors (Europe/Berlin):');
for (const row of recent.rows) {
  console.log(`- #${row.id} ${row.when_berlin}  [${row.scope}/${row.code || '-'}] ${row.message}`);
}
console.log('\nRecent mail failures (Europe/Berlin):');
if (mailFails.rows.length === 0) console.log('- none');
for (const row of mailFails.rows) {
  console.log(
    `- #${row.id} ${row.when_berlin}  ${row.purpose}  ${row.outcome}/${row.stage}  smtp=${row.smtp_code}  ${row.recipient_mask}  ${row.detail}`
  );
}

await client.end();
