import test from 'node:test';
import assert from 'node:assert/strict';

import { buildWebHealthSnapshot } from '../src/index.js';

test('buildWebHealthSnapshot returns deterministic baseline payload', () => {
  const snapshot = buildWebHealthSnapshot('web', 'ok');

  assert.deepEqual(snapshot, {
    service: 'web',
    status: 'ok',
    checkedAt: '1970-01-01T00:00:00.000Z'
  });
});
