import assert from 'node:assert/strict';
import test from 'node:test';
import { brevo } from './brevo.mjs';

const input = { id: 'outbox-fixture', to: 'tester@example.test', subject: 'Sign in', text: 'Fixture code only' };
const fixture = { apiKey: 'not-a-real-key', from: 'sender@example.test' };
test('Brevo maps an outbox event to one transactional recipient over HTTPS', async () => {
  const send = brevo({ ...fixture, fetcher: async (url, options) => {
    assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers['api-key'], fixture.apiKey);
    assert.deepEqual(JSON.parse(options.body), {
      sender: { name: 'CYNDENTÉ', email: fixture.from },
      to: [{ email: input.to }], subject: input.subject, textContent: input.text,
      headers: { IdempotencyKey: input.id },
    });
    return Response.json({ messageId: '<accepted>' }, { status: 201 });
  }});
  await send(input);
});
test('Brevo failures stay retryable except for a confirmed duplicate', async () => {
  for (const [status, body, accepted] of [
    [400, { code: 'duplicate_parameter' }, true], [400, { code: 'invalid_parameter' }, false],
    [429, { code: 'too_many_requests' }, false], [200, {}, false],
  ]) {
    const send = brevo({ ...fixture, fetcher: async () => Response.json(body, { status }) });
    if (accepted) await send(input);
    else await assert.rejects(send(input), /did not confirm/);
  }
});
