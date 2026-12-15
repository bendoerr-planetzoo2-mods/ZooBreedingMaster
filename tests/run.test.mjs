// node --test tests/run.test.mjs
// A run (release 1 plan Z2): its record (spec 4.3), the card's figures
// before and after (5.2), Why for every move (5.4, explain.js) and the run
// history's compaction (12.2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sex, buildKinModel } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kincore.js';
import { TRADE } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinboardcore.js';
import { planAutoRun } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinautocore.js';
import { GENERIC_REASONS, explainMoves, matesIn, namesText, pairFigures } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/explain.js';
import {
    compactRuns, endRun, figureTexts, herdFigures, lengthText, makeRun, packRun, parkDateText, runSize, setMoveState, unpackRun,
} from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/run.js';
import { makeZoo } from './helpers/zoogen.mjs';
import { runSummary as runSummaryOf } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/run.js';
import { SEEDS } from './helpers/enginedigest.mjs';

const M = Sex.Male, F = Sex.Female;
// genes: 12 letters a stat (strand A then strand B); Vitality (S) and
// Longevity (L) count the good letters (A, B), Fertility (F) and Immunity
// (I) the loci where a young's two strands differ
const PERFECT_M = { F: 'A'.repeat(12), I: 'A'.repeat(12), S: 'A'.repeat(12), L: 'A'.repeat(12) };
const PERFECT_F = { F: 'B'.repeat(12), I: 'B'.repeat(12), S: 'A'.repeat(12), L: 'A'.repeat(12) };
const HALF_F = { F: 'B'.repeat(12), I: 'B'.repeat(12), S: 'AAAAAACCCCCC', L: 'A'.repeat(12) };
const PLAIN = { F: 'CCCCCCDDDDDD', I: 'CCCCCCDDDDDD', S: 'CCCCCCDDDDDD', L: 'CCCCCCDDDDDD' };
const FACTS = { Lion: { maturity: 3, infertility: 15, life: 20 } };
const an = (id, name, sex, hab, genes, over = {}) => Object.assign({
    id, key: 'animal_' + id, guid: 'g' + id, name, species: 'Lion', sex, juv: false, contra: false, infertile: false,
    hab, loc: hab ? 'H' + hab : 'Trade Centre', lt: hab ? 'habitat' : 'trade', par: [], mates: [], genes, age: 6,
}, over);
const snap = animals => ({
    v: 1, seq: 1, scope: 'park', mode: 'offline', park: 'P',
    habitats: ['1', '2', '3'].map(h => ({ id: h, name: 'H' + h })),
    animals, anc: {}, speciesFacts: FACTS, tradeCentre: { id: '99', name: 'Trade Centre' },
});
const DEST = { bySpecies: { Lion: { 1: { ok: true }, 2: { ok: true }, 3: { ok: true } } }, habitats: [], tradeCentre: { id: '99', name: 'Trade Centre' } };
const INFO = { social: { min: 2, max: 6 }, mating: 'polygyny', fertilityAges: { maturity: 3, infertility: 15 } };

// H1: Hondo and his daughter Ama (close kin) and Zuri; H2: Kito alone; the
// trade centre: Nia (perfect with Hondo) and old Bibi; a cub in H1
const herd = () => buildKinModel(snap([
    an('a', 'Hondo', M, '1', PERFECT_M),
    an('b', 'Zuri', F, '1', HALF_F),
    an('d', 'Ama', F, '1', PLAIN, { par: ['ga', 'gb'] }),
    an('c', 'Kito', M, '2', PLAIN),
    an('e', 'Nia', F, '', PERFECT_F),
    an('o', 'Bibi', F, '', PLAIN, { age: 16 }),
    an('j', 'Cub', M, '1', PLAIN, { juv: true, age: 1 }),
]));

test('a pair\'s figures: expected young genes and the chance of a 100% young', () => {
    const m = herd();
    const [hondo, zuri, nia, ama] = ['a', 'b', 'e', 'd'].map(id => m.animals.get(id));
    assert.deepEqual(pairFigures(hondo, nia), { offspring: 1, chance: 1 });
    const half = pairFigures(hondo, zuri);
    assert.equal(half.chance, 0.5, 'Zuri passes her good Vitality strand half the time');
    assert.ok(half.offspring > 0.9 && half.offspring < 1);
    assert.equal(pairFigures(hondo, ama).chance, 0);
    assert.deepEqual(pairFigures(hondo, { genes: null }), { offspring: null, chance: null });
});

test('herd figures: pairs able to breed in a habitat, close kin among them, the best pair', () => {
    const m = herd();
    const f = herdFigures(m, 'Lion', INFO);
    // H1: Hondo x Zuri, Hondo x Ama (his daughter); the cub, the trade centre
    // and Kito (alone in H2) make none
    assert.equal(f.pairs, 2);
    assert.equal(f.kinPairs, 1);
    assert.equal(f.best, 0.5);
    assert.deepEqual(f.bestPair, ['Hondo', 'Zuri']);
    assert.equal(f.chance, 0.25, 'the mean of 0.5 and 0');
    assert.deepEqual(figureTexts(f), { offspring: `${Math.round(f.offspring * 100)}%`, chance: '1 in 4', best: '1 in 2', kinPairs: '1', pairs: '2' });
    assert.deepEqual(figureTexts(herdFigures(m, 'Zebra', INFO)), { offspring: '–', chance: '–', best: '–', kinPairs: '0', pairs: '0' });
});

test('Why: the planner\'s reason, with the mates named where it names none', () => {
    const before = herd();
    const moves = [
        { id: 'e', to: '1', reason: 'from the trade centre into a breeding group' },
        { id: 'c', to: '3', reason: 'breeding programme' },
        { id: 'd', to: TRADE, reason: 'Thin out: over the habitat\'s room', stage: 'thin' },
        { id: 'b', to: '2', reason: 'to lead a pack (only the leaders breed)' },
    ];
    const frozen = JSON.stringify(moves);
    const rec = makeRun({ species: 'Lion', kind: 'manual', months: 70 * 12 + 4.5, startedAt: 1000, model: before, info: INFO, destinations: DEST, plan: { moves } });
    assert.equal(JSON.stringify(moves), frozen, 'explaining changes no move');
    const why = Object.fromEntries(rec.moves.map(m => [m.id, m]));
    // Nia joins Hondo (Ama has left for the trade centre)
    assert.equal(why.e.why, 'Pairs with Hondo: offspring genes 100%, 100% young 1 in 1');
    assert.equal(why.e.chance, 1);
    assert.equal(why.e.from, 'Trade Centre');
    assert.equal(why.e.to, 'H1');
    // Kito goes to an empty habitat: no mate to name, the reason stays
    assert.equal(why.c.why, 'breeding programme');
    assert.equal(why.c.chance, null);
    assert.equal(why.d.why, 'Thin out: over the habitat\'s room');
    assert.equal(why.d.stage, 'thin');
    assert.equal(why.d.to, 'Trade Centre');
    // a reason that names one is always kept
    assert.equal(why.b.why, 'to lead a pack (only the leaders breed)');
    assert.equal(why.b.stage, 'programme');
    assert.ok(rec.moves.every(m => m.state === 'planned'));
    // before: H1's two pairs; after: Hondo x Nia (1), Hondo x Zuri gone
    assert.equal(rec.before.pairs, 2);
    assert.equal(rec.after.pairs, 1);
    assert.equal(rec.after.kinPairs, 0);
    assert.equal(rec.after.best, 1);
    assert.equal(parkDateText(rec.at), 'Y70 M5');
    assert.equal(parkDateText(rec.at, ['Spring', 'Summer', 'Autumn', 'Winter']), 'Y70 Summer');
});

test('Why: several mates are named, the figures are the best pair\'s; kin and other sexes are not mates', () => {
    const m = herd();
    const hondo = m.animals.get('a');
    assert.deepEqual(matesIn(m, hondo, '1', INFO).map(x => x.name), ['Zuri'], 'Ama is his daughter, the cub is young');
    assert.deepEqual(matesIn(m, m.animals.get('c'), '1', INFO).map(x => x.name).sort(), ['Ama', 'Zuri'], 'Kito joining H1');
    const out = explainMoves({ after: m, info: INFO, moves: [{ id: 'c', to: '1', reason: GENERIC_REASONS[0] }] });
    assert.match(out[0].why, /^Pairs with (Zuri and Ama|Ama and Zuri): best offspring genes \d+%, no 100% young$/);
    assert.equal(namesText(['A', 'B', 'C', 'D', 'E']), 'A, B, C and 2 more');
    assert.equal(namesText(['A', 'B', 'C']), 'A, B and C');
    // only leaders breed: a female who isn't the leader has no mates
    const lead = Object.assign({}, INFO, { leaderMale: true, leaderFemale: true });
    assert.deepEqual(matesIn(m, m.animals.get('b'), '1', lead).map(x => x.name), ['Hondo'], 'Zuri leads the females (as old as Ama, the lower id)');
});

test('the record: held animals, notes, states, the end and its length', () => {
    const before = herd();
    const plan = {
        moves: [{ id: 'e', to: '1', reason: 'from the trade centre into a breeding group', stage: 'programme' }, { id: 'd', to: TRADE, reason: 'Thin out: over the habitat\'s room', stage: 'thin' }],
        held: [{ id: 'b', why: 'it left there lately' }],
        notes: ['the trade centre is full'],
        waits: [{ id: 'c', to: '3', reason: 'breeding programme', stage: 'programme', after: ['d'] }],
    };
    let rec = makeRun({ species: 'Lion', kind: 'auto', startedAt: 0, model: before, info: INFO, destinations: DEST, plan });
    assert.equal(rec.moves.length, 3, 'the waits are moves of the run');
    assert.equal(rec.moves[2].wait, true);
    assert.deepEqual(rec.held, [{ id: 'b', guid: 'gb', name: 'Zuri', sex: F, at: 'H1', why: 'it left there lately' }]);
    assert.deepEqual(rec.notes, ['the trade centre is full']);
    setMoveState(rec, 'e', 'moved');
    setMoveState(rec, 'd', 'skipped', 'listed on the Market');
    setMoveState(rec, 'd', 'bogus');
    assert.equal(rec.moves[1].note, 'listed on the Market');
    assert.equal(lengthText(rec, 4 * 60000), '4 min so far');
    rec = endRun(rec, 'stopped', 6 * 60000);
    assert.equal(rec.ended, 'stopped');
    assert.deepEqual(rec.moves.map(m => m.state), ['moved', 'skipped', 'stopped'], 'the moves not made stay, as not made');
    assert.equal(lengthText(rec), 'took 6 min');
    assert.equal(lengthText({ start: 0, end: 20000 }), 'took under a minute');
});

test('a run that moved nothing is one line: date, kind, why', () => {
    const before = herd();
    const rec = makeRun({ species: 'Lion', kind: 'auto', months: 840, startedAt: 5, model: before, info: INFO, plan: { moves: [], held: [{ id: 'b', why: 'it left there lately' }] } });
    const line = endRun(rec, 'done', 9);
    assert.deepEqual(line, { v: 1, species: 'Lion', kind: 'auto', at: 840, start: 5, ended: 'nothing', why: 'Zuri: it left there lately' });
    // a game species id and a wall-clock time as they come
    const real = Object.assign({}, line, { species: 'Warthog_Common', start: 1765763000000, at: 843.4567 });
    assert.ok(runSize(real) < 150, `one line: ${runSize(real)} characters`);
    const quiet = endRun(makeRun({ species: 'Lion', kind: 'now', model: before, info: INFO, plan: {} }), 'done');
    assert.equal(quiet.why, 'the herd is as the plan wants it');
    // a run whose moves were all refused is kept whole
    const r2 = makeRun({ species: 'Lion', kind: 'auto', model: before, info: INFO, destinations: DEST, plan: { moves: [{ id: 'e', to: '1', reason: 'breeding programme' }] } });
    setMoveState(r2, 'e', 'failed', 'the game refused it');
    assert.equal(endRun(r2, 'done').moves.length, 1);
});

// a run of n planned moves at park month at
const fakeRun = (at, n, kind = 'auto') => ({
    v: 1, species: 'Lion', kind, at, start: at * 1000, end: at * 1000 + 60000, ended: 'done',
    before: { offspring: 0.7, chance: 0.01, best: 0.0625, bestPair: ['Hondo', 'Zuri'], kinPairs: 1, pairs: 9 },
    after: { offspring: 0.74, chance: 0.02, best: 0.125, bestPair: ['Hondo', 'Nia'], kinPairs: 0, pairs: 10 },
    moves: Array.from({ length: n }, (_, i) => ({ id: String(i), guid: 'g' + i, name: 'Animal ' + i, sex: i % 2, from: 'Habitat 12', to: 'Habitat 14', stage: 'programme', why: 'Pairs with Hondo: offspring genes 76%, 100% young 1 in 12', chance: 0.0833, state: 'moved' })),
    held: [{ id: 'h', guid: 'gh', name: 'Held', sex: 0, at: 'Habitat 12', why: 'it left there lately' }],
    notes: ['a note'],
});

test('compaction: oldest runs lose their move tables first, then their figures; no run is dropped', () => {
    const runs = [fakeRun(30, 20), fakeRun(10, 20), fakeRun(20, 20), { v: 1, species: 'Lion', kind: 'auto', at: 5, start: 1, end: 2, ended: 'nothing', why: 'x' }];
    const whole = runs.reduce((s, r) => s + runSize(r) + 1, 1);
    // nothing to do within budget
    const same = compactRuns(runs, whole);
    assert.equal(same.summarised, 0);
    assert.deepEqual(same.runs.map(r => r.at), [5, 10, 20, 30], 'oldest first');
    // a little under: only the oldest run with a table loses it
    const one = compactRuns(runs, whole - 10);
    assert.equal(one.summarised, 1);
    assert.equal(one.runs[1].moves, undefined);
    assert.deepEqual(one.runs[1].counts, { moved: 20, failed: 0, stopped: 0, skipped: 0, held: 1 });
    assert.deepEqual(one.runs[1].before, runs[1].before, 'the figures stay');
    assert.ok(one.runs[2].moves && one.runs[3].moves, 'newer runs stay whole');
    assert.ok(one.size <= whole - 10 && !one.over);
    // tight: every table goes, then the oldest figures
    const tight = compactRuns(runs, 600);
    assert.equal(tight.runs.length, 4, 'no run is dropped');
    assert.ok(tight.runs.every(r => !r.moves));
    assert.ok(tight.bare >= 1);
    assert.ok(tight.runs.every(r => r.at != null && r.kind && r.ended), 'date, kind and ending always stay');
    assert.equal(tight.runs[0].why, 'x', 'a line keeps its why');
    // impossible: reported, nothing dropped
    const tiny = compactRuns(runs, 10);
    assert.equal(tiny.over, true);
    assert.equal(tiny.runs.length, 4);
    // the input is not changed
    assert.equal(runs[1].moves.length, 20);
});

test('on the seeded zoos: every move has a Why, explaining changes no plan, sizes as the plan says', () => {
    let moves = 0, named = 0, biggest = 0, perMove = [];
    for (const seed of SEEDS.slice(0, 12)) {
        const z = makeZoo(seed);
        const model = buildKinModel(z.snap);
        for (const sp of z.species) {
            const r = planAutoRun({ model, species: sp, info: z.info[sp], destinations: z.dest, assignments: z.assignments, settings: { thin: true }, view: {}, tradeFree: null, tune: { goal: 'ceiling' } });
            const frozen = JSON.stringify({ moves: r.moves, held: r.held, waits: r.waits, notes: r.notes });
            const rec = makeRun({ species: sp, kind: 'auto', months: 840, startedAt: 0, model, info: z.info[sp], destinations: z.dest, plan: r });
            assert.equal(JSON.stringify({ moves: r.moves, held: r.held, waits: r.waits, notes: r.notes }), frozen, `seed ${seed} ${sp}: the plan is unchanged`);
            assert.equal(rec.moves.length, r.moves.length + r.waits.length);
            for (const m of rec.moves) {
                assert.ok(m.why && m.from && m.to, `seed ${seed} ${sp} ${m.id}`);
                assert.ok(!GENERIC_REASONS.includes(m.why) || m.chance == null, `a generic reason left only where no pair is made: ${m.why}`);
                if (m.why.startsWith('Pairs with ')) named++;
            }
            moves += rec.moves.length;
            const size = runSize(rec);
            biggest = Math.max(biggest, size);
            if (rec.moves.length >= 5) perMove.push(size / rec.moves.length);
        }
    }
    assert.ok(moves > 50, `only ${moves} moves`);
    assert.ok(named > 0, 'some moves name their mates');
    // stored (packed): under 200 characters a move, the run's header and
    // figures included (spec 12.3 guessed 100 for a run of 40 moves)
    const avg = perMove.reduce((s, v) => s + v, 0) / perMove.length;
    assert.ok(avg < 200, `about ${Math.round(avg)} characters a move`);
});

test('the stored form: moves and held animals as rows, read back the same but for entity ids', () => {
    const before = herd();
    const rec = makeRun({ species: 'Lion', kind: 'auto', months: 840, startedAt: 1, model: before, info: INFO, destinations: DEST, plan: {
        moves: [{ id: 'e', to: '1', reason: 'from the trade centre into a breeding group' }],
        held: [{ id: 'b', why: 'it left there lately' }],
        waits: [{ id: 'c', to: '3', reason: 'breeding programme', after: ['e'] }],
    } });
    setMoveState(rec, 'e', 'skipped', 'listed on the Market');
    const packed = packRun(rec);
    assert.ok(Array.isArray(packed.moves[0]) && Array.isArray(packed.held[0]));
    assert.ok(JSON.stringify(packed).length < JSON.stringify(rec).length * 0.8);
    const back = unpackRun(JSON.parse(JSON.stringify(packed)));
    const noId = list => list.map(x => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'id')));
    assert.deepEqual(back.moves, noId(rec.moves));
    assert.deepEqual(back.held, noId(rec.held));
    assert.deepEqual(Object.assign({}, back, { moves: null, held: null }), Object.assign({}, rec, { moves: null, held: null }));
    assert.equal(unpackRun(back), back, 'a plain record passes through');
    assert.equal(packRun(runSummaryOf(rec)).moves, undefined);
});
