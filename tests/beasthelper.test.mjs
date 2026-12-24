// The BEAST helper (tests/helpers/beast.mjs): whether a test that runs BEAST's own code skips, runs or fails, by
// BEAST, CI and BEAST_REQUIRED. Each case sets the keys it names and deletes the rest: `process.env.X = undefined`
// stores the string "undefined", and CI itself sets CI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beast, beastRequired } from './helpers/beast.mjs';

// A stand-in checkout holding the one file the cases ask for.
const DIR = mkdtempSync(path.join(tmpdir(), 'beast-'));
mkdirSync(path.join(DIR, 'a'));
writeFileSync(path.join(DIR, 'a', 'f.js'), '');
const FILES = ['a/f.js'];
const KEYS = ['BEAST', 'CI', 'BEAST_REQUIRED'];

function withEnv(env, fn) {
    const saved = Object.fromEntries(KEYS.map(k => [k, process.env[k]]));
    for (const k of KEYS) {
        if (k in env) process.env[k] = env[k];
        else delete process.env[k];
    }
    try {
        return fn();
    } finally {
        for (const k of KEYS) {
            if (saved[k] === undefined) delete process.env[k];
            else process.env[k] = saved[k];
        }
    }
}

// [name, env, files, fallback, { ok, skip, root, required }, a pattern `why` must match, one it must not]
const CASES = [
    ['1 unset', {}, FILES, undefined, { ok: false, skip: 'S', root: undefined, required: false }],
    ['2 empty is unset', { BEAST: '' }, FILES, undefined, { ok: false, skip: 'S', root: undefined, required: false }],
    ['3 CI, unset', { CI: 'true' }, FILES, undefined, { ok: false, skip: false, root: undefined, required: true }, /CI or BEAST_REQUIRED=1/],
    ['4 CI empty, BEAST_REQUIRED 0', { CI: '', BEAST_REQUIRED: '0' }, FILES, undefined, { ok: false, skip: 'S', root: undefined, required: false }],
    ['5 not a checkout', { BEAST: '/nope' }, FILES, undefined, { ok: false, skip: false, root: '/nope', required: false }, /\/nope/],
    ['6 CI=false is still CI', { CI: 'false' }, FILES, undefined, { ok: false, skip: false, root: undefined, required: true }, /CI or BEAST_REQUIRED=1/],
    ['7 trailing slash', { BEAST: DIR + '/', CI: 'true' }, FILES, undefined, { ok: true, skip: false, root: DIR, required: true }],
    ['8 trailing backslash', { BEAST: DIR + '\\', BEAST_REQUIRED: '1' }, FILES, undefined, { ok: true, skip: false, root: DIR, required: true }],
    ['9 fallback found', {}, FILES, DIR, { ok: true, skip: false, root: DIR, required: false }],
    ['10 fallback missing the files, not required', {}, ['x.js'], DIR, { ok: false, skip: 'S', root: DIR, required: false }, /x\.js/, /CI or BEAST_REQUIRED=1/],
    ['11 fallback missing the files, CI', { CI: 'true' }, ['x.js'], DIR, { ok: false, skip: false, root: DIR, required: true }, /CI or BEAST_REQUIRED=1/],
];

for (const [name, env, files, fallback, want, why, notWhy] of CASES) {
    test(`beast(): ${name}`, () => {
        withEnv(env, () => {
            const b = beast(files, 'S', fallback);
            assert.deepEqual({ ok: b.ok, skip: b.skip, root: b.root, required: beastRequired() }, want);
            if (why) assert.match(b.why, why);
            if (notWhy) assert.doesNotMatch(b.why, notWhy);
        });
    });
}
