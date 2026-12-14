import test from 'node:test';
import assert from 'node:assert/strict';
import { internalTestFlightPolicy } from './internal-testflight.mjs';

const owner = 'owner@example.test';
const internal = {
  CYNDENTE_RELEASE_MODE: 'internal-testflight',
  CYNDENTE_INTERNAL_TEST_EMAILS: 'tester@example.test',
};
test('internal email access is explicit and excludes all other mailboxes', () => {
  const canReceive = internalTestFlightPolicy(internal, owner);
  assert.equal(canReceive(' Tester@example.test '), true);
  assert.equal(canReceive(owner), true);
  assert.equal(canReceive('outsider@example.test'), false);
  assert.equal(canReceive(undefined), false);
});
test('internal mode rejects copied billing credentials and missing tester configuration', () => {
  assert.throws(() => internalTestFlightPolicy({ ...internal, CYNDENTE_STRIPE_KEY: 'placeholder' }, owner), /not permitted/);
  assert.throws(() => internalTestFlightPolicy({ ...internal, CYNDENTE_INTERNAL_TEST_EMAILS: '' }, owner), /mailboxes/);
  assert.throws(() => internalTestFlightPolicy({ CYNDENTE_RELEASE_MODE: 'unknown' }, owner), /Invalid/);
  assert.equal(internalTestFlightPolicy({}, owner), null);
});

import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { api } from './api.mjs';
import { migrate } from './migrate.mjs';
import { deliverMail } from './mail.mjs';
import { testPool } from './test-support/database.mjs';

test('internal HTTP mode issues one-time codes only to approved mailboxes and keeps payment off', { timeout: 60_000 }, async t => {
  const { pool, close } = await testPool();
  t.after(close);
  await migrate(pool);
  const key = randomBytes(32);
  const ownerEmail = owner;
  const server = api({ pool, key, ownerEmail, internalEmail: internalTestFlightPolicy(internal, ownerEmail),
    logger: { error() {} } });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const sendRequest = (path, data, token) => fetch(base + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: data === undefined ? undefined : JSON.stringify(data),
  });

  const other = await sendRequest('/auth/request', { email: 'outsider@example.test' });
  const tester = await sendRequest('/auth/request', { email: 'tester@example.test' });
  assert.equal(other.status, 200);
  assert.equal(tester.status, 200);
  assert.deepEqual(await other.json(), await tester.json());

  const mail = [];
  while (await deliverMail(pool,{ key, ownerEmail, send: async message => { mail.push(message); } })) {}
  assert.equal(mail.length, 1);
  assert.equal(mail[0].to, 'tester@example.test');
  const code = mail[0].text.split(': ').at(-1);
  const signin = await sendRequest('/auth/signin', { code });
  assert.equal(signin.status, 200);
  const { token } = await signin.json();
  assert.equal((await sendRequest('/auth/signin', { code })).status, 401);
  assert.equal((await sendRequest('/owner/inbox', undefined, token)).status, 403);
  assert.equal((await sendRequest('/dashboard', undefined, token)).status, 403);
  assert.equal((await sendRequest('/stripe/webhook', {})).status, 503);
});
