import { randomUUID } from 'node:crypto';
import { queue } from './auth.mjs';
import { canReadCredential, canReview } from './access.mjs';
import { encryptCredential, decryptCredential } from './credentials.mjs';
import { issueKey } from './keys.mjs';
import { field, requireThat } from './errors.mjs';
import { transact } from './transactions.mjs';

export async function registerMember(pool, key, actor, body) {
  const fields = {
    professional: ['name', 'profession', 'jurisdiction', 'experience'],
    employer: ['practice', 'address', 'name', 'authority'],
  };
  const { kind, profile } = body;
  requireThat(Object.hasOwn(fields, kind), 400, 'Invalid registration type');
  const clean = Object.fromEntries(fields[kind].map(name => [name, field(profile?.[name], 1000)]));
  clean.email = actor.email;
  return transact(pool, async db => {
    const result = await db.query('INSERT INTO members(id,kind,profile) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
      [actor.id, kind, clean]);
    requireThat(result.rowCount, 409, 'Registration already exists');
    await queue(db, key, actor.id, 'owner-review-required');
    await queue(db, key, actor.id, 'pending');
    return { status: 'pending' };
  });
}

export async function uploadCredential(pool, key, actor, body) {
  const encoded = field(body.document, 14_000_000);
  requireThat(/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) && encoded.length % 4 === 0, 400, 'Invalid document encoding');
  const bytes = Buffer.from(encoded, 'base64');
  requireThat(bytes.length <= 10 * 1024 * 1024 && bytes.subarray(0, 5).toString() === '%PDF-', 400, 'Upload a PDF up to 10 MB');
  return transact(pool, async db => {
    const { rows: [member] } = await db.query('SELECT status FROM members WHERE id=$1 FOR UPDATE', [actor.id]);
    requireThat(['pending', 'moreInformation'].includes(member?.status), 403, 'Credential submission is closed');
    const id = randomUUID();
    await db.query(`INSERT INTO credentials(id,applicant_id,object_key,ciphertext,media_type)
      VALUES($1::uuid,$2,$1::uuid::text,$3,'application/pdf')
      ON CONFLICT(applicant_id) WHERE ciphertext IS NOT NULL
      DO UPDATE SET id=excluded.id,object_key=excluded.object_key,ciphertext=excluded.ciphertext,
      verified_at=NULL,verified_by=NULL,created_at=now()`, [id, actor.id, encryptCredential(bytes, key)]);
    if (member.status === 'moreInformation') {
      await db.query("UPDATE members SET status='pending' WHERE id=$1", [actor.id]);
    }
    await queue(db, key, actor.id, 'owner-review-required');
    return { id };
  });
}

export async function readDocument(db, key, actor, id) {
  const { rows: [row] } = await db.query('SELECT applicant_id,ciphertext,media_type FROM credentials WHERE id=$1', [id]);
  const record = { applicantId: row?.applicant_id };
  requireThat(row?.ciphertext && canReadCredential(actor, record), 404, 'Credential unavailable');
  return { document: decryptCredential(actor, record, row.ciphertext, key).toString('base64'), mediaType: row.media_type };
}

export async function verifyDocument(pool, owner, memberId, documentId) {
  requireThat(canReview(owner), 403, 'Owner access required');
  return transact(pool, async db => {
    await db.query('SELECT id FROM members WHERE id=$1 FOR UPDATE', [memberId]);
    const result = await db.query(`UPDATE credentials SET verified_at=now(),verified_by=$1
      WHERE applicant_id=$2 AND id=$3 AND ciphertext IS NOT NULL`, [owner.id, memberId, documentId]);
    requireThat(result.rowCount, 409, 'Credential changed or is missing');
  });
}

export async function decideMember(pool, key, owner, id, { decision, reason }) {
  requireThat(canReview(owner), 403, 'Owner access required');
  requireThat(['approved', 'declined', 'moreInformation', 'revoked'].includes(decision), 400, 'Invalid decision');
  const note = field(reason, 2000);
  await transact(pool, async db => {
    const { rows: [member] } = await db.query('SELECT kind,status FROM members WHERE id=$1 FOR UPDATE', [id]);
    requireThat(member, 404, 'Registration unavailable');
    if (decision === 'approved') {
      const { rowCount } = await db.query('SELECT 1 FROM credentials WHERE applicant_id=$1 AND ciphertext IS NOT NULL AND verified_at IS NOT NULL', [id]);
      requireThat(rowCount, 409, 'Verify the current credential before approval');
    }
    const access = decision === 'approved' && member.kind === 'employer' ? issueKey() : null;
    const { rows: [updated] } = await db.query(
      'UPDATE members SET status=$1,key_version=key_version+1,key_hash=$2 WHERE id=$3 RETURNING key_version',
      [decision, access?.hash ?? null, id]);
    await db.query('INSERT INTO reviews(id,applicant_id,reviewer_id,decision,reason) VALUES($1,$2,$3,$4,$5)',
      [randomUUID(), id, owner.id, decision, note]);
    await queue(db, key, id, decision, access ? { accessCode: access.key, keyVersion: updated.key_version } : null);
  });
}

export async function reviewInbox(db, actor) {
  requireThat(canReview(actor), 403, 'Owner access required');
  return (await db.query(`SELECT m.id,m.profile,m.status,m.kind,c.id AS credential_id,c.verified_at
    FROM members m LEFT JOIN credentials c ON c.applicant_id=m.id AND c.ciphertext IS NOT NULL
    ORDER BY (m.status='pending') DESC,m.id LIMIT 200`)).rows;
}
