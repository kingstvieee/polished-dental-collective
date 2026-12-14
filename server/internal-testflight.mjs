import { normalizeEmail } from './auth.mjs';

export function internalTestFlightPolicy(env, ownerEmail) {
  const mode = env.CYNDENTE_RELEASE_MODE ?? 'production';
  if (mode === 'production') return null;
  if (mode !== 'internal-testflight') throw new Error('Invalid CYNDENTÉ release mode');

  // Refuse to start if production or test payment credentials were copied here.
  if (Object.entries(env).some(([name, value]) => name.startsWith('CYNDENTE_STRIPE_') &&
      name !== 'CYNDENTE_STRIPE_MODE' && Boolean(value))) {
    throw new Error('Stripe settings are not permitted in internal TestFlight');
  }

  const members = new Set((env.CYNDENTE_INTERNAL_TEST_EMAILS ?? '').split(',')
    .map(email => email.trim()).filter(Boolean).map(normalizeEmail));
  if (!members.size || members.size > 20) throw new Error('Configure 1–20 internal test mailboxes');
  members.add(normalizeEmail(ownerEmail));
  return email => {
    try { return members.has(normalizeEmail(email)); }
    catch { return false; }
  };
}
