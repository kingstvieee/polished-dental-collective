import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { encryptCredential } from './credentials.mjs';
import { requireThat, field } from './errors.mjs';
import { verifyKey } from './keys.mjs';
import { transact } from './transactions.mjs';

const secret = () => randomBytes(24).toString('base64url');
const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{32}$/.test(value);
const digest = value => createHash('sha256').update(value).digest('hex');

export function normalizeEmail(value) {
  const email = field(value, 254).toLowerCase();
  requireThat(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 400, 'Invalid email');
  return email;
}

export async function queue(db, key, recipient, event, payload = null) {
  const encrypted = payload === null ? null : encryptCredential(Buffer.from(JSON.stringify(payload)), key);
  await db.query('INSERT INTO outbox(id,recipient_id,event,payload) VALUES($1,$2,$3,$4)',
    [randomUUID(), recipient, event, encrypted]);
}

export async function requestSignin(pool, key, value) {
  const email = normalizeEmail(value);
  await transact(pool, async db => {
    const { rows: [account] } = await db.query(
      'INSERT INTO accounts(id,email) VALUES($1,$2) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id',
      [randomUUID(), email]);
    const { rowCount } = await db.query(
      "SELECT 1 FROM signin_challenges WHERE account_id=$1 AND created_at > now()-interval '1 minute'", [account.id]);
    if (rowCount) return;
    const code = secret();
    await db.query("INSERT INTO signin_challenges(digest,account_id,expires_at) VALUES($1,$2,now()+interval '15 minutes')",
      [digest(code), account.id]);
    await queue(db, key, account.id, 'signin', { code });
  });
}

export async function signIn(pool, code, internalEmail) {
  requireThat(validToken(code), 401, 'Invalid or expired sign-in code');
  return transact(pool, async db => {
    const { rows: [challenge] } = await db.query(
      'UPDATE signin_challenges SET expires_at=now() WHERE digest=$1 AND expires_at>now() RETURNING account_id', [digest(code)]);
    requireThat(challenge, 401, 'Invalid or expired sign-in code');
    if (internalEmail) {
      const { rows: [account] } = await db.query('SELECT email FROM accounts WHERE id=$1', [challenge.account_id]);
      requireThat(account && internalEmail(account.email), 401, 'Invalid or expired sign-in code');
    }
    const token = secret();
    await db.query("INSERT INTO sessions(digest,account_id,expires_at) VALUES($1,$2,now()+interval '12 hours')",
      [digest(token), challenge.account_id]);
    return { token };
  });
}

export async function actor(db, token, ownerEmail) {
  if (!validToken(token)) return null;
  const { rows: [row] } = await db.query(`SELECT a.id,a.email,m.kind,m.status,m.key_version,
    m.discoverable,s.key_version AS session_version FROM sessions s JOIN accounts a ON a.id=s.account_id
    LEFT JOIN members m ON m.id=a.id WHERE s.digest=$1 AND s.expires_at>now()`, [digest(token)]);
  if (!row) return null;
  return {
    id: row.id, email: row.email, role: row.email === ownerEmail ? 'owner' : 'member',
    kind: row.kind, status: row.status, discoverable: row.discoverable,
    keyVersion: row.key_version,
    keyVerified: row.session_version !== null && row.session_version === row.key_version,
  };
}

export async function unlockEmployer(pool, member, token, code) {
  await transact(pool, async db => {
    const { rows: [row] } = await db.query(
      "SELECT key_hash,key_version FROM members WHERE id=$1 AND kind='employer' AND status='approved' FOR UPDATE", [member.id]);
    requireThat(row && verifyKey(code, row.key_hash), 403, 'Invalid access code or account');
    await db.query('UPDATE sessions SET key_version=$1 WHERE digest=$2 AND expires_at>now()',
      [row.key_version, digest(token)]);
  });
}

export async function signOut(db, token) {
  if (validToken(token)) await db.query('DELETE FROM sessions WHERE digest=$1', [digest(token)]);
}
