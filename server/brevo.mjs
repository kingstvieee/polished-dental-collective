export function brevo({ apiKey, from, fetcher = fetch }) {
  if (!apiKey || !from) throw Error('CYNDENTÉ Brevo sender settings are required');
  return async ({ id, to, subject, text }) => {
    const response = await fetcher('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', redirect: 'error',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'CYNDENTÉ', email: from },
        to: [{ email: to }], subject, textContent: text,
        headers: { IdempotencyKey: id },
      }),
      signal: AbortSignal.timeout(8000),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && typeof result.messageId === 'string' && result.messageId) return;
    // A retry can arrive after Brevo accepted the same outbox message.
    if (response.status === 400 && result.code === 'duplicate_parameter') return;
    throw Error('Email provider did not confirm delivery acceptance');
  };
}
