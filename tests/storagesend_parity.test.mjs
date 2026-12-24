// storagesendcore.js is PZ2QoL's word for word below its header (PZ2QOL=<PZ2QoL fork checkout at d9e56bf>).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parity } from './parity.mjs';

const JS = 'mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol';
const REF = parity('PZ2QOL', JS, 'd9e56bf', 1);
const FIRST = '// Why a habitat was chosen, best first.';
const code = text => {
    const i = text.indexOf(FIRST);
    assert.ok(i > 0, `no "${FIRST}"`);
    return text.slice(i).replace(/\r\n/g, '\n');
};


test('parity: Find a habitat\'s core is PZ2QoL\'s storagesendcore.js at d9e56bf', { skip: REF.skip }, () => {
    const head = REF.check(assert);
    const ours = readFileSync(new URL('../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/storagesendcore.js', import.meta.url), 'utf8');
    const theirs = readFileSync(path.join(process.env.PZ2QOL, ...JS.split('/'), 'storagesendcore.js'), 'utf8');
    assert.equal(code(ours), code(theirs));
    console.log(`parity: storagesendcore.js as PZ2QoL's at ${head}, 1 of 1 compared`);
});
