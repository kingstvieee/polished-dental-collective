import { PGlite } from '@electric-sql/pglite';
import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';

export async function testPool() {
  const connectionString = process.env.CYNDENTE_TEST_DATABASE_URL;
  if (connectionString) {
    const url = new URL(connectionString);
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.pathname !== '/cyndente_test') {
      throw new Error('Tests require a local cyndente_test database');
    }
    const schema = 'cyndente_test_' + randomBytes(8).toString('hex');
    const admin = new Pool({ connectionString });
    try {
      await admin.query('CREATE SCHEMA ' + schema);
    } catch (error) {
      await admin.end();
      throw error;
    }
    const pool = new Pool({ connectionString, options: '-c search_path=' + schema });
    return {
      pool,
      async close() {
        await pool.end();
        try { await admin.query('DROP SCHEMA ' + schema + ' CASCADE'); }
        finally { await admin.end(); }
      },
    };
  }
  const database = new PGlite();
  // Serialize PGlite transactions on its single physical connection.
  let available = Promise.resolve();
  const pool = {
    query: (...args) => database.query(...args).then(result => ({ ...result, rowCount: result.affectedRows || result.rows.length })),
    async connect() {
      let release;
      const turn = available;
      available = new Promise(resolve => { release = resolve; });
      await turn;
      return {
        query: async (sql, values) => {
          if (values === undefined && sql.startsWith('CREATE TABLE members')) {
            await database.exec(sql);
            return {};
          }
          if (values === undefined && sql.startsWith('CREATE TABLE accounts')) {
            await database.exec(sql);
            return {};
          }
          return pool.query(sql, values);
        },
        release,
      };
    },
  };
  return { pool, close: () => database.close() };
}
