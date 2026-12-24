import { test, before, beforeEach, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import vm from 'node:vm';
import express from 'express';
import { hashPassword } from '../src/lib/security.ts';

// Exercise the actual Express routes and Apps Script together, with no real
// mail provider, production credentials, local user data or database access.
const localFetch = globalThis.fetch;
const temp = mkdtempSync(join(tmpdir(), 'scholaris-mail-'));
const webhook = 'https://example.invalid/exec';
const secret = 'test-only-webhook-secret';
const password = 'ExamplePassword2040';
const messages = [];
let server, base, store, script, failure, quota, attempts;
let onSessionWatchStarted;

before(async () => {
  // A real chdir lets compiler subprocesses keep the temp directory locked on Windows.
  const cwd = mock.method(process, 'cwd', () => temp);
  Object.assign(process.env, {
    DB_HOST: '', DB_NAME: '', DB_USER: '', DB_PASSWORD: '', DB_PORT: '',
    BREVO_API_KEY: '', RENDER: 'true', EMAIL_WEBHOOK_URL: webhook,
    EMAIL_WEBHOOK_SECRET: secret, EMAIL_REPLY_TO: 'support@example.org',
    SESSION_SECRET: 'local-testing-only-do-not-deploy-this',
  });
  const { getDbPool } = await import('../server/db.ts');
  mock.method(getDbPool(), 'query', async () => { throw new Error('Test with local storage'); });
  const { createDbRouter } = await import('../server/dbRoutes.ts');
  const { attachAuthSession } = await import('../server/authSession.ts');
  cwd.mock.restore();
  const { SECURE_STORAGE_DIR } = await import('../server/fileSecurity.ts');
  assert.equal(SECURE_STORAGE_DIR, join(temp, 'private_storage', 'secure_uploads'));
  store = (await import('../server/localStore.ts')).getLocalStore();

  script = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => secret }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: text => ({ setMimeType: () => text }),
    },
    MailApp: {
      getRemainingDailyQuota: () => quota,
      sendEmail: message => messages.push(message),
    },
  };
  vm.runInNewContext(readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8'), script);
  mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, webhook);
    attempts++;
    if (failure) return Response.json(failure);
    return new Response(script.doPost({ postData: { contents: options.body } }), {
      headers: { 'content-type': 'application/json' },
    });
  });
  const app = express();
  app.use(express.json(), attachAuthSession, (req, _res, next) => {
    next();
    if (req.path === '/auth/session' && req.query.watch === '1') onSessionWatchStarted?.();
  }, createDbRouter());
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(() => {
  messages.length = 0;
  attempts = 0;
  failure = null;
  quota = 10;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  mock.restoreAll();
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
});

async function post(path, body, token, expectedStatus = 200) {
  const res = await localFetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  assert.equal(res.status, expectedStatus, json.error);
  return json;
}

async function humanProof() {
  const { challengeToken, prompt } = await (await localFetch(base + '/auth/human-challenge')).json();
  const [a, b] = prompt.match(/\d+/g).map(Number);
  await wait(375);
  return { challengeToken, challengeAnswer: String(a + b) };
}

async function register(id, options = {}) {
  const passwordHash = await hashPassword(password);
  return post('/users', {
    id, name: 'Test Student', email: id + '@example.org', role: 'student', passwordHash,
    ...(id === 'mobile' && { password: passwordHash }), ...options,
  });
}

function mobileLogin(email) {
  return post('/auth/verify-credentials', { identifier: email, password, clientPlatform: 'mobile' });
}

test('Android session checks keep active users signed in and reject inactive accounts', async () => {
  const id = 'session-poll';
  const email = id + '@example.org';
  await register(id, { studentIdNumber: 'STU-2026-7901' });
  const { sessionToken } = await mobileLogin(email);
  assert.ok(sessionToken);
  const headers = { authorization: `Bearer ${sessionToken}` };

  const response = await localFetch(base + '/auth/session', { headers });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const { success, authenticated, user } = await response.json();
  assert.equal(success, true);
  assert.equal(authenticated, true);
  assert.equal(user.id, id);
  assert.equal(user.studentIdNumber, 'STU-2026-7901');
  assert.equal(user.passwordHash, undefined);

  process.env.DB_HOST = 'unavailable.invalid';
  try {
    assert.equal((await localFetch(base + '/auth/session', { headers })).status, 503);
  } finally {
    process.env.DB_HOST = '';
  }

  store.users.find(account => account.id === id).status = 'inactive';
  assert.equal((await localFetch(base + '/auth/session', { headers })).status, 401);
  assert.equal((await localFetch(base + '/auth/session')).status, 401);
});

test('admin deletion immediately ends pending session checks for students and teachers', async () => {
  const { issueSessionToken } = await import('../server/authSession.ts');
  const admin = issueSessionToken({ id: 'admin', email: 'admin@example.org', role: 'admin' });

  for (const role of ['student', 'faculty']) {
    const id = `delete-${role}`;
    const email = `${id}@example.org`;
    store.users.push({ id, email, name: id, role, status: 'active' });
    const token = issueSessionToken({ id, email, role });
    const headers = { authorization: `Bearer ${token}` };
    assert.equal((await localFetch(base + '/auth/session', { headers })).status, 200);

    const started = new Promise(resolve => { onSessionWatchStarted = resolve; });
    const controller = new AbortController();
    const watcher = localFetch(base + '/auth/session?watch=1', {
      headers, signal: controller.signal,
    });
    try {
      await Promise.race([started, watcher.then(() => assert.fail('Session watch ended before deletion'))]);
      const deletion = await localFetch(base + `/users/${id}`, {
        method: 'DELETE', headers: { authorization: `Bearer ${admin}` },
      });
      assert.equal(deletion.status, 200);
      const response = await Promise.race([watcher, wait(3000, null, { signal: controller.signal })]);
      assert.equal(response?.status, 401);
      assert.equal((await response.json()).authenticated, false);
      assert.equal((await localFetch(base + '/login-sessions', { headers })).status, 401);
    } finally {
      controller.abort();
      onSessionWatchStarted = undefined;
    }
  }
});

test('registration rejects a real duplicate and distinguishes a recovery address', async () => {
  await register('existing', { alternateEmail: 'recovery-address@example.org' });
  for (const [email, reason] of [
    [' EXISTING@Example.org ', /email already exists/],
    ['Recovery-Address@example.org', /recovery address/],
  ]) {
    const result = await post('/users', { id: 'retry', name: 'Test User', email, password }, null, 409);
    assert.match(result.error, reason);
    assert.equal(result.sessionToken, undefined);
  }
  assert.equal(messages.length, 1);
});

test('a configured database outage never consults or creates a local signup', async () => {
  await register('stale');
  process.env.DB_HOST = 'unavailable.invalid';
  try {
    for (const email of ['stale@example.org', 'new@example.org']) {
      const result = await post('/users', { id: 'outage', name: 'Test User', email, password }, null, 503);
      assert.match(result.error, /database/);
      assert.equal(result.sessionToken, undefined);
    }
    assert.equal(store.users.some(u => u.id === 'outage'), false);
    assert.equal(messages.length, 1);
  } finally {
    process.env.DB_HOST = '';
  }
});

for (const client of ['web', 'mobile']) {
  test(`${client} registration and sign-in each send one email to the account owner`, async () => {
    const email = client + '@example.org';
    const registration = await register(client);
    assert.equal(registration.welcomeEmailSent, true);
    assert.match(messages[0].htmlBody, /Welcome/);
    assert.equal(messages[0].replyTo, 'support@example.org');
    await post('/auth/login-event', { userId: client, userEmail: 'other@example.org' }, registration.sessionToken);
    assert.equal(messages.length, 1);
    const login = client === 'mobile' ? await mobileLogin(email)
      : await post('/auth/verify-credentials', { identifier: email, password, ...await humanProof() });
    assert.equal(login.valid, true);
    await post('/auth/login-event', { userId: client }, login.sessionToken);
    assert.deepEqual(messages.map(m => m.to), [email, email]);
    assert.match(messages[1].subject, /Account sign-in/);
  });
}

test('a new IP/device requires clicking Verify Login email link (Discord style) and trusts switching verified accounts without repeating', async () => {
  const id = 'new-location';
  const email = `${id}@example.org`;
  await register(id);
  store.loginSessions.unshift({ user_id: id, user_email: email,
    ip_address: '192.0.2.1', user_agent: 'undici' });

  const login = await post('/auth/verify-credentials', {
    identifier: email,
    password,
    clientPlatform: 'mobile',
    deviceToken: 'phone-alpha-1',
  });
  assert.equal(login.newLoginLocation, true);
  assert.equal(login.requiresTwoFactor, false);
  assert.equal(login.requiresEmailVerification, true);
  assert.equal(login.error, 'New login location detected, please check your e-mail.');
  assert.equal(login.sessionToken, undefined);
  assert.equal(messages.length, 2);
  assert.equal(messages[1].to, email);
  assert.equal(messages[1].subject, 'Verify Scholaris Login from New Location');
  assert.match(messages[1].body, /Verify Login:/);
  assert.match(messages[1].body, /IP Address:/);
  assert.doesNotMatch(messages[1].body, /Discord/i);

  // Before clicking Verify Login link, status check returns approved: false
  const beforeApprove = await (await localFetch(`${base}/auth/verify-login-location/status?challengeId=${encodeURIComponent(login.challengeId)}`)).json();
  assert.equal(beforeApprove.approved, false);

  // Extract one-click verify URL from email and visit it
  const verifyUrlMatch = messages[1].body.match(/Verify Login:\s*(\S+)/);
  assert.ok(verifyUrlMatch, 'Expected Verify Login URL in email');
  const approvePage = await localFetch(verifyUrlMatch[1]);
  assert.equal(approvePage.status, 200);
  assert.match(await approvePage.text(), /Login Location Verified/);

  // Status poll now returns sessionToken once, then consumes challengeId
  const verified = await (await localFetch(`${base}/auth/verify-login-location/status?challengeId=${encodeURIComponent(login.challengeId)}`)).json();
  assert.equal(verified.approved, true);
  assert.equal(verified.valid, true);
  assert.ok(verified.sessionToken);

  const replay = await localFetch(`${base}/auth/verify-login-location/status?challengeId=${encodeURIComponent(login.challengeId)}`);
  assert.equal(replay.status, 404);

  // Repeated logins with same trusted deviceToken succeed cleanly without prompting again
  const familiar = await post('/auth/verify-credentials', {
    identifier: email,
    password,
    clientPlatform: 'mobile',
    deviceToken: 'phone-alpha-1',
  });
  assert.equal(familiar.requiresTwoFactor, false);
  assert.equal(familiar.requiresEmailVerification, false);
  assert.ok(familiar.sessionToken);

  // Switching to an unverified deviceToken or returning after >30 days triggers verification again
  const expiredTs = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString();
  store.trustedDevices = store.trustedDevices.map((d) =>
    d.userId === id ? { ...d, verifiedAt: expiredTs, expiresAt: expiredTs } : d
  );
  store.loginSessions = store.loginSessions.map((s) =>
    s.user_id === id ? { ...s, login_at: expiredTs } : s
  );
  const afterLongBreak = await post('/auth/verify-credentials', {
    identifier: email,
    password,
    clientPlatform: 'mobile',
    deviceToken: 'phone-alpha-1',
  });
  assert.equal(afterLongBreak.newLoginLocation, true);
  assert.equal(afterLongBreak.requiresEmailVerification, true);
});

test('a new-location sign-in waits if email delivery fails', async () => {
  const id = 'location-email-unavailable';
  const email = `${id}@example.org`;
  await register(id);
  store.loginSessions.unshift({ user_id: id, user_email: email, ip_address: '192.0.2.2' });
  failure = { success: true, sent: false, error: 'MAIL_AUTHORIZATION_REQUIRED' };
  const login = await post('/auth/verify-credentials', { identifier: email, password, clientPlatform: 'mobile' }, null, 502);
  assert.equal(login.sessionToken, undefined);
  assert.equal(login.challengeId, undefined);
  assert.match(login.error, /send the login verification email/);
});

test('new-location email verification does not replace configured Telegram verification', async () => {
  const id = 'location-telegram';
  const email = `${id}@example.org`;
  await register(id, { twoFactorEnabled: true, twoFactorMethod: 'telegram' });
  store.loginSessions.unshift({ user_id: id, user_email: email, ip_address: '192.0.2.3' });
  const login = await mobileLogin(email);
  assert.equal(login.newLoginLocation, true);
  assert.equal(login.sessionToken, undefined);
  const code = messages[1].body.match(/\b\d{6}\b/)[0];
  // No Telegram destination is configured for this fixture.
  const verification = await post('/auth/verify-login-2fa', { challengeId: login.challengeId, code }, null, 502);
  assert.equal(verification.sessionToken, undefined);
  assert.equal(messages.length, 2);
});

test('two-factor sign-in sends the login notice only after code verification', async () => {
  await register('two-factor', { twoFactorEnabled: true, twoFactorMethod: 'email' });
  const login = await mobileLogin('two-factor@example.org');
  assert.equal(login.requiresTwoFactor, true);
  assert.equal(messages.length, 2);
  const code = messages[1].body.match(/\b\d{6}\b/)[0];
  const verified = await post('/auth/verify-login-2fa', { challengeId: login.challengeId, code });
  assert.equal(verified.valid, true);
  assert.equal(messages.length, 3);
  assert.match(messages[2].subject, /Account sign-in/);
});

test('Google permission errors stay private and a failed reset can be retried immediately', async () => {
  failure = { success: false, error: 'Exception: The script does not have permission https://mail.google.com/' };
  const email = 'recovery@example.org';
  const registration = await register('recovery');
  assert.equal(registration.success, true);
  assert.equal(registration.welcomeEmailSent, false);
  assert.doesNotMatch(registration.welcomeEmailError, /Exception|google/);
  assert.equal((await mobileLogin(email)).valid, true);
  const result = await post('/auth/forgot-password-request', { email, ...await humanProof() }, null, 502);
  assert.equal(result.emailSent, false);
  assert.equal(result.code, 'EMAIL_DELIVERY_FAILED');
  assert.doesNotMatch(result.error, /Exception|permission|google/);
  assert.equal(messages.length, 0);
  assert.equal(attempts, 3);
  failure = null;
  const reset = await post('/auth/forgot-password-request', { email, ...await humanProof() });
  assert.equal(reset.emailSent, true);
  const code = messages[0].body.match(/\b\d{6}\b/)[0];
  assert.equal((await post('/auth/forgot-password-verify', { email, code })).valid, true);
  const changed = await post('/auth/forgot-password-confirm', { email, code, newPassword: 'ChangedPassword2050' });
  assert.equal(changed.success, true);
  assert.match(messages[1].subject, /Password updated/);
  assert.equal((await post('/auth/forgot-password-verify', { email, code }, null, 400)).valid, false);
});

test('a failed email-only 2FA request does not trigger a second send or issue a session', async () => {
  await register('failed-2fa', { twoFactorEnabled: true, twoFactorMethod: 'email' });
  failure = { success: true, sent: false, error: 'MAIL_AUTHORIZATION_REQUIRED' };
  const result = await post('/auth/verify-credentials', {
    identifier: 'failed-2fa@example.org', password, clientPlatform: 'mobile',
  }, null, 502);
  assert.equal(result.valid, false);
  assert.equal(result.sessionToken, undefined);
  assert.equal(attempts, 2); // welcome plus one attempted OTP
  assert.equal(messages.length, 1);
});

test('the webhook rejects invalid secrets, recipient lists and exhausted quota', () => {
  const send = (fields) => JSON.parse(script.doPost({ postData: { contents: JSON.stringify({
    secret, to: 'user@example.org', subject: 'Test', text: 'Test', ...fields,
  }) } }));
  assert.equal(send({ secret: '' }).error, 'WEBHOOK_UNAUTHORIZED');
  assert.equal(send({ to: 'a@example.org,b@example.org' }).error, 'INVALID_MESSAGE');
  quota = 0;
  assert.equal(send({}).error, 'MAIL_QUOTA_EXCEEDED');
  assert.equal(messages.length, 0);
});
