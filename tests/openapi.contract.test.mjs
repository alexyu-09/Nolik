import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const REQUIRED_ERROR_CODES = ['400', '401', '403', '404', '409', '422', '500'];
const REQUIRED_OPERATIONS = [
  ['post', '/auth/signup'],
  ['post', '/auth/login'],
  ['post', '/auth/logout'],
  ['get', '/families'],
  ['post', '/families'],
  ['post', '/families/{familyId}/members/invitations'],
  ['post', '/families/{familyId}/members/{memberId}/accept'],
  ['get', '/accounts'],
  ['post', '/accounts'],
  ['patch', '/accounts/{accountId}'],
  ['delete', '/accounts/{accountId}'],
  ['get', '/transactions'],
  ['post', '/transactions'],
  ['patch', '/transactions/{transactionId}'],
  ['delete', '/transactions/{transactionId}']
];

function loadContract() {
  const raw = readFileSync('docs/api/openapi.v1.json', 'utf8');
  return JSON.parse(raw);
}

test('openapi contract defines required info.version and core operations', () => {
  const contract = loadContract();

  assert.equal(contract.openapi, '3.1.0');
  assert.equal(contract.info.version, '1.0.0');

  for (const [method, path] of REQUIRED_OPERATIONS) {
    assert.ok(contract.paths[path], `missing path ${path}`);
    assert.ok(contract.paths[path][method], `missing ${method.toUpperCase()} ${path}`);
  }
});

test('every core operation has standardized error responses', () => {
  const contract = loadContract();

  for (const [method, path] of REQUIRED_OPERATIONS) {
    const op = contract.paths[path][method];
    for (const code of REQUIRED_ERROR_CODES) {
      assert.ok(op.responses[code], `missing response ${code} on ${method.toUpperCase()} ${path}`);
    }
  }
});
