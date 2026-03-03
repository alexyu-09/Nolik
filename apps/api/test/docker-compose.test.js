import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('docker compose defines one-command local stack for web/api/db/redis', () => {
  const compose = readFileSync('docker-compose.yml', 'utf8');

  assert.match(compose, /services:/);
  assert.match(compose, /\n  web:\n/);
  assert.match(compose, /\n  api:\n/);
  assert.match(compose, /\n  db:\n/);
  assert.match(compose, /\n  redis:\n/);
  assert.match(compose, /postgres:16-alpine/);
  assert.match(compose, /redis:7-alpine/);
  assert.match(compose, /3000:3000/);
  assert.match(compose, /3001:3001/);
  assert.match(compose, /5432:5432/);
  assert.match(compose, /6379:6379/);
});
