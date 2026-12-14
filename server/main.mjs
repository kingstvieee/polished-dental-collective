import { Pool } from 'pg';
import Stripe from 'stripe';
import { api } from './api.mjs';
import { normalizeEmail } from './auth.mjs';
import { validatePrices } from './billing.mjs';
import { deliverMail, resend } from './mail.mjs';
import { brevo } from './brevo.mjs';
import { internalTestFlightPolicy } from './internal-testflight.mjs';

function setting(name) {
  const value = process.env['CYNDENTE_' + name];
  if (!value) throw new Error('Missing CYNDENTÉ setting: ' + name);
  return value;
}

const database = setting('DATABASE_URL');
const keyHex = setting('DATA_KEY');
if (!/^[0-9a-f]{64}$/i.test(keyHex)) throw new Error('Invalid CYNDENTÉ data key');
const key = Buffer.from(keyHex, 'hex');
const ownerEmail = normalizeEmail(setting('OWNER_EMAIL'));
const internalEmail = internalTestFlightPolicy(process.env, ownerEmail);
let billing;
if (!internalEmail) {
  const stripeKey = setting('STRIPE_KEY');
  const returnUrl = new URL(setting('BILLING_RETURN_URL'));
  if (returnUrl.protocol !== 'https:') throw new Error('An HTTPS billing return URL is required');
  billing = {
    stripe: new Stripe(stripeKey, { timeout: 8000, maxNetworkRetries: 1 }),
    webhookSecret: setting('STRIPE_WEBHOOK_SECRET'),
    live: setting('STRIPE_MODE') === 'live',
    returnUrl: returnUrl.href,
    portalConfiguration: setting('STRIPE_PORTAL_CONFIGURATION'),
    prices: { essential: setting('STRIPE_PRICE_50'), enhanced: setting('STRIPE_PRICE_110'), signature: setting('STRIPE_PRICE_300') },
  };
  if (!['test', 'live'].includes(setting('STRIPE_MODE')) || !(billing.live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(stripeKey)) {
    throw new Error('Invalid Stripe mode configuration');
  }
  if (process.env.NODE_ENV === 'production' && !billing.live) throw new Error('Production requires live Stripe configuration');
}
const pool = new Pool({ connectionString: database, max: 10, connectionTimeoutMillis: 5000, statement_timeout: 15000 });
pool.on('error', () => console.error('Database pool connection failed'));
const providerSend = internalEmail && process.env.CYNDENTE_MAIL_PROVIDER === 'brevo'
  ? brevo({ apiKey: setting('BREVO_API_KEY'), from: normalizeEmail(setting('MAIL_FROM')) })
  : resend({ apiKey: setting('RESEND_API_KEY'), from: setting('MAIL_FROM') });
await pool.query('SELECT 1 FROM subscriptions LIMIT 0');
if (billing) await validatePrices(billing.stripe, billing.prices);
const send = internalEmail
  ? message => internalEmail(message.to) ? providerSend(message) : Promise.resolve()
  : providerSend;
const server = api({ pool, key, ownerEmail, billing, internalEmail, origins: (process.env.CYNDENTE_WEB_ORIGINS ?? '').split(',').filter(Boolean) });
server.listen(Number(process.env.PORT || 8080), '0.0.0.0', () => console.info('CYNDENTÉ API listening'));

let stopping = false;
let timer;
let worker;
function schedule(delay) {
  if (stopping) return;
  timer = setTimeout(() => {
    worker = deliverMail(pool, { key, ownerEmail, send })
      .then(delivered => schedule(delivered ? 25 : 1500))
      .catch(() => {
        console.error('Mail worker failed');
        schedule(5000);
      });
  }, delay);
}
schedule(0);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    stopping = true;
    clearTimeout(timer);
    server.close(async () => {
      await worker;
      await pool.end();
    });
  });
}
