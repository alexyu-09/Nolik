import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SESSION_TTL_SECONDS = Number(process.env.SESSION_TTL_SECONDS ?? 60 * 60 * 24);
const INVITE_TTL_SECONDS = Number(process.env.INVITE_TTL_SECONDS ?? 60 * 60 * 24 * 7);

function nowMs() {
  return Date.now();
}

function parseCookies(header = '') {
  const pairs = header.split(';').map((v) => v.trim()).filter(Boolean);
  const cookies = {};
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) {
      continue;
    }
    const key = pair.slice(0, idx);
    const value = pair.slice(idx + 1);
    cookies[key] = value;
  }
  return cookies;
}

function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, encoded) {
  const [salt, expectedHash] = String(encoded ?? '').split(':');
  if (!salt || !expectedHash) {
    return false;
  }
  const actualHash = scryptSync(password, salt, 64).toString('hex');
  return timingSafeEqual(Buffer.from(actualHash, 'hex'), Buffer.from(expectedHash, 'hex'));
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw.length > 0 ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('invalid json'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload, headers = {}) {
  res.writeHead(status, {
    'content-type': 'application/json',
    ...headers
  });
  res.end(JSON.stringify(payload));
}

function sidCookie(sid) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `sid=${sid}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

function csrfCookie(csrf) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `csrf=${csrf}; Path=/; SameSite=Lax${secure}`;
}

function clearCookie(name) {
  return `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;
}

function validateCsrf(req, cookies) {
  const csrfHeader = req.headers['x-csrf-token'];
  return Boolean(csrfHeader && cookies.csrf && csrfHeader === cookies.csrf);
}

class InMemorySessionStore {
  constructor() {
    this.sessions = new Map();
  }

  set(sid, userId, ttlSeconds) {
    this.sessions.set(sid, {
      userId,
      expiresAt: nowMs() + ttlSeconds * 1000
    });
  }

  get(sid) {
    const record = this.sessions.get(sid);
    if (!record) {
      return null;
    }
    if (record.expiresAt <= nowMs()) {
      this.sessions.delete(sid);
      return null;
    }
    return record;
  }

  delete(sid) {
    this.sessions.delete(sid);
  }
}

export function createApiServer() {
  const usersByEmail = new Map();
  const usersById = new Map();
  const sessions = new InMemorySessionStore();
  const familiesById = new Map();
  const familyIdsByUserId = new Map();
  const invitesByToken = new Map();
  let nextUserId = 1;
  let nextFamilyId = 1;

  function getSessionUser(cookies) {
    const sid = cookies.sid;
    if (!sid) {
      return null;
    }
    const session = sessions.get(sid);
    if (!session) {
      return null;
    }
    const user = usersById.get(session.userId);
    return user ?? null;
  }

  function addMembership(userId, familyId) {
    if (!familyIdsByUserId.has(userId)) {
      familyIdsByUserId.set(userId, new Set());
    }
    familyIdsByUserId.get(userId).add(familyId);
  }

  return async function handler(req, res) {
    const { method, url } = req;
    const cookies = parseCookies(req.headers.cookie);

    if (method === 'POST' && url === '/auth/signup') {
      let payload;
      try {
        payload = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { error: 'invalid_payload' });
        return;
      }

      const email = normalizeEmail(payload.email);
      const password = String(payload.password ?? '');
      if (!EMAIL_RE.test(email) || password.length < 8) {
        sendJson(res, 400, { error: 'validation_error' });
        return;
      }
      if (usersByEmail.has(email)) {
        sendJson(res, 409, { error: 'email_exists' });
        return;
      }

      const user = {
        id: String(nextUserId++),
        email,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString()
      };
      usersByEmail.set(email, user);
      usersById.set(user.id, user);
      sendJson(res, 201, { user: { id: user.id, email: user.email } });
      return;
    }

    if (method === 'POST' && url === '/auth/login') {
      let payload;
      try {
        payload = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { error: 'invalid_payload' });
        return;
      }

      const email = normalizeEmail(payload.email);
      const password = String(payload.password ?? '');
      const user = usersByEmail.get(email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        sendJson(res, 401, { error: 'invalid_credentials' });
        return;
      }

      // Session rotation on login.
      if (cookies.sid) {
        sessions.delete(cookies.sid);
      }
      const sid = randomBytes(24).toString('hex');
      const csrf = randomBytes(16).toString('hex');
      sessions.set(sid, user.id, SESSION_TTL_SECONDS);

      sendJson(
        res,
        200,
        { user: { id: user.id, email: user.email } },
        { 'set-cookie': [sidCookie(sid), csrfCookie(csrf)] }
      );
      return;
    }

    if (method === 'GET' && url === '/auth/me') {
      const user = getSessionUser(cookies);
      if (!user) {
        sendJson(res, 401, { error: 'unauthorized' });
        return;
      }
      sendJson(res, 200, { user: { id: user.id, email: user.email } });
      return;
    }

    if (method === 'POST' && url === '/auth/logout') {
      const sid = cookies.sid;
      if (sid) {
        if (!validateCsrf(req, cookies)) {
          sendJson(res, 403, { error: 'csrf_forbidden' });
          return;
        }
        sessions.delete(sid);
      }

      res.writeHead(204, {
        'set-cookie': [clearCookie('sid'), clearCookie('csrf')]
      });
      res.end();
      return;
    }

    if (method === 'POST' && url === '/families') {
      const user = getSessionUser(cookies);
      if (!user) {
        sendJson(res, 401, { error: 'unauthorized' });
        return;
      }
      if (!validateCsrf(req, cookies)) {
        sendJson(res, 403, { error: 'csrf_forbidden' });
        return;
      }

      let payload;
      try {
        payload = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { error: 'invalid_payload' });
        return;
      }

      const name = String(payload.name ?? '').trim();
      if (name.length < 2) {
        sendJson(res, 400, { error: 'validation_error' });
        return;
      }

      const familyId = String(nextFamilyId++);
      const family = {
        id: familyId,
        name,
        ownerId: user.id,
        members: new Map([[user.id, 'owner']]),
        createdAt: new Date().toISOString()
      };
      familiesById.set(family.id, family);
      addMembership(user.id, family.id);
      sendJson(res, 201, { family: { id: family.id, name: family.name, ownerId: family.ownerId } });
      return;
    }

    if (method === 'POST' && url === '/families/invitations') {
      const user = getSessionUser(cookies);
      if (!user) {
        sendJson(res, 401, { error: 'unauthorized' });
        return;
      }
      if (!validateCsrf(req, cookies)) {
        sendJson(res, 403, { error: 'csrf_forbidden' });
        return;
      }

      let payload;
      try {
        payload = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { error: 'invalid_payload' });
        return;
      }

      const familyId = String(payload.familyId ?? '');
      const inviteEmail = normalizeEmail(payload.email);
      const family = familiesById.get(familyId);
      if (!family || !EMAIL_RE.test(inviteEmail)) {
        sendJson(res, 400, { error: 'validation_error' });
        return;
      }
      if (family.ownerId !== user.id) {
        sendJson(res, 403, { error: 'forbidden' });
        return;
      }

      const inviteToken = randomBytes(24).toString('hex');
      invitesByToken.set(inviteToken, {
        token: inviteToken,
        familyId,
        email: inviteEmail,
        inviterId: user.id,
        expiresAt: nowMs() + INVITE_TTL_SECONDS * 1000
      });

      sendJson(res, 201, {
        inviteToken,
        familyId,
        email: inviteEmail
      });
      return;
    }

    if (method === 'POST' && url === '/families/join') {
      const user = getSessionUser(cookies);
      if (!user) {
        sendJson(res, 401, { error: 'unauthorized' });
        return;
      }
      if (!validateCsrf(req, cookies)) {
        sendJson(res, 403, { error: 'csrf_forbidden' });
        return;
      }

      let payload;
      try {
        payload = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { error: 'invalid_payload' });
        return;
      }

      const inviteToken = String(payload.inviteToken ?? '');
      const invite = invitesByToken.get(inviteToken);
      if (!invite || invite.expiresAt <= nowMs()) {
        invitesByToken.delete(inviteToken);
        sendJson(res, 404, { error: 'invite_not_found' });
        return;
      }
      if (invite.email !== user.email) {
        sendJson(res, 403, { error: 'forbidden' });
        return;
      }

      const family = familiesById.get(invite.familyId);
      if (!family) {
        sendJson(res, 404, { error: 'family_not_found' });
        return;
      }

      family.members.set(user.id, 'member');
      addMembership(user.id, family.id);
      invitesByToken.delete(inviteToken);
      sendJson(res, 200, {
        family: { id: family.id, name: family.name, ownerId: family.ownerId },
        role: 'member'
      });
      return;
    }

    if (method === 'GET' && url === '/families/me') {
      const user = getSessionUser(cookies);
      if (!user) {
        sendJson(res, 401, { error: 'unauthorized' });
        return;
      }

      const ids = familyIdsByUserId.get(user.id) ?? new Set();
      const families = Array.from(ids)
        .map((id) => familiesById.get(id))
        .filter(Boolean)
        .map((family) => ({
          id: family.id,
          name: family.name,
          ownerId: family.ownerId,
          role: family.members.get(user.id) ?? 'member'
        }));
      sendJson(res, 200, { families });
      return;
    }

    sendJson(res, 404, { error: 'not_found' });
  };
}
