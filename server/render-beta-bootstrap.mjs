import { Pool } from 'pg';
import { migrate } from './migrate.mjs';

export function checkBootstrap(env) {
  if (env.CYNDENTE_RELEASE_MODE !== 'internal-testflight') throw Error('Internal beta mode required');
  const admin = new URL(env.CYNDENTE_MIGRATION_DATABASE_URL);
  const runtime = new URL(env.CYNDENTE_DATABASE_URL);
  if (!['postgresql:', 'postgres:'].includes(admin.protocol) || runtime.protocol !== admin.protocol ||
      !/^dpg-[a-z0-9]+-a$/.test(admin.hostname) || admin.host !== runtime.host ||
      admin.pathname !== '/cyndente_beta' || runtime.pathname !== admin.pathname ||
      admin.username !== 'cyndente_migrator' || runtime.username !== 'cyndente_beta_app' ||
      !admin.password || admin.password === runtime.password || !/^[A-Za-z0-9_-]{32,128}$/.test(runtime.password) ||
      admin.search || runtime.search || admin.hash || runtime.hash) {
    throw Error('Expected separate CYNDENTÉ beta roles on the same private Render database');
  }
  return { admin: admin.href, runtimePassword: runtime.password, runtime: runtime.href };
}

export async function initializeBeta(env) {
  const { admin, runtimePassword, runtime } = checkBootstrap(env);
  const pool = new Pool({ connectionString: admin, max: 1, connectionTimeoutMillis: 6000 });
  try {
    await migrate(pool);
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('SELECT pg_advisory_xact_lock(209580174)');
      const { rowCount } = await db.query("SELECT 1 FROM pg_roles WHERE rolname='cyndente_beta_app'");
      if (!rowCount) {
        // A validated base64url password has no SQL delimiters; don't log the statement.
        await db.query("CREATE ROLE cyndente_beta_app LOGIN PASSWORD '" + runtimePassword + "' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS");
      }
      await db.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
      await db.query('GRANT CONNECT ON DATABASE cyndente_beta TO cyndente_beta_app');
      await db.query('GRANT USAGE ON SCHEMA public TO cyndente_beta_app');
      const { rows } = await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'schema_migrations'");
      for (const { tablename } of rows) {
        if (!/^[a-z_]+$/.test(tablename)) throw Error('Unexpected beta table name');
        await db.query('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.' + tablename + ' TO cyndente_beta_app');
      }
      await db.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO cyndente_beta_app');
      await db.query('COMMIT');
    } catch (e) {
      await db.query('ROLLBACK');
      throw e;
    } finally { db.release(); }
  } finally { await pool.end(); }
  const verify = new Pool({ connectionString: runtime, max: 1, connectionTimeoutMillis: 6000 });
  try {
    const {rows:[row]} = await verify.query("SELECT current_user AS role, has_schema_privilege(current_user,'public','create') AS can_create, has_table_privilege(current_user,'schema_migrations','select') AS can_read_migrations");
    if (row.role !== 'cyndente_beta_app' || row.can_create || row.can_read_migrations) throw Error('Runtime DB role is not restricted');
  } finally { await verify.end(); }
}

if (process.argv[1] && import.meta.url.endsWith('/render-beta-bootstrap.mjs') && process.argv[1].endsWith('/render-beta-bootstrap.mjs')) {
  try {
    await initializeBeta(process.env);
    console.log('CYNDENTÉ beta migrations and restricted database role verified');
    if (process.argv.includes('--serve')) await import('./main.mjs');
  } catch (error) {
    console.error('CYNDENTÉ beta database bootstrap failed', { code: /^[A-Z0-9]{5}$/.test(error.code ?? '') ? error.code : undefined });
    process.exitCode = 1;
  }
}
