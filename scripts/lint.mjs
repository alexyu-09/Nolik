import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const requiredPaths = [
  'apps/web/src/index.js',
  'apps/web/test/web.test.js',
  'apps/api/src/index.js',
  'apps/api/test/api.test.js',
  'packages/contracts/src/index.js',
  '.github/workflows/quality-gates.yml',
  'docker-compose.yml',
  '.env.example'
];

const textExtensions = new Set(['.js', '.mjs', '.json', '.md', '.yml', '.yaml']);
const rootsToScan = ['apps', 'packages', 'scripts', '.github/workflows'];

function collectFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const s = statSync(full);
    if (s.isDirectory()) {
      collectFiles(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

const missing = requiredPaths.filter((p) => {
  try {
    statSync(p);
    return false;
  } catch {
    return true;
  }
});

if (missing.length > 0) {
  console.error('Missing required baseline files:');
  for (const p of missing) {
    console.error(` - ${p}`);
  }
  process.exit(1);
}

const violations = [];
for (const root of rootsToScan) {
  for (const file of collectFiles(root)) {
    if (!textExtensions.has(extname(file))) {
      continue;
    }
    const content = readFileSync(file, 'utf8');
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      if (line.endsWith(' ') || line.endsWith('\t')) {
        violations.push(`${file}:${idx + 1} trailing whitespace`);
      }
      if (line.includes('\t')) {
        violations.push(`${file}:${idx + 1} tab character`);
      }
    });
  }
}

if (violations.length > 0) {
  console.error('Lint violations:');
  for (const v of violations) {
    console.error(` - ${v}`);
  }
  process.exit(1);
}

console.log('Lint passed: baseline structure and formatting checks are clean.');
