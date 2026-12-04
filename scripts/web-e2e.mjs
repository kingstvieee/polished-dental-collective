import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { api } from '../server/api.mjs';
import { deliverMail } from '../server/mail.mjs';
import { migrate } from '../server/migrate.mjs';
import { testPool } from '../server/test-support/database.mjs';

const frontend = resolve(process.argv[2] ?? 'dist');
const origin = 'https://cyndente.test';
const { pool, close } = await testPool();
const key = randomBytes(32);
const ownerEmail = 'owner@example.test';
const messages = [];
const send = async (mail) => { messages.push(mail); };
const server = api({ pool, key, ownerEmail });
let browser;
try {
  await migrate(pool);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  browser = await chromium.launch({
    executablePath: process.env.CYNDENTE_CHROMIUM || undefined,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error); });
  const types = { '.html': 'text/html', '.js': 'application/javascript', '.mp4': 'video/mp4' };
  await page.route(origin + '/**', async route => {
    const request = route.request();
    const path = decodeURIComponent(new URL(request.url()).pathname);
    const file = resolve(frontend, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(frontend + sep)) return route.abort();
    const bytes = await readFile(file).catch(() => null);
    if (bytes) return route.fulfill({ body: bytes, contentType: types[extname(file)] ?? 'application/octet-stream' });
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: request.method(), headers: request.headers(), body: request.postDataBuffer() ?? undefined,
    });
    return route.fulfill({ status: response.status, body: await response.text(), contentType: 'application/json' });
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const entry = () => button('Enter dental professionals');
  await page.goto(origin);
  if (process.env.CYNDENTE_E2E_VIDEO === '1') {
    await page.locator('video').first().waitFor({ state: 'attached', timeout: 7000 }).catch(async error => {
      console.error('Startup text:', await page.locator('body').innerText());
      throw error;
    });
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0);
    await button('Unmute introduction').click();
    await page.waitForFunction(() => document.querySelector('video')?.muted === false);
    await button('Mute introduction').click();
    await page.waitForFunction(() => document.querySelector('video')?.muted === true);
    await button('Skip introduction').click();
    await entry().waitFor();
    await page.reload();
    await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
    await page.locator('video').first().evaluate(video => { video.currentTime = video.duration - 0.3; });
    await entry().waitFor();
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await entry().waitFor();
  assert.equal(await page.locator('video').count(), 0);
  await button('Enter dental professionals').click();
  await page.getByLabel('Email address').fill('browser@example.test');
  await button('Send sign-in code').click();
  await page.getByText('Check your email for a sign-in code.').waitFor({ timeout: 6000 }).catch(async error => {
    console.error('Sign-in text:', await page.locator('body').innerText());
    throw error;
  });
  while (await deliverMail(pool, { key, ownerEmail, send })) {}
  const code = messages.find(message => message.to === 'browser@example.test').text.split(': ').at(-1);
  await page.getByLabel('Email sign-in code').fill(code);
  await button('Sign in').click();
  await page.getByLabel('Full name').fill('Browser Candidate');
  await page.getByLabel('Profession', { exact: true }).fill('Hygienist');
  await page.getByLabel('Licensing jurisdiction').fill('Ontario');
  await page.getByLabel('Professional experience').fill('Five years');
  await button('Continue to credential submission').click();
  await page.getByRole('heading', { name: 'Pending owner review' }).waitFor();
  const chooser = page.waitForEvent('filechooser');
  await button('Choose credential PDF').click();
  await (await chooser).setFiles({
    name: 'credential.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nBrowser test'),
  });
  await page.getByText('Credential submitted for review.').waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Professional dashboard' }).count(), 0);
  await button('Sign out').click();
  await entry().waitFor();
  assert.deepEqual(errors, []);
  console.info('Web end-to-end passed: entrance, registration, PDF submission, access lock, sign-out');
} finally {
  await browser?.close();
  if (server.listening) await new Promise(resolve => server.close(resolve));
  await close();
}
