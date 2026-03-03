import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';

import { createApiServer } from '../src/auth-server.js';

function parseCookies(setCookieHeaders = []) {
  const jar = {};
  for (const header of setCookieHeaders) {
    const [first] = header.split(';');
    const [name, value] = first.split('=');
    jar[name] = value;
  }
  return jar;
}

async function invoke(handler, { method = 'GET', url = '/', headers = {}, json } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = { ...headers };

  let status = 200;
  let responseHeaders = {};
  let body = '';

  let resolveDone;
  const done = new Promise((resolve) => {
    resolveDone = resolve;
  });

  const res = {
    writeHead(code, hdrs = {}) {
      status = code;
      responseHeaders = { ...hdrs };
      return this;
    },
    end(chunk = '') {
      body += chunk;
      resolveDone();
    }
  };

  const p = handler(req, res);
  const raw = json ? JSON.stringify(json) : '';
  process.nextTick(() => {
    if (raw.length > 0) {
      req.emit('data', raw);
    }
    req.emit('end');
  });
  await Promise.all([p, done]);

  return {
    status,
    data: body ? JSON.parse(body) : null,
    setCookie: responseHeaders['set-cookie'] ?? []
  };
}

test('auth flow signup -> login -> me -> logout with session cookie and csrf', async () => {
  const handler = createApiServer();

  const signup = await invoke(handler, {
    method: 'POST',
    url: '/auth/signup',
    json: { email: 'User@Example.com', password: 'password123' }
  });
  assert.equal(signup.status, 201);

  const login = await invoke(handler, {
    method: 'POST',
    url: '/auth/login',
    json: { email: 'user@example.com', password: 'password123' }
  });
  assert.equal(login.status, 200);
  const cookies = parseCookies(login.setCookie);
  assert.ok(cookies.sid);
  assert.ok(cookies.csrf);

  const me = await invoke(handler, {
    url: '/auth/me',
    headers: { cookie: `sid=${cookies.sid}` }
  });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.email, 'user@example.com');

  const logout = await invoke(handler, {
    method: 'POST',
    url: '/auth/logout',
    headers: {
      cookie: `sid=${cookies.sid}; csrf=${cookies.csrf}`,
      'x-csrf-token': cookies.csrf
    }
  });
  assert.equal(logout.status, 204);

  const meAfterLogout = await invoke(handler, {
    url: '/auth/me',
    headers: { cookie: `sid=${cookies.sid}` }
  });
  assert.equal(meAfterLogout.status, 401);
});

test('auth negatives: duplicate signup, bad credentials, invalid payload, missing csrf', async () => {
  const handler = createApiServer();

  const firstSignup = await invoke(handler, {
    method: 'POST',
    url: '/auth/signup',
    json: { email: 'dup@example.com', password: 'password123' }
  });
  assert.equal(firstSignup.status, 201);

  const duplicateSignup = await invoke(handler, {
    method: 'POST',
    url: '/auth/signup',
    json: { email: 'dup@example.com', password: 'password123' }
  });
  assert.equal(duplicateSignup.status, 409);

  const badLogin = await invoke(handler, {
    method: 'POST',
    url: '/auth/login',
    json: { email: 'dup@example.com', password: 'wrong-pass' }
  });
  assert.equal(badLogin.status, 401);

  const invalidSignup = await invoke(handler, {
    method: 'POST',
    url: '/auth/signup',
    json: { email: 'not-an-email', password: '123' }
  });
  assert.equal(invalidSignup.status, 400);

  const goodLogin = await invoke(handler, {
    method: 'POST',
    url: '/auth/login',
    json: { email: 'dup@example.com', password: 'password123' }
  });
  assert.equal(goodLogin.status, 200);
  const cookies = parseCookies(goodLogin.setCookie);

  const logoutNoCsrf = await invoke(handler, {
    method: 'POST',
    url: '/auth/logout',
    headers: { cookie: `sid=${cookies.sid}; csrf=${cookies.csrf}` }
  });
  assert.equal(logoutNoCsrf.status, 403);
});
