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

test('owner can invite member and invited member can join family', async () => {
  const handler = createApiServer();

  await invoke(handler, {
    method: 'POST',
    url: '/auth/signup',
    json: { email: 'owner@example.com', password: 'password123' }
  });
  await invoke(handler, {
    method: 'POST',
    url: '/auth/signup',
    json: { email: 'member@example.com', password: 'password123' }
  });

  const ownerLogin = await invoke(handler, {
    method: 'POST',
    url: '/auth/login',
    json: { email: 'owner@example.com', password: 'password123' }
  });
  assert.equal(ownerLogin.status, 200);
  const ownerCookies = parseCookies(ownerLogin.setCookie);

  const createFamily = await invoke(handler, {
    method: 'POST',
    url: '/families',
    headers: {
      cookie: `sid=${ownerCookies.sid}; csrf=${ownerCookies.csrf}`,
      'x-csrf-token': ownerCookies.csrf
    },
    json: { name: 'Yushchenko Family' }
  });
  assert.equal(createFamily.status, 201);
  assert.ok(createFamily.data.family.id);

  const invite = await invoke(handler, {
    method: 'POST',
    url: '/families/invitations',
    headers: {
      cookie: `sid=${ownerCookies.sid}; csrf=${ownerCookies.csrf}`,
      'x-csrf-token': ownerCookies.csrf
    },
    json: {
      familyId: createFamily.data.family.id,
      email: 'member@example.com'
    }
  });
  assert.equal(invite.status, 201);
  assert.ok(invite.data.inviteToken);

  const memberLogin = await invoke(handler, {
    method: 'POST',
    url: '/auth/login',
    json: { email: 'member@example.com', password: 'password123' }
  });
  assert.equal(memberLogin.status, 200);
  const memberCookies = parseCookies(memberLogin.setCookie);

  const join = await invoke(handler, {
    method: 'POST',
    url: '/families/join',
    headers: {
      cookie: `sid=${memberCookies.sid}; csrf=${memberCookies.csrf}`,
      'x-csrf-token': memberCookies.csrf
    },
    json: { inviteToken: invite.data.inviteToken }
  });
  assert.equal(join.status, 200);
  assert.equal(join.data.family.id, createFamily.data.family.id);
  assert.equal(join.data.role, 'member');

  const memberFamilies = await invoke(handler, {
    method: 'GET',
    url: '/families/me',
    headers: { cookie: `sid=${memberCookies.sid}` }
  });
  assert.equal(memberFamilies.status, 200);
  assert.equal(memberFamilies.data.families.length, 1);
  assert.equal(memberFamilies.data.families[0].id, createFamily.data.family.id);
});

test('only owner can invite and token/email validation is enforced', async () => {
  const handler = createApiServer();

  await invoke(handler, {
    method: 'POST',
    url: '/auth/signup',
    json: { email: 'owner2@example.com', password: 'password123' }
  });
  await invoke(handler, {
    method: 'POST',
    url: '/auth/signup',
    json: { email: 'member2@example.com', password: 'password123' }
  });

  const ownerLogin = await invoke(handler, {
    method: 'POST',
    url: '/auth/login',
    json: { email: 'owner2@example.com', password: 'password123' }
  });
  const ownerCookies = parseCookies(ownerLogin.setCookie);

  const createFamily = await invoke(handler, {
    method: 'POST',
    url: '/families',
    headers: {
      cookie: `sid=${ownerCookies.sid}; csrf=${ownerCookies.csrf}`,
      'x-csrf-token': ownerCookies.csrf
    },
    json: { name: 'Another Family' }
  });
  assert.equal(createFamily.status, 201);

  const memberLogin = await invoke(handler, {
    method: 'POST',
    url: '/auth/login',
    json: { email: 'member2@example.com', password: 'password123' }
  });
  const memberCookies = parseCookies(memberLogin.setCookie);

  const nonOwnerInvite = await invoke(handler, {
    method: 'POST',
    url: '/families/invitations',
    headers: {
      cookie: `sid=${memberCookies.sid}; csrf=${memberCookies.csrf}`,
      'x-csrf-token': memberCookies.csrf
    },
    json: {
      familyId: createFamily.data.family.id,
      email: 'other@example.com'
    }
  });
  assert.equal(nonOwnerInvite.status, 403);

  const badJoin = await invoke(handler, {
    method: 'POST',
    url: '/families/join',
    headers: {
      cookie: `sid=${memberCookies.sid}; csrf=${memberCookies.csrf}`,
      'x-csrf-token': memberCookies.csrf
    },
    json: { inviteToken: 'invalid-token' }
  });
  assert.equal(badJoin.status, 404);
});
