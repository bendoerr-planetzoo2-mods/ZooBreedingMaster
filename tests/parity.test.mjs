// node --test tests/parity.test.mjs   (PZ2QOL=<PZ2QoL fork checkout at d9e56bf>)
// Parity with PZ2QoL (release 1 plan 3.3, step Z1): ZBM's carried planner
// and PZ2QoL's, on the test suite's seeded zoos (helpers/zoogen.mjs, the
// SEEDS of helpers/enginedigest.mjs), make the same Auto runs, the same
// programmes and the same Thin outs. PZ2QoL plans with the settings as
// PZ2QoL keeps them: the tuning with Room when the game gives none at the
// owner's 4. ZBM plans with its own (spec 7): the species' tuning, the
// global search, the removed options fixed (kinprogtune.js).
// PZ2QOL unset: skipped with a counted line. Set to another commit: fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parity } from './parity.mjs';
import { makeZoo } from './helpers/zoogen.mjs';
import { SEEDS } from './helpers/enginedigest.mjs';
import { buildKinModel } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kincore.js';
import { planProgramme } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinprogramme.js';
import { cullPlan } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kincull.js';
import { normalizeSpecies, planAutoRun } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinautocore.js';
import { START_TUNING, applyTuning, runTuning, tuningCull } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinprogtune.js';

const copy = v => JSON.parse(JSON.stringify(v));

// a species' tuning (spec 7.3, 7.4): the owner's (Push the ceiling, the
// rest as PZ2QoL's defaults), Average young, and one with many set
const TUNES = [
    ['owner', START_TUNING],
    ['average', {}],
    ['spread', { goal: 'ceiling', relatedPenalty: 'avoid', kinRule: 'genes', bondBreakCost: 'high', spareOut: 'stay', lineBonus: 'off', outsiderCost: 'mid' }],
];
// Auto's settings for a species (spec 7.2): the defaults, and Strict with no
// breeders from the trade centre
const SETTINGS = [
    ['defaults', {}],
    ['strict', { fill: 'strict', trade: false }],
];
// the game gave no room for the species (no group size, no space figures):
// the plan falls back to Room when the game gives none, fixed at 4 (spec
// 7.6). The seeded zoos always give room, so the owner's tuning is replayed
// on this too
const noRoom = info => {
    const out = copy(info);
    out.social = Object.assign({}, out.social, { max: 0 });
    for (const h of Object.values(out.habitats || {})) delete h.available;
    return out;
};
// the owner's search: Standard (the default), a global setting in ZBM
const GLOBALS = {};
// as PZ2QoL keeps the same choices: Room when the game gives none at 4
const pz2qolTune = tune => Object.assign({}, tune, { defaultCapacity: '4' });

const zoos = SEEDS.map(seed => ({ seed, z: makeZoo(seed) }));
const CASES = zoos.reduce((n, { z }) => n + z.species.length * (TUNES.length * (SETTINGS.length + 2) + 2), 0);
const REF = parity('PZ2QOL', 'mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol', 'd9e56bf', CASES);

const moveRows = list => (list || []).map(m => ({ id: m.id, to: m.to, reason: m.reason || '', stage: m.stage || '', reversal: !!m.reversal }));
const autoDigest = r => ({
    moves: moveRows(r.moves),
    held: copy(r.held || []),
    waits: (r.waits || []).map(w => ({ id: w.id, to: w.to, from: w.from, hab: w.hab, after: w.after })),
    notes: copy(r.notes || []),
    seasonUntil: r.seasonUntil == null ? null : r.seasonUntil,
});
const progDigest = p => p && { moves: moveRows(p.moves), score: p.score, startScore: p.startScore, evaluations: p.evaluations };
const cullDigest = c => c && { moves: moveRows(c.moves), before: copy(c.before), after: copy(c.after) };

test('parity: ZBM plans as PZ2QoL at d9e56bf on the seeded zoos', { skip: REF.skip }, async () => {
    const at = REF.check(assert);
    const ref = {
        core: await REF.load('kincore.js'),
        prog: await REF.load('kinprogramme.js'),
        cull: await REF.load('kincull.js'),
        auto: await REF.load('kinautocore.js'),
        tune: await REF.load('kinprogtune.js'),
    };
    let compared = 0;
    for (const { seed, z } of zoos) {
        const mine = buildKinModel(copy(z.snap));
        const theirs = ref.core.buildKinModel(copy(z.snap));
        for (const sp of z.species) {
            const info = () => copy(z.info[sp]);
            for (const [tName, tune] of TUNES) {
                const zt = runTuning(tune, GLOBALS);
                const pt = pz2qolTune(tune);
                const where = `seed ${seed} ${sp} ${tName}`;
                for (const [sName, raw] of SETTINGS) {
                    const settings = normalizeSpecies(raw);
                    const input = (model, t, s) => ({ model, species: sp, info: info(), destinations: z.dest, assignments: z.assignments, settings: s, view: {}, tradeFree: null, tune: t });
                    const a = autoDigest(planAutoRun(input(mine, zt, settings)));
                    const b = autoDigest(ref.auto.planAutoRun(input(theirs, pt, ref.auto.normalizeSpecies(raw))));
                    assert.deepEqual(a, b, `${where} Auto ${sName}`);
                    compared++;
                }
                const pa = progDigest(planProgramme(mine, sp, info(), z.dest, { assignments: z.assignments, options: applyTuning({ moveCost: 0 }, zt) }));
                const pb = progDigest(ref.prog.planProgramme(theirs, sp, info(), z.dest, { assignments: z.assignments, options: ref.tune.applyTuning({ moveCost: 0 }, pt) }));
                assert.deepEqual(pa, pb, `${where} programme`);
                compared++;
                const ca = cullDigest(cullPlan(mine, sp, info(), { options: Object.assign({ fill: 0.85 }, tuningCull(zt)) }));
                const cb = cullDigest(ref.cull.cullPlan(theirs, sp, info(), { options: Object.assign({ fill: 0.85 }, ref.tune.tuningCull(pt)) }));
                assert.deepEqual(ca, cb, `${where} Thin out`);
                compared++;
            }
            // no room from the game: the owner's tuning, Auto with the defaults and the programme
            const zt = runTuning(START_TUNING, GLOBALS);
            const pt = pz2qolTune(START_TUNING);
            const bare = noRoom(z.info[sp]);
            const inputBare = (model, t, s) => ({ model, species: sp, info: copy(bare), destinations: z.dest, assignments: z.assignments, settings: s, view: {}, tradeFree: null, tune: t });
            const na = autoDigest(planAutoRun(inputBare(mine, zt, normalizeSpecies({}))));
            const nb = autoDigest(ref.auto.planAutoRun(inputBare(theirs, pt, ref.auto.normalizeSpecies({}))));
            assert.deepEqual(na, nb, `seed ${seed} ${sp} no room: Auto`);
            compared++;
            const npa = progDigest(planProgramme(mine, sp, copy(bare), z.dest, { assignments: z.assignments, options: applyTuning({ moveCost: 0 }, zt) }));
            const npb = progDigest(ref.prog.planProgramme(theirs, sp, copy(bare), z.dest, { assignments: z.assignments, options: ref.tune.applyTuning({ moveCost: 0 }, pt) }));
            assert.deepEqual(npa, npb, `seed ${seed} ${sp} no room: programme`);
            compared++;
        }
    }
    assert.equal(compared, CASES);
    console.log(`parity: ran at ${at}, ${compared} of ${CASES} compared`);
});
