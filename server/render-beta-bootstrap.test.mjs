import assert from 'node:assert/strict';
import test from 'node:test';
import { checkBootstrap } from './render-beta-bootstrap.mjs';

const config = {
  CYNDENTE_RELEASE_MODE: 'internal-testflight',
  CYNDENTE_MIGRATION_DATABASE_URL: 'postgresql://cyndente_migrator:fixtureOnly@dpg-fixture-a:5432/cyndente_beta',
  CYNDENTE_DATABASE_URL: 'postgresql://cyndente_beta_app:' + 'a'.repeat(32) + '@dpg-fixture-a:5432/cyndente_beta',
};
test('beta bootstrap only accepts distinct roles on the same private Render beta database', () => {
  assert.equal(checkBootstrap(config).runtime, config.CYNDENTE_DATABASE_URL);
  for (const patch of [
    { CYNDENTE_RELEASE_MODE: 'production' },
    { CYNDENTE_DATABASE_URL: config.CYNDENTE_DATABASE_URL.replace('dpg-fixture-a', 'dpg-other-a') },
    { CYNDENTE_MIGRATION_DATABASE_URL: config.CYNDENTE_MIGRATION_DATABASE_URL.replace('dpg-fixture-a','db.example.test') },
    { CYNDENTE_DATABASE_URL: config.CYNDENTE_DATABASE_URL.replace('cyndente_beta_app','cyndente_migrator') },
  ]) assert.throws(() => checkBootstrap({ ...config, ...patch }));
});
