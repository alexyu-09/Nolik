import { readFileSync } from 'node:fs';

const raw = readFileSync('docs/api/openapi.v1.json', 'utf8');
const contract = JSON.parse(raw);

if (contract.openapi !== '3.1.0') {
  throw new Error('Expected openapi version 3.1.0');
}

if (!contract.info || !contract.info.version) {
  throw new Error('Missing info.version');
}

if (!contract.paths || Object.keys(contract.paths).length === 0) {
  throw new Error('OpenAPI paths must not be empty');
}

console.log(`OpenAPI valid: version ${contract.info.version}, paths ${Object.keys(contract.paths).length}`);
