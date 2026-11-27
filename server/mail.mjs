import { decryptCredential } from './credentials.mjs';
import { transact } from './transactions.mjs';

const messages = {
  'owner-review-required': ['Registration awaiting review', 'A new registration is waiting in your CYNDENTÉ review inbox.'],
  pending: ['Registration received', 'Your CYNDENTÉ registration is pending owner review.'],
  approved: ['Registration approved', 'Your CYNDENTÉ account has been approved.'],
  declined: ['Registration decision', 'Your CYNDENTÉ registration was declined.'],
  moreInformation: ['More information required', 'Open CYNDENTÉ to update the documentation for your application.'],
  revoked: ['Access revoked', 'Your CYNDENTÉ network access has been revoked.'],
};

export function resend({ apiKey, from }) {
  return async ({ id, to, subject, text }) => {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json', 'Idempotency-Key': id },
      body: JSON.stringify({ from, to, subject, text }), signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Email provider rejected delivery');
  };
}

export function deliverMail(pool, { key, ownerEmail, send }) {
  return transact(pool, async db => {
    const { rows: [row] } = await db.query(`SELECT o.*,a.email,m.key_version FROM outbox o
      LEFT JOIN accounts a ON a.id=o.recipient_id LEFT JOIN members m ON m.id=o.recipient_id
      WHERE o.delivered_at IS NULL AND o.attempts<10 AND o.next_attempt_at<=now()
      ORDER BY o.next_attempt_at,o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`);
    if (!row) return false;
    try {
      const expired = row.event === 'signin' && Date.now() - new Date(row.created_at).getTime() >= 15 * 60_000;
      const to = row.event === 'owner-review-required' ? ownerEmail : row.email;
      const data = row.payload && JSON.parse(decryptCredential(
        { role: 'owner' }, { applicantId: row.recipient_id }, row.payload, key).toString());
      let [subject, text] = messages[row.event] ?? [];
      if (row.event === 'signin') {
        subject = 'Your CYNDENTÉ sign-in code';
        text = `Enter this one-time code in the app within 15 minutes: ${data.code}`;
      }
      if (data?.accessCode && data.keyVersion === row.key_version) text += `\nEmployer access code: ${data.accessCode}`;
      if (!expired && to && subject) await send({ id: row.id, to, subject, text });
      await db.query('UPDATE outbox SET delivered_at=now(),payload=NULL,attempts=attempts+1 WHERE id=$1', [row.id]);
    } catch {
      await db.query(`UPDATE outbox SET attempts=attempts+1,
        next_attempt_at=now()+interval '30 seconds'*power(2,least(attempts,6)) WHERE id=$1`, [row.id]);
    }
    return true;
  });
}
