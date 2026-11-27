import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { testPool } from './test-support/database.mjs';
import Stripe from 'stripe';
import { api } from './api.mjs';
import { deliverMail } from './mail.mjs';
import { migrate } from './migrate.mjs';

test('HTTP, PostgreSQL, email and signed Stripe recruitment lifecycle', { timeout: 60_000 }, async t => {
  const { pool, close } = await testPool();
  t.after(close);
  await migrate(pool);
  await migrate(pool);
  const key = randomBytes(32);
  const ownerEmail = 'owner@example.test';
  const messages = [];
  const send = async message => { messages.push(message); };
  const flush = async () => { while (await deliverMail(pool, { key, ownerEmail, send })) {} };
  const stripe = new Stripe('sk_test_placeholder');
  const webhookSecret = 'whsec_integration_only';
  const now = Math.floor(Date.now() / 1000);
  const item = { id: 'si_test', price: { id: 'price50' }, quantity: 1, current_period_start: now, current_period_end: now + 3000 };
  const invoice = { status: 'open', currency: 'cad', lines: { data: [{
    parent: { subscription_item_details: { subscription_item: item.id } },
    pricing: { price_details: { price: item.price.id } },
    period: { start: item.current_period_start, end: item.current_period_end },
  }] } };
  const subscription = { customer: 'cus_test', metadata: {}, status: 'active', items: { data: [item] }, latest_invoice: invoice };
  stripe.subscriptions.retrieve = async () => subscription;
  stripe.checkout.sessions.create = async arguments_ => {
    assert.equal(arguments_.line_items[0].price, 'price50');
    subscription.metadata = arguments_.metadata;
    return { id: 'cs_test', url: 'https://checkout.stripe.com/test' };
  };
  stripe.billingPortal.sessions.create = async ({ customer }) => {
    assert.equal(customer, 'cus_test');
    return { url: 'https://billing.stripe.com/test' };
  };
  const billing = {
    stripe, webhookSecret, live: false, returnUrl: 'https://example.test/billing/return',
    prices: { essential: 'price50', enhanced: 'price110', signature: 'price300' },
  };
  const internalErrors = [];
  const server = api({ pool, key, ownerEmail, billing, logger: { error: (...error) => internalErrors.push(error) } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, status = 200, token, payload) {
    const response = await fetch(base + path, {
      method: payload === undefined ? 'GET' : 'POST',
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const result = await response.json();
    assert.equal(response.status, status, path + ': ' + JSON.stringify(result));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return result;
  }
  async function authenticate(email) {
    await request('/auth/request', 200, null, { email });
    await flush();
    const code = messages.findLast(message => message.to === email).text.split(': ').at(-1);
    const { token } = await request('/auth/signin', 200, null, { code });
    await request('/auth/signin', 401, null, { code });
    return token;
  }
  await request('/health');
  await request('/ready');
  const owner = await authenticate(ownerEmail);
  const professional = await authenticate('professional@example.test');
  const employer = await authenticate('employer@example.test');
  const outsider = await authenticate('outsider@example.test');
  await request('/owner/inbox', 403, professional);
  await request('/dashboard', 401);
  const bytes = Buffer.from('%PDF-1.4\nCredential fixture').toString('base64');

  async function register(token, kind, profile) {
    await request('/register', 200, token, { kind, profile: { ...profile, email: ownerEmail, role: 'owner' } });
    const me = await request('/me', 200, token);
    assert.equal(me.role, 'member');
    assert.notEqual(me.email, ownerEmail);
    await request('/dashboard', 403, token);
    await request('/owner/decision', 409, owner, { memberId: me.id, decision: 'approved', reason: 'Test' });
    await request('/credentials', 400, token, { document: Buffer.from('not a PDF!').toString('base64') });
    const { id } = await request('/credentials', 200, token, { document: bytes });
    await request('/credentials/read', 404, outsider, { id });
    assert.equal((await request('/credentials/read', 200, owner, { id })).document, bytes);
    await request('/owner/verify', 200, owner, { memberId: me.id, documentId: id });
    await request('/owner/decision', 200, owner, { memberId: me.id, decision: 'approved', reason: 'Test verified' });
    return me.id;
  }
  await register(professional, 'professional', { name: 'Candidate', profession: 'Hygienist', jurisdiction: 'ON', experience: '5 years' });
  const employerId = await register(employer, 'employer', { name: 'Recruiter', practice: 'Example', address: 'Toronto', authority: 'Owner' });
  await request('/dashboard', 403, employer);
  await flush();
  assert.ok(messages.some(message => message.to === ownerEmail && message.subject === 'Registration awaiting review'));
  const accessCode = messages.findLast(message => message.to === 'employer@example.test').text.split(': ').at(-1);
  await request('/employer/unlock', 403, employer, { code: 'incorrect' });
  await request('/employer/unlock', 200, employer, { code: accessCode });
  await request('/dashboard', 200, employer);
  const job = { title: 'Dental hygienist', profession: 'Hygienist', city: 'Toronto', description: 'Join our practice' };
  await request('/jobs', 402, employer, job);
  await request('/billing/checkout', 200, employer, { plan: 'essential' });

  async function webhook(id, type, object, expected = 200, valid = true, livemode = false) {
    const payload = JSON.stringify({ id, type, livemode, data: { object } });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
    const response = await fetch(base + '/stripe/webhook', {
      method: 'POST', body: payload, headers: { 'stripe-signature': valid ? signature : 'bad' },
    });
    assert.equal(response.status, expected, await response.text());
  }
  const checkoutObject = {
    id: 'cs_test', mode: 'subscription', client_reference_id: employerId, subscription: 'sub_test', customer: 'cus_test',
  };
  await webhook('evt_bad', 'checkout.session.completed', checkoutObject, 400, false);
  await webhook('evt_mode', 'checkout.session.completed', checkoutObject, 400, true, true);
  await webhook('evt_checkout', 'checkout.session.completed', checkoutObject);
  await request('/jobs', 402, employer, job);
  invoice.status = 'paid';
  await webhook('evt_paid', 'invoice.paid', { parent: { subscription_details: { subscription: 'sub_test' } } });
  await request('/billing/portal', 200, employer, {});
  await request('/jobs', 402, employer, { ...job, video: 'https://example.test/video' });
  const { id } = await request('/jobs', 200, employer, job);
  await webhook('evt_paid', 'invoice.paid', { subscription: 'sub_test' });
  await request('/jobs', 402, employer, job);
  assert.equal((await request('/jobs/matches', 200, employer, { id })).length, 0);
  await request('/professional/availability', 200, professional, { city: 'Toronto', skills: 'Scaling', discoverable: true });
  const matches = await request('/jobs/matches', 200, employer, { id });
  assert.equal(matches[0].score, 3);
  assert.equal(matches[0].email, undefined);
  await request('/jobs/apply', 200, professional, { id });
  await request('/jobs/apply', 200, professional, { id });
  const overview = await request('/dashboard', 200, employer);
  assert.equal(overview.applications.length, 1);
  await request('/applications/stage', 200, employer, { id: overview.applications[0].id, stage: 'shortlisted' });
  assert.equal((await request('/dashboard', 200, professional)).applications[0].stage, 'shortlisted');
  await request('/jobs/close', 200, employer, { id });
  await request('/jobs/apply', 404, professional, { id });
  item.current_period_start = item.current_period_end;
  item.current_period_end += 3000;
  await webhook('evt_renews_unpaid', 'customer.subscription.updated', { id: 'sub_test' });
  await request('/jobs', 402, employer, job);
  invoice.lines.data[0].period = { start: item.current_period_start, end: item.current_period_end };
  item.price.id = 'price110';
  invoice.lines.data[0].pricing.price_details.price = 'price110';
  await webhook('evt_enhanced', 'invoice.paid', { subscription: 'sub_test' });
  await request('/jobs', 200, employer, job);
  await request('/jobs', 200, employer, job);
  await request('/jobs', 402, employer, job);
  item.price.id = 'price300';
  await webhook('evt_unpaid_upgrade', 'customer.subscription.updated', { id: 'sub_test' });
  await request('/jobs', 402, employer, { ...job, video: 'https://example.test/video' });
  invoice.lines.data[0].pricing.price_details.price = 'price300';
  await webhook('evt_signature', 'invoice.paid', { subscription: 'sub_test' });
  await request('/jobs', 200, employer, { ...job, video: 'https://example.test/video' });
  await request('/jobs', 402, employer, { ...job, video: 'https://example.test/video2' });
  await request('/jobs', 402, employer, job);
  subscription.status = 'canceled';
  await webhook('evt_cancel', 'customer.subscription.deleted', { id: 'sub_test' });
  await request('/jobs', 402, employer, job);
  await request('/owner/decision', 200, owner, { memberId: employerId, decision: 'revoked', reason: 'Test revocation' });
  await request('/dashboard', 403, employer);
  await request('/auth/signout', 200, professional, {});
  await request('/me', 401, professional);
  assert.deepEqual(internalErrors, []);
});
