import { createServer } from 'node:http';
import { actor, requestSignin, signIn, signOut, unlockEmployer } from './auth.mjs';
import { billingPortal, checkout, paymentWebhook } from './billing.mjs';
import { decideMember, readDocument, registerMember, reviewInbox, uploadCredential, verifyDocument } from './membership.mjs';
import { apply, availability, closeJob, dashboard, permit, publish, search, updateApplication } from './recruitment.mjs';
import { HttpError, requireThat, uuid } from './errors.mjs';

async function body(request, limit) {
  requireThat(Number(request.headers['content-length'] ?? 0) <= limit, 413, 'Payload too large');
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    requireThat(size <= limit, 413, 'Payload too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function json(request, limit = 16_384) {
  requireThat(request.headers['content-type']?.split(';')[0] === 'application/json', 415, 'JSON required');
  const raw = await body(request, limit);
  let data;
  try { data = JSON.parse(raw); } catch { throw new HttpError(400, 'Invalid JSON'); }
  requireThat(data && typeof data === 'object' && !Array.isArray(data), 400, 'Invalid JSON object');
  return data;
}

export function api({ pool, key, ownerEmail, billing, internalEmail, origins = [], logger = console }) {
  const rates = new Map();
  let window = 0;
  function limit(request, path, maximum) {
    const minute = Math.floor(Date.now() / 60000);
    if (minute !== window) {
      rates.clear();
      window = minute;
    }
    const ip = request.socket.remoteAddress;
    const id = ip + path;
    const count = (rates.get(id) ?? 0) + 1;
    requireThat(count <= maximum && (rates.has(id) || rates.size < 10000), 429, 'Try again later');
    rates.set(id, count);
  }
  async function route(req) {
    const path = new URL(req.url, 'http://localhost').pathname;
    const token = /^Bearer ([A-Za-z0-9_-]+)$/.exec(req.headers.authorization ?? '')?.[1];
    const endpoint = req.method + ' ' + path;
    switch (endpoint) {
      case 'GET /health':
        await pool.query('SELECT 1');
        return internalEmail ? { status: 'ok', mode: 'internal-testflight' } : { status: 'ok' };
      case 'GET /ready': {
        const { rows: [row] } = await pool.query(`SELECT EXISTS (SELECT 1 FROM outbox
          WHERE delivered_at IS NULL AND (attempts>=10 OR created_at<now()-interval '10 minutes')) AS unhealthy`);
        requireThat(row && !row.unhealthy, 503, 'Delivery queue unavailable');
        return { status: 'ok' };
      }
      case 'GET /billing/return':
        return { message: 'Return to CYNDENTÉ and refresh your dashboard.' };
      case 'POST /stripe/webhook':
        requireThat(billing, 503, 'Billing unavailable');
        await paymentWebhook(pool, billing, await body(req, 262_144), req.headers['stripe-signature']);
        return {};
      case 'POST /auth/request':
        limit(req, path, 30);
        const { email } = await json(req);
        // Use the same response for mailboxes outside the internal tester list.
        if (!internalEmail || internalEmail(email)) await requestSignin(pool, key, email);
        return {};
      case 'POST /auth/signin':
        limit(req, path, 60);
        return signIn(pool, (await json(req)).code, internalEmail);
      default:
        break;
    }
    const member = await actor(pool, token, ownerEmail);
    requireThat(member && (!internalEmail || internalEmail(member.email)), 401, 'Sign in required');
    switch (endpoint) {
      case 'GET /me':
        return member;
      case 'POST /auth/signout':
        await signOut(pool, token);
        return {};
      case 'POST /register':
        return registerMember(pool, key, member, await json(req));
      case 'POST /employer/unlock':
        limit(req, path, 30);
        limit(req, member.id, 8);
        await unlockEmployer(pool, member, token, (await json(req)).code);
        return {};
      case 'POST /credentials':
        requireThat(['pending', 'moreInformation'].includes(member.status), 403, 'Credential submission is closed');
        limit(req, member.id, 8);
        return uploadCredential(pool, key, member, await json(req, 14_000_100));
      case 'POST /credentials/read':
        return readDocument(pool, key, member, uuid((await json(req)).id));
      case 'GET /owner/inbox':
        return reviewInbox(pool, member);
      case 'POST /owner/verify': {
        const data = await json(req);
        await verifyDocument(pool, member, uuid(data.memberId), uuid(data.documentId));
        return {};
      }
      case 'POST /owner/decision': {
        const data = await json(req);
        await decideMember(pool, key, member, uuid(data.memberId), data);
        return {};
      }
      case 'GET /dashboard':
        return dashboard(pool, member);
      case 'POST /professional/availability':
        await availability(pool, member, await json(req));
        return {};
      case 'POST /jobs':
        return publish(pool, member, await json(req));
      case 'POST /jobs/close':
        await closeJob(pool, member, uuid((await json(req)).id));
        return {};
      case 'POST /jobs/apply':
        await apply(pool, member, uuid((await json(req)).id));
        return {};
      case 'POST /jobs/matches':
        return search(pool, member, uuid((await json(req)).id));
      case 'POST /applications/stage': {
        const data = await json(req);
        await updateApplication(pool, member, uuid(data.id), data.stage);
        return {};
      }
      case 'POST /billing/checkout':
        permit(member, 'employer');
        requireThat(billing, 503, 'Billing unavailable');
        return checkout(pool, billing, member, (await json(req)).plan);
      case 'POST /billing/portal':
        permit(member, 'employer');
        requireThat(billing, 503, 'Billing unavailable');
        return billingPortal(pool, billing, member);
      default:
        throw new HttpError(404, 'Endpoint unavailable');
    }
  }

  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Vary', 'Origin');
    if (origins.includes(req.headers.origin)) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    try {
      res.end(JSON.stringify(await route(req)));
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 503;
      if (status >= 500) logger.error('API request failed', { status, code: error.code ?? null });
      res.writeHead(status, status === 413 ? { Connection: 'close' } : undefined);
      res.end(JSON.stringify({ error: error instanceof HttpError ? error.message : 'Service unavailable' }));
    }
  });
}
