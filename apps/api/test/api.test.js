import test from 'node:test';
import assert from 'node:assert/strict';

import { apiHealth } from '../src/index.js';

test('apiHealth exposes contract version and healthy status', () => {
  assert.deepEqual(apiHealth(), {
    service: 'api',
    version: 'v1',
    status: 'ok'
  });
});
