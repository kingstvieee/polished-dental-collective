import { randomUUID } from 'node:crypto';
import { canAccess } from './access.mjs';
import { consumePosting, subscriptionDetails } from './billing.mjs';
import { field, requireThat } from './errors.mjs';
import { transact } from './transactions.mjs';

export function permit(actor, kind) {
  requireThat(canAccess(actor) && actor.kind === kind, 403, 'Network access locked');
}

async function lockMember(db, actor) {
  const { rows: [member] } = await db.query('SELECT status,key_version FROM members WHERE id=$1 FOR UPDATE', [actor.id]);
  requireThat(member?.status === 'approved' && member.key_version === actor.keyVersion, 403, 'Network access locked');
}

export async function publish(pool, actor, body) {
  permit(actor, 'employer');
  const details = {
    title: field(body.title), profession: field(body.profession), city: field(body.city),
    description: field(body.description, 6000),
  };
  if (body.video) {
    const value = field(body.video, 1000);
    let url;
    try { url = new URL(value); } catch { /* validated below */ }
    requireThat(url?.protocol === 'https:' && !url.username && !url.password, 400, 'Invalid HTTPS video URL');
    details.video = url.href;
  }
  return transact(pool, async db => {
    await lockMember(db, actor);
    await consumePosting(db, actor.id, Boolean(details.video));
    const id = randomUUID();
    await db.query('INSERT INTO jobs(id,employer_id,details) VALUES($1,$2,$3)', [id, actor.id, details]);
    return { id };
  });
}

export async function closeJob(pool, actor, id) {
  permit(actor, 'employer');
  return transact(pool, async db => {
    await lockMember(db, actor);
    const result = await db.query('UPDATE jobs SET active=false WHERE id=$1 AND employer_id=$2', [id, actor.id]);
    requireThat(result.rowCount, 404, 'Listing unavailable');
  });
}

export async function apply(pool, actor, id) {
  permit(actor, 'professional');
  return transact(pool, async db => {
    await lockMember(db, actor);
    const { rows: [job] } = await db.query(`SELECT j.id FROM jobs j JOIN members m ON m.id=j.employer_id
      WHERE j.id=$1 AND j.active AND m.status='approved' FOR UPDATE OF j`, [id]);
    requireThat(job, 404, 'Listing unavailable');
    await db.query(`INSERT INTO applications(id,job_id,professional_id) VALUES($1,$2,$3)
      ON CONFLICT(job_id,professional_id) DO NOTHING`, [randomUUID(), id, actor.id]);
  });
}

export async function updateApplication(pool, actor, id, stage) {
  permit(actor, 'employer');
  requireThat(['reviewing', 'shortlisted', 'declined', 'hired'].includes(stage), 400, 'Invalid application stage');
  return transact(pool, async db => {
    await lockMember(db, actor);
    const result = await db.query(`UPDATE applications a SET stage=$1 FROM jobs j
      WHERE a.job_id=j.id AND j.employer_id=$2 AND a.id=$3`, [stage, actor.id, id]);
    requireThat(result.rowCount, 404, 'Application unavailable');
  });
}

export async function availability(db, actor, body) {
  permit(actor, 'professional');
  requireThat(typeof body.discoverable === 'boolean', 400, 'Invalid visibility');
  const city = field(body.city);
  const skills = field(body.skills, 1000).split(',').map(skill => skill.trim()).filter(Boolean).slice(0, 20);
  const result = await db.query(`UPDATE members SET discoverable=$1,profile=profile || $2::jsonb
    WHERE id=$3 AND status='approved' AND key_version=$4`, [body.discoverable, JSON.stringify({ city, skills }), actor.id, actor.keyVersion]);
  requireThat(result.rowCount, 403, 'Network access locked');
}

export async function search(db, actor, id) {
  permit(actor, 'employer');
  const { rows: [job] } = await db.query('SELECT details FROM jobs WHERE id=$1 AND employer_id=$2', [id, actor.id]);
  requireThat(job, 404, 'Listing unavailable');
  return (await db.query(`SELECT id,profile->>'profession' AS profession, profile->>'city' AS city, profile->'skills' AS skills,
    (CASE WHEN lower(profile->>'profession')=lower($1) THEN 2 ELSE 0 END +
     CASE WHEN lower(profile->>'city')=lower($2) THEN 1 ELSE 0 END) AS score
    FROM members WHERE kind='professional' AND status='approved' AND discoverable=true
    AND (lower(profile->>'profession')=lower($1) OR lower(profile->>'city')=lower($2))
    ORDER BY score DESC,id LIMIT 100`, [job.details.profession, job.details.city])).rows;
}

export async function dashboard(db, actor) {
  if (actor.kind === 'professional') {
    permit(actor, 'professional');
    const { rows: [member] } = await db.query('SELECT profile,discoverable FROM members WHERE id=$1', [actor.id]);
    const { rows: jobs } = await db.query(`SELECT j.id,j.details FROM jobs j JOIN members m ON m.id=j.employer_id
      WHERE j.active AND m.status='approved' ORDER BY j.id LIMIT 200`);
    const { rows: applications } = await db.query(`SELECT j.id AS job_id,j.details->>'title' AS title,a.stage
      FROM applications a JOIN jobs j ON j.id=a.job_id WHERE a.professional_id=$1 ORDER BY a.id LIMIT 200`, [actor.id]);
    return { jobs, applications, profile: { city: member.profile.city, skills: member.profile.skills, discoverable: member.discoverable } };
  }
  permit(actor, 'employer');
  const { rows: jobs } = await db.query('SELECT id,details,active FROM jobs WHERE employer_id=$1 ORDER BY id LIMIT 200', [actor.id]);
  const { rows: applications } = await db.query(`SELECT a.id,a.stage,j.details->>'title' AS title,
    m.profile->>'name' AS name,m.profile->>'profession' AS profession
    FROM applications a JOIN jobs j ON j.id=a.job_id JOIN members m ON m.id=a.professional_id
    WHERE j.employer_id=$1 AND m.status='approved' ORDER BY a.id LIMIT 200`, [actor.id]);
  return { jobs, applications, subscription: await subscriptionDetails(db, actor.id) };
}
