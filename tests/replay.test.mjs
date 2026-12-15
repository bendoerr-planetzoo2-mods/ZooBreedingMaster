// node --test tests/replay.test.mjs   (local only)
//   ZBM_ROSTERS=<Helix data.json>[;<data.json>...] ZBM_SPECIES=<Helix app/data/species.json>
//   ZBM_MATING=<tools/mating_rules.py output> PZ2QOL=<PZ2QoL fork checkout at d9e56bf>
// The replay on the owner's herds (release 1 plan Z3, 3.3): every species of
// every zoo in the rosters through ZBM's planner and PZ2QoL's, which must
// make the same Auto runs, programmes and Thin outs. The rosters are the
// owner's save data (Helix `scripts/pz.sh roster`) and the mating rules the
// game's (animals.fdb), both never committed. Without them, or without
// PZ2QOL: skipped with a counted line. A roster that gives no zoo fails, so
// a run that compares nothing can't pass.
//
// The search runs without its wall-clock limit on both sides (only its
// evaluation count stops it), so a slow moment can't make the two differ.
// Auto's run is planAutoRun's three steps with that one change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parity } from './parity.mjs';
import { rosterZoos, zooFromRoster } from './helpers/roster.mjs';
import { buildKinModel } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kincore.js';
import { planProgramme } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinprogramme.js';
import { cullPlan } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kincull.js';
import { finishAutoRun, normalizeSpecies, prepareAutoRun, programmeOptionsFor } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinautocore.js';
import { START_TUNING, applyTuning, runTuning, tuningCull } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinprogtune.js';

const ROSTERS = (process.env.ZBM_ROSTERS || '').split(';').filter(Boolean);
const SPECIES = process.env.ZBM_SPECIES || '';
const MATING = process.env.ZBM_MATING || '';
const copy = v => JSON.parse(JSON.stringify(v));
const pz2qolTune = tune => Object.assign({}, tune, { defaultCapacity: '4' });
const TIMELESS = { timeBudgetMs: Infinity };

// per species: Auto (the owner's tuning) at the defaults and at Strict with
// no trade-centre breeders; the programme at the owner's tuning and at
// Average young; Thin out at the owner's tuning
const PER_SPECIES = 5;
const READY = ROSTERS.length > 0 && !!SPECIES && !!MATING;
const zoos = [], files = [];
let mating = {};
if (READY) {
    const species = JSON.parse(readFileSync(SPECIES, 'utf8')).species;
    mating = JSON.parse(readFileSync(MATING, 'utf8')).species || {};
    for (const file of ROSTERS) {
        const roster = JSON.parse(readFileSync(file, 'utf8'));
        const names = rosterZoos(roster);
        files.push({ file, zoos: names.length });
        for (const name of names) zoos.push(Object.assign({ file, name }, zooFromRoster(roster, name, species, mating)));
    }
}
const CASES = zoos.reduce((n, z) => n + z.species.length * PER_SPECIES, 0);
const REF = parity('PZ2QOL', 'mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol', 'd9e56bf', CASES);
const SKIP = !READY ? `replay: SKIPPED (ZBM_ROSTERS, ZBM_SPECIES or ZBM_MATING not set), 0 compared` : REF.skip;

const moveRows = list => (list || []).map(m => ({ id: m.id, to: m.to, reason: m.reason || '', stage: m.stage || '', reversal: !!m.reversal }));
const autoDigest = r => ({
    moves: moveRows(r.moves), held: copy(r.held || []), notes: copy(r.notes || []),
    waits: copy(r.waits || []),
    seasonUntil: r.seasonUntil == null ? null : r.seasonUntil,
    evaluations: r.programme ? r.programme.evaluations : null,
});
const progDigest = p => p && { moves: moveRows(p.moves), score: p.score, startScore: p.startScore, evaluations: p.evaluations, timedOut: !!p.timedOut };
const cullDigest = c => c && { moves: moveRows(c.moves), before: copy(c.before), after: copy(c.after) };
// a plan that moves nothing (Auto: no moves and no waits); two such plans
// match whatever the planners do, so the summary counts them
const still = d => !d || (!d.moves.length && !(d.waits && d.waits.length));

// planAutoRun without the search's wall-clock limit
function autoRun(lib, input) {
    const prep = lib.auto.prepareAutoRun(input);
    if (!input.model || !input.species) return prep.out;
    const options = Object.assign(lib.auto.programmeOptionsFor(prep.settings, input.ratio || 'auto', prep.pins, input.tune || null, prep.waive, prep.waiveGain), TIMELESS);
    const r = lib.prog.planProgramme(prep.model, input.species, input.info || {}, input.destinations || null, { assignments: prep.assignments, options });
    return lib.auto.finishAutoRun(input, prep, r);
}

test('replay: ZBM plans the owner\'s herds as PZ2QoL at d9e56bf', { skip: SKIP }, async () => {
    const at = REF.check(assert);
    assert.ok(Object.keys(mating).length > 0, `ZBM_MATING=${MATING} has no species' mating rules`);
    for (const f of files) assert.ok(f.zoos > 0, `${f.file} gives no zoo (no animal with a zoo's name in status and a habitat in hab)`);
    assert.ok(CASES > 0, 'the rosters give no species to compare');
    const ref = {
        core: await REF.load('kincore.js'), prog: await REF.load('kinprogramme.js'), cull: await REF.load('kincull.js'),
        auto: await REF.load('kinautocore.js'), tune: await REF.load('kinprogtune.js'),
    };
    const mine = { prog: { planProgramme }, auto: { prepareAutoRun, programmeOptionsFor, finishAutoRun } };
    let compared = 0, moves = 0, animals = 0;
    const empty = { Auto: 0, programme: 0, 'Thin out': 0 };
    const started = Date.now();
    for (const z of zoos) {
        const a = buildKinModel(copy(z.snap));
        const b = ref.core.buildKinModel(copy(z.snap));
        animals += z.snap.animals.length;
        for (const sp of z.species) {
            const where = `${z.name} ${sp}`;
            const info = () => copy(z.info[sp]);
            const zt = runTuning(START_TUNING, {}), pt = pz2qolTune(START_TUNING);
            for (const [sName, raw] of [['defaults', {}], ['strict', { fill: 'strict', trade: false }]]) {
                const input = (model, t, s) => ({ model, species: sp, info: info(), destinations: z.dest, assignments: null, settings: s, view: {}, tradeFree: null, tune: t });
                const x = autoDigest(autoRun(mine, input(a, zt, normalizeSpecies(raw))));
                const y = autoDigest(autoRun(ref, input(b, pt, ref.auto.normalizeSpecies(raw))));
                assert.deepEqual(x, y, `${where}: Auto ${sName}`);
                moves += x.moves.length;
                compared++;
                if (still(x)) empty.Auto++;
            }
            for (const [tName, tune] of [['owner', START_TUNING], ['average', {}]]) {
                const x = progDigest(planProgramme(a, sp, info(), z.dest, { options: Object.assign(applyTuning({ moveCost: 0 }, runTuning(tune, {})), TIMELESS) }));
                const y = progDigest(ref.prog.planProgramme(b, sp, info(), z.dest, { options: Object.assign(ref.tune.applyTuning({ moveCost: 0 }, pz2qolTune(tune)), TIMELESS) }));
                assert.deepEqual(x, y, `${where}: programme ${tName}`);
                compared++;
                if (still(x)) empty.programme++;
            }
            const x = cullDigest(cullPlan(a, sp, info(), { options: Object.assign({ fill: 0.85 }, tuningCull(zt)) }));
            const y = cullDigest(ref.cull.cullPlan(b, sp, info(), { options: Object.assign({ fill: 0.85 }, ref.tune.tuningCull(pt)) }));
            assert.deepEqual(x, y, `${where}: Thin out`);
            compared++;
            if (still(x)) empty['Thin out']++;
        }
    }
    assert.equal(compared, CASES);
    console.log(`replay: ran at ${at}, ${compared} of ${CASES} compared (${Object.values(empty).reduce((n, k) => n + k, 0)} with no move from either planner: ${Object.entries(empty).map(([k, n]) => `${k} ${n}`).join(', ')}): ${zoos.length} zoos, ${zoos.reduce((n, z) => n + z.species.length, 0)} species, ${animals} animals, ${moves} Auto moves, ${Math.round((Date.now() - started) / 1000)} s`);
    const leaders = zoos.reduce((n, z) => n + z.species.filter(sp => z.info[sp].leaderMale || z.info[sp].leaderFemale).length, 0);
    console.log(`replay: ${leaders} species where only leaders breed (the game's mating rules)`);
    for (const z of zoos) if (z.unknown.length) console.log(`replay: no Zoopedia facts for ${z.unknown.join(', ')} (${z.name}): defaults used`);
    for (const z of zoos) if (z.noRules.length) console.log(`replay: no mating rules for ${z.noRules.join(', ')} (${z.name}): none used`);
});
