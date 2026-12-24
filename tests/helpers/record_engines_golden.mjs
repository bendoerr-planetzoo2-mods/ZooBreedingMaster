// Run it only when a change to the plans is meant: node tests/helpers/record_engines_golden.mjs
import { writeFileSync } from 'node:fs';
import { digestAll } from './enginedigest.mjs';
writeFileSync(new URL('../fixtures/engines_golden.json', import.meta.url), JSON.stringify(digestAll()));
console.log('recorded');
