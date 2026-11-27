import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { pathToFileURL } from 'node:url';
import { transact } from './transactions.mjs';

export async function migrate(pool) {
  await transact(pool, async db => {
    await db.query('SELECT pg_advisory_xact_lock(209580173)');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY)');
    // Adopt the original repository schema when upgrading an existing database.
    await db.query(`INSERT INTO schema_migrations(name) SELECT 'schema.sql'
      WHERE to_regclass('members') IS NOT NULL ON CONFLICT DO NOTHING`);
    for (const name of ['schema.sql', 'production.sql']) {
      const result = await db.query('INSERT INTO schema_migrations(name) VALUES($1) ON CONFLICT DO NOTHING', [name]);
      if (result.rowCount) await db.query(await readFile(new URL(name, import.meta.url), 'utf8'));
    }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const connectionString = process.env.CYNDENTE_MIGRATION_DATABASE_URL || process.env.CYNDENTE_DATABASE_URL;
  if (!connectionString) throw new Error('A CYNDENTÉ database URL is required');
  const pool = new Pool({ connectionString });
  try { await migrate(pool); } finally { await pool.end(); }
}
