// node --test tests/run.test.mjs
// A run (release 1 plan Z2): its record (spec 4.3), the card's figures
// before and after (5.2), Why for every move (5.4, explain.js) and the run
// history's compaction (12.2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sex, buildKinModel } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kincore.js';
import { TRADE } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinboardcore.js';
import { planAutoRun } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinautocore.js';
import { GENERIC_REASONS, breedingPairsIn, explainMoves, mateText, matesIn, pairFigures } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/explain.js';
import {
    compactRuns, endRun, figureTexts, herdFigures, lengthText, makeRun, packRun, parkDateText, runSize, setMoveState, topTexts, unpackRun,
} from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/run.js';
import { makeZoo } from './helpers/zoogen.mjs';
import { runSummary as runSummaryOf } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/run.js';
import { heldWhyOf, whyOf } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/why.js';
import { SEEDS } from './helpers/enginedigest.mjs';

const M = Sex.Male, F = Sex.Female;
// genes: 12 letters a stat (strand A then strand B); Vitality (S) and
// Longevity (L) count the good letters (A, B), Fertility (F) and Immunity
// (I) the loci where a young's two strands differ
const PERFECT_M = { F: 'A'.repeat(12), I: 'A'.repeat(12), S: 'A'.repeat(12), L: 'A'.repeat(12) };
const PERFECT_F = { F: 'B'.repeat(12), I: 'B'.repeat(12), S: 'A'.repeat(12), L: 'A'.repeat(12) };
const HALF_F = { F: 'B'.repeat(12), I: 'B'.repeat(12), S: 'AAAAAACCCCCC', L: 'A'.repeat(12) };
const PLAIN = { F: 'CCCCCCDDDDDD', I: 'CCCCCCDDDDDD', S: 'CCCCCCDDDDDD', L: 'CCCCCCDDDDDD' };
// a pair with one 100% strand combination of four in every gene: 1 in 256
const ONE_M = { F: 'AAAAAABAAAAA', I: 'AAAAAABAAAAA', S: 'AAAAAACCCCCC', L: 'AAAAAACCCCCC' };
const ONE_F = { F: 'BBBBBBAAAAAA', I: 'BBBBBBAAAAAA', S: 'AAAAAACCCCCC', L: 'AAAAAACCCCCC' };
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

test('a pair\'s figures: the average young, the best young possible and the chance of a 100% one', () => {
    const m = herd();
    const [hondo, zuri, nia, ama] = ['a', 'b', 'e', 'd'].map(id => m.animals.get(id));
    assert.deepEqual(pairFigures(hondo, nia), { offspring: 1, top: 1, chance: 1 });
    const half = pairFigures(hondo, zuri);
    assert.equal(half.chance, 0.5, 'Zuri passes her good Vitality strand half the time');
    assert.ok(half.offspring > 0.9 && half.offspring < 1);
    assert.equal(half.top, 1);
    const kin = pairFigures(hondo, ama);
    assert.equal(kin.chance, 0);
    assert.ok(kin.top < 1 && kin.top >= kin.offspring);
    assert.deepEqual(pairFigures(hondo, { genes: null }), { offspring: null, top: null, chance: null });
});

test('herd figures: pairs able to breed in a habitat, close kin among them, the best young possible', () => {
    const m = herd();
    const f = herdFigures(m, 'Lion', INFO);
    // H1: Hondo x Zuri, Hondo x Ama (his daughter); the cub, the trade centre
    // and Kito (alone in H2) make none
    assert.equal(f.pairs, 2);
    assert.equal(f.kinPairs, 1);
    assert.equal(f.top, 1);
    assert.equal(f.chance, 0.5, 'the best pair\'s, not the mean');
    assert.deepEqual(figureTexts(f), { offspring: `${Math.round(f.offspring * 100)}%`, top: '100%', chance: '1 in 2', kinPairs: '1', pairs: '2' });
    assert.deepEqual(figureTexts(herdFigures(m, 'Zebra', INFO)), { offspring: '–', top: '–', chance: '', kinPairs: '0', pairs: '0' });
    assert.deepEqual(topTexts(0.94, 0), { text: '94%', chance: '' });
    assert.deepEqual(topTexts(1, 1 / 16), { text: '100%', chance: '1 in 16' });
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
    assert.equal(why.e.why, 'To breed with Hondo');
    assert.deepEqual([why.e.offspring, why.e.top, why.e.chance], [1, 1, 1]);
    assert.ok(!('mates' in why.e), 'one mate: Why says it all');
    assert.equal(why.e.from, 'Trade centre');
    assert.equal(why.e.to, 'H1');
    // Kito goes to an empty habitat as Zuri comes to his: no mate to name, but he makes room for her
    assert.equal(why.c.why, 'makes room in H2');
    assert.deepEqual([why.c.offspring, why.c.top, why.c.chance], [null, null, null]);
    assert.equal(why.d.why, 'Thin out: over the habitat\'s room');
    assert.equal(why.d.stage, 'thin');
    assert.equal(why.d.to, 'Trade centre');
    // a reason that names one is always kept
    assert.equal(why.b.why, 'to lead a pack (only the leaders breed)');
    assert.equal(why.b.stage, 'programme');
    // a reason that names no mate keeps hers for the tooltip, though there is only one
    const led = makeRun({ species: 'Lion', kind: 'auto', startedAt: 0, model: before, info: INFO, destinations: DEST, plan: { moves: [{ id: 'e', to: '2', reason: 'to lead a pack (only the leaders breed)' }] } });
    assert.deepEqual(unpackRun(JSON.parse(JSON.stringify(packRun(led)))).moves[0].mates, ['Kito']);
    assert.ok(rec.moves.every(m => m.state === 'planned'));
    // before: H1's two pairs; after: Hondo x Nia (1), Hondo x Zuri gone
    assert.equal(rec.before.pairs, 2);
    assert.equal(rec.after.pairs, 1);
    assert.equal(rec.after.kinPairs, 0);
    assert.equal(rec.after.chance, 1);
    assert.equal(parkDateText(rec.at), 'Y70 M5');
    assert.equal(parkDateText(rec.at, ['Spring', 'Summer', 'Autumn', 'Winter']), 'Y70 Summer');
});

test('Why: a mate that is still too young is named with the age it breeds from, with that pair\'s figures; nobody there, the reason stays', () => {
    const young = { age: 2.6, fert: { state: 'young' }, infertile: true };
    const model = buildKinModel(snap([an('a', 'Hondo', M, '1', PERFECT_M), an('e', 'Nia', F, '2', PERFECT_F), an('y', 'Kito', M, '3', PERFECT_M, young), an('z', 'Zola', M, '3', HALF_F, Object.assign({}, young, { age: 2.4 }))]));
    const run = moves => makeRun({ species: 'Lion', kind: 'auto', startedAt: 0, model, info: INFO, destinations: DEST, plan: { moves } }).moves[0];
    const reason = 'breeding programme';
    const m = run([{ id: 'e', to: '3', reason }]);
    assert.deepEqual([m.why, m.offspring, m.top, m.chance], ['To breed with Kito, from 3 years old', 1, 1, 1], 'half a year early, as the plan counts them; Zola is younger');
    assert.equal(run([{ id: 'y', to: '2', reason }]).why, 'too young until 3 years', 'its own age first');
    assert.equal(run([{ id: 'e', to: '4', reason }]).why, reason, 'nobody comes to where it was');
    assert.equal(run([{ id: 'e', to: '4', reason }, { id: 'a', to: '2', reason }]).why, 'makes room in H2');
    // a pack's new leader: the planner's reason, with the age when either of the two is too young
    const lead = 'to lead a pack (only the leaders breed)';
    for (const [id, to, mate] of [['e', '3', 'Kito'], ['y', '2', 'Nia']]) {
        const l = run([{ id, to, reason: lead }]);
        assert.deepEqual([l.why, l.offspring, l.top, l.chance, l.mates], [`${lead}, from 3 years old`, 1, 1, 1, [mate]]);
    }
    assert.deepEqual([run([{ id: 'e', to: '4', reason: lead }]).why, run([{ id: 'e', to: '4', reason: lead }, { id: 'a', to: '2', reason }]).why], [lead, lead], 'no mate there');
    assert.equal(run([{ id: 'e', to: '3', reason: 'Thin out: surplus' }]).offspring, null);
});

test('Why: the best of several mates is named, the figures are that pair\'s; kin and other sexes are not mates', () => {
    const m = herd();
    const hondo = m.animals.get('a');
    assert.deepEqual(matesIn(m, hondo, '1', INFO).map(x => x.name), ['Zuri'], 'Ama is his daughter, the cub is young');
    assert.deepEqual(matesIn(m, m.animals.get('c'), '1', INFO).map(x => x.name).sort(), ['Ama', 'Zuri'], 'Kito joining H1');
    const out = explainMoves({ after: m, info: INFO, moves: [{ id: 'c', to: '1', reason: GENERIC_REASONS[0] }] });
    assert.equal(out[0].why, 'To breed with Zuri or 1 other', 'no 100% young with either: the best young possible decides');
    assert.deepEqual(out[0].mates, ['Zuri', 'Ama']);
    const pair = pairFigures(m.animals.get('c'), m.animals.get('b'));
    assert.deepEqual([out[0].offspring, out[0].top, out[0].chance], [pair.offspring, pair.top, 0]);
    // the best young possible goes before the average: Amani's young average less, and can be better
    const strong = { F: 'CCCCCCDDDDDD', I: 'CCCCCCDDDDDD', S: 'AAAAAACCCCCC', L: 'AAAAAADDDDDD' };
    const even = { F: 'CCCCCCDDDDDD', I: 'CCCCCCDDDDDD', S: 'AAACCCAAACCC', L: 'AAACCCAAADDD' };
    const two = buildKinModel(snap([an('k', 'Kito', M, '2', PLAIN), an('x', 'Even', F, '1', even, { age: 5 }), an('y', 'Amani', F, '1', strong, { age: 5 })]));
    const [k, x, y] = ['k', 'x', 'y'].map(id => two.animals.get(id));
    assert.ok(pairFigures(k, y).top > pairFigures(k, x).top && pairFigures(k, y).offspring <= pairFigures(k, x).offspring, JSON.stringify([pairFigures(k, x), pairFigures(k, y)]));
    assert.equal(explainMoves({ after: two, info: INFO, moves: [{ id: 'k', to: '1', reason: GENERIC_REASONS[0] }] })[0].why, 'To breed with Amani or 1 other');
    assert.deepEqual([mateText({ name: 'Zola' }, 3), mateText({ id: 7 })], ['To breed with Zola or 3 others', 'To breed with 7']);
    // only leaders breed: a female who isn't the leader has no mates
    const lead = Object.assign({}, INFO, { leaderMale: true, leaderFemale: true });
    assert.deepEqual(matesIn(m, m.animals.get('b'), '1', lead).map(x => x.name), ['Hondo'], 'Zuri leads the females (as old as Ama, the lower id)');
});

// Where only leaders breed (the game's mating rules): the leader male only
// (hippo, Cape buffalo, both wildebeest, gemsbok, Thomson's gazelle), the
// leader female only (spotted hyena), both (African wild dog)
const LEAD_MALE = Object.assign({}, INFO, { leaderMale: true });
const LEAD_FEMALE = Object.assign({}, INFO, { leaderFemale: true });
const LEAD_BOTH = Object.assign({}, INFO, { leaderMale: true, leaderFemale: true });
// H1: three males and three females and a pup; the eldest of each sex
// (Rafiki, Imani) lead. Jabari and Nala, a perfect pair, don't lead. over:
// fields for an animal by id
const pack = (over = {}) => buildKinModel(snap([
    an('m1', 'Rafiki', M, '1', PLAIN, Object.assign({ age: 9 }, over.m1)),
    an('m2', 'Jabari', M, '1', PERFECT_M, Object.assign({ age: 5 }, over.m2)),
    an('m3', 'Tau', M, '1', PLAIN, Object.assign({ age: 4 }, over.m3)),
    an('f1', 'Imani', F, '1', HALF_F, Object.assign({ age: 8 }, over.f1)),
    an('f2', 'Nala', F, '1', PERFECT_F, Object.assign({ age: 5 }, over.f2)),
    an('f3', 'Sefu', F, '1', PLAIN, Object.assign({ age: 4 }, over.f3)),
    an('p', 'Pup', M, '1', PLAIN, { juv: true, age: 1 }),
    an('n', 'Zawadi', F, '', PERFECT_F, Object.assign({ age: 12 }, over.n)),
]));
const names = list => list.map(x => x.name);
const pairNames = (m, info) => breedingPairsIn(m, '1', 'Lion', info).map(([a, b]) => `${a.name} x ${b.name}`);

test('only leaders breed: the leader male only, the leader female only, both', () => {
    const m = pack();
    const [rafiki, jabari, imani, nala] = ['m1', 'm2', 'f1', 'f2'].map(id => m.animals.get(id));
    // no rule: every male with every female
    assert.equal(herdFigures(m, 'Lion', INFO).pairs, 9);
    // the leader male only: Rafiki with each female
    assert.deepEqual(pairNames(m, LEAD_MALE), ['Rafiki x Imani', 'Rafiki x Nala', 'Rafiki x Sefu']);
    const male = herdFigures(m, 'Lion', LEAD_MALE);
    assert.equal(male.pairs, 3);
    assert.equal(male.chance, 0, 'Rafiki can\'t have a 100% young with any of them');
    assert.deepEqual(names(matesIn(m, jabari, '1', LEAD_MALE)), [], 'a male who doesn\'t lead has no mates');
    assert.deepEqual(names(matesIn(m, nala, '1', LEAD_MALE)), ['Rafiki']);
    // the leader female only: Imani with each male
    assert.deepEqual(pairNames(m, LEAD_FEMALE), ['Rafiki x Imani', 'Jabari x Imani', 'Tau x Imani']);
    const female = herdFigures(m, 'Lion', LEAD_FEMALE);
    assert.equal(female.pairs, 3);
    assert.equal(female.chance, 0.5, 'Jabari with Imani');
    assert.deepEqual(names(matesIn(m, nala, '1', LEAD_FEMALE)), []);
    assert.deepEqual(names(matesIn(m, jabari, '1', LEAD_FEMALE)), ['Imani']);
    // both: one pair, the leaders; the perfect pair that doesn't lead is
    // not a pair
    assert.deepEqual(pairNames(m, LEAD_BOTH), ['Rafiki x Imani']);
    const both = herdFigures(m, 'Lion', LEAD_BOTH);
    assert.equal(both.pairs, 1);
    assert.ok(both.top < 1 && figureTexts(both).chance === '', 'not the perfect pair\'s');
    assert.deepEqual(names(matesIn(m, rafiki, '1', LEAD_BOTH)), ['Imani']);
    assert.deepEqual(names(matesIn(m, imani, '1', LEAD_BOTH)), ['Rafiki']);
    assert.deepEqual(names(matesIn(m, jabari, '1', LEAD_BOTH)), []);
    // the game's leader flag leads, however young
    assert.deepEqual(pairNames(pack({ m3: { alpha: true } }), LEAD_BOTH), ['Tau x Imani']);
    // close kin are counted over the same pairs: the others are all siblings,
    // the leader male is not; the others don't mate, so they are no kin pairs
    const sibs = { par: ['gx', 'gy'] };
    const kin = pack({ m2: sibs, m3: sibs, f1: sibs, f2: sibs, f3: sibs });
    assert.equal(herdFigures(kin, 'Lion', INFO).kinPairs, 6);
    assert.equal(herdFigures(kin, 'Lion', LEAD_BOTH).kinPairs, 0);
    assert.equal(herdFigures(kin, 'Lion', LEAD_FEMALE).kinPairs, 2, 'Imani with her brothers Jabari and Tau');
});

test('a leader that can\'t breed: its sex has no breeder, so no pairs and nobody to name', () => {
    // the leader male on contraception (the game's leader flag, and the
    // eldest), or past breeding age: the next male does not take his place
    for (const over of [{ m1: { alpha: true, contra: true } }, { m1: { contra: true } }, { m1: { age: 16 } }]) {
        const m = pack(over);
        assert.deepEqual(pairNames(m, LEAD_BOTH), [], JSON.stringify(over));
        assert.deepEqual(pairNames(m, LEAD_MALE), [], JSON.stringify(over));
        assert.equal(herdFigures(m, 'Lion', LEAD_BOTH).pairs, 0);
        assert.equal(herdFigures(m, 'Lion', LEAD_BOTH).top, null);
        assert.deepEqual(names(matesIn(m, m.animals.get('f1'), '1', LEAD_BOTH)), [], 'the leader female has no mate');
        // the leader female only: the males still breed with her
        assert.equal(herdFigures(m, 'Lion', LEAD_FEMALE).pairs, 2);
    }
    // Zawadi comes from the trade centre and leads the females (the eldest):
    // with no male to breed, the planner's reason stays
    const plan = { moves: [{ id: 'n', to: '1', reason: 'from the trade centre into a breeding group' }] };
    const off = makeRun({ species: 'Lion', kind: 'auto', model: pack({ m1: { alpha: true, contra: true } }), info: LEAD_BOTH, destinations: DEST, plan });
    assert.equal(off.moves[0].why, 'from the trade centre into a breeding group');
    assert.equal(off.moves[0].chance, null);
    assert.deepEqual([off.before.pairs, off.after.pairs], [0, 0]);
    // with the leader male able to breed she pairs with him only
    const on = makeRun({ species: 'Lion', kind: 'auto', model: pack(), info: LEAD_BOTH, destinations: DEST, plan });
    assert.equal(on.moves[0].why, 'To breed with Rafiki');
    assert.deepEqual([on.before.pairs, on.after.pairs], [1, 1]);
});

test('a small chance keeps its "1 in N", and one pair of many sets the best young possible', () => {
    const herdOf = n => buildKinModel(snap([an('m', 'Big', M, '1', ONE_M)].concat(Array.from({ length: n }, (_, i) => an('f' + i, 'Cow ' + i, F, '1', i ? PLAIN : ONE_F)))));
    const f = herdFigures(herdOf(30), 'Lion', INFO);
    assert.equal(f.pairs, 30);
    assert.deepEqual([figureTexts(f).top, figureTexts(f).chance], ['100%', '1 in 256']);
    assert.ok(f.offspring < 0.8, 'the average is over all 30');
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

test('a run done with a wait not made: the wait is skipped, "not made: it was waiting", and counted', () => {
    const plan = {
        moves: [{ id: 'e', to: '1', reason: 'from the trade centre into a breeding group' }],
        waits: [{ id: 'c', to: '3', reason: 'breeding programme', after: ['e'] }],
    };
    const rec = makeRun({ species: 'Lion', kind: 'auto', startedAt: 0, model: herd(), info: INFO, destinations: DEST, plan });
    setMoveState(rec, 'e', 'moved');
    endRun(rec, 'done', 60000);
    assert.deepEqual(rec.moves.map(m => [m.id, m.state, m.note]), [['e', 'moved', undefined], ['c', 'skipped', 'not made: it was waiting']]);
    assert.deepEqual(runSummaryOf(rec).counts, { moved: 1, failed: 0, stopped: 0, skipped: 1, held: 0 });
});

test('a run that moved nothing is one line: date, kind, why', () => {
    const before = herd();
    const rec = makeRun({ species: 'Lion', kind: 'auto', months: 840, startedAt: 5, model: before, info: INFO, plan: { moves: [], held: [{ id: 'b', why: 'it left there lately' }] } });
    const line = endRun(rec, 'done', 9);
    assert.deepEqual(line, { v: 1, species: 'Lion', kind: 'auto', at: 840, start: 5, end: 9, ended: 'nothing', why: 'Zuri: it left there lately' });
    // the season its groups wait for, and the breeders with no partner, are told by the line too
    const waits = makeRun({ species: 'Lion', kind: 'auto', months: 840, startedAt: 5, model: before, info: INFO, plan: { moves: [], seasonUntil: 843.00004, programme: { after: { idle: 2 } } } });
    assert.deepEqual([waits.until, waits.idle], [843, 2]);
    const kept = unpackRun(JSON.parse(JSON.stringify(packRun(endRun(waits, 'done', 9)))));
    assert.deepEqual([kept.until, kept.idle], [843, 2]);
    // a game species id and wall-clock times as they come
    const real = Object.assign({}, line, { species: 'Warthog_Common', start: 1765763000000, end: 1765763040000, at: 843.4567 });
    assert.ok(runSize(real) < 190, `one line: ${runSize(real)} characters`);
    const quiet = endRun(makeRun({ species: 'Lion', kind: 'now', startedAt: 0, model: before, info: INFO, plan: {} }), 'done', 40000);
    assert.equal(quiet.why, 'the herd is as the plan wants it');
    // three days on, a quiet run still took under a minute; one that ended
    // without its end kept has no length, never "so far"
    assert.equal(lengthText(quiet, 72 * 3600000), 'took under a minute');
    assert.equal(lengthText({ start: 0, ended: 'nothing' }, 72 * 3600000), '');
    // a run whose moves were all refused is kept whole
    const r2 = makeRun({ species: 'Lion', kind: 'auto', model: before, info: INFO, destinations: DEST, plan: { moves: [{ id: 'e', to: '1', reason: 'breeding programme' }] } });
    setMoveState(r2, 'e', 'failed', 'the game refused it');
    assert.equal(endRun(r2, 'done').moves.length, 1);
});

// a run of n planned moves at park month at
const fakeRun = (at, n, kind = 'auto') => ({
    v: 1, species: 'Lion', kind, at, start: at * 1000, end: at * 1000 + 60000, ended: 'done',
    before: { offspring: 0.7, top: 0.9, chance: 0, kinPairs: 1, pairs: 9 },
    after: { offspring: 0.74, top: 1, chance: 0.0625, kinPairs: 0, pairs: 10 },
    moves: Array.from({ length: n }, (_, i) => ({ id: String(i), guid: 'g' + i, name: 'Animal ' + i, sex: i % 2, from: 'Habitat 12', to: 'Habitat 14', stage: 'programme', why: 'With Hondo +2', offspring: 0.76, top: 0.9, chance: 0, mates: ['Hondo', 'Kito', 'Tau'], state: 'moved' })),
    held: [{ id: 'h', guid: 'gh', name: 'Held', sex: 0, at: 'Habitat 12', why: 'it left there lately' }],
    notes: ['a note'],
});

const stored = list => list.reduce((s, r) => s + runSize(r) + 1, 1);

test('compaction: the oldest run loses its move table first, only as far as needed; the input is not changed', () => {
    const runs = [{ v: 1, species: 'Lion', kind: 'auto', at: 5, start: 1, end: 2, ended: 'nothing', why: 'x' }, fakeRun(10, 20), fakeRun(20, 20), fakeRun(30, 20)];
    const whole = stored(runs);
    const same = compactRuns(runs, whole);
    assert.deepEqual([same.summarised, same.bare, same.dropped], [0, 0, 0], 'within budget');
    assert.deepEqual(same.runs, runs);
    const one = compactRuns(runs, whole - 10);
    assert.deepEqual([one.summarised, one.bare, one.dropped], [1, 0, 0]);
    assert.equal(one.runs[1].moves, undefined);
    assert.deepEqual(one.runs[1].counts, { moved: 20, failed: 0, stopped: 0, skipped: 0, held: 1 });
    assert.deepEqual(one.runs[1].before, runs[1].before, 'the figures stay');
    assert.ok(one.runs[2].moves && one.runs[3].moves, 'newer runs stay whole');
    assert.ok(one.size <= whole - 10 && !one.over);
    assert.equal(runs[1].moves.length, 20);
});

test('compaction when years of runs don\'t fit: the newest whole, then figures, then marks, and the oldest gone', () => {
    // four runs a year for one species, one in three moving nothing, saved after each
    const BUDGET = 30000;
    let runs = [];
    let dropped = 0;
    for (let i = 0; i < 600; i++) {
        runs.push(i % 3 ? fakeRun(i * 3, 12) : { v: 1, species: 'Lion', kind: 'auto', at: i * 3, start: 1, end: 2, ended: 'nothing', why: 'the herd is as the plan wants it' });
        const c = compactRuns(runs, BUDGET);
        assert.ok(c.size <= BUDGET && !c.over);
        assert.equal(c.size, stored(c.runs), 'the size given is the size kept');
        dropped += c.dropped;
        runs = c.runs;
    }
    assert.equal(runs.length + dropped, 600);
    assert.equal(runs[runs.length - 1].at, 599 * 3, 'the newest is there');
    const form = r => (r.moves || r.why ? 'whole' : r.before ? 'figures' : r.bare ? 'mark' : '?');
    const forms = runs.map(form);
    const n = f => forms.filter(x => x === f).length;
    assert.ok(forms.lastIndexOf('mark') < forms.indexOf('figures') && forms.lastIndexOf('figures') < runs.findIndex(r => r.moves), 'oldest to newest: marks, figures, whole');
    assert.ok(n('whole') >= 8 && stored(runs.filter(r => form(r) === 'whole')) > BUDGET * 0.35, `${n('whole')} whole`);
    assert.ok(n('figures') >= 3, `${n('figures')} with figures`);
    assert.ok(n('mark') > 100, `${n('mark')} marks`);
    assert.equal(n('?'), 0);
    const marks = runs.filter(r => r.bare);
    assert.deepEqual(Object.keys(marks[0]).sort(), ['at', 'bare', 'ended', 'kind', 'moved', 'species']);
    assert.ok(marks.every(r => r.moved === (r.ended === 'nothing' ? 0 : 12)), 'a mark knows how many moved');
    assert.ok(marks.every((r, i) => !i || r.at === marks[i - 1].at + 3), 'no gap: the oldest go, not any between');
});

test('compaction: a run with no park date keeps its place: the newest of them stays whole', () => {
    const list = Array.from({ length: 100 }, (_, i) => fakeRun(i, 12));
    list[99].at = null;
    const c = compactRuns(list, 24000);
    assert.ok(c.dropped > 0 || c.bare > 0);
    assert.equal(c.runs[c.runs.length - 1], list[99]);
});

test('compaction: a run still going is left whole, and stored runs give what plain ones do', () => {
    const plain = Array.from({ length: 20 }, (_, i) => fakeRun(10 + i, 20));
    plain[3].moves[0].state = 'failed';
    const going = Object.assign(fakeRun(1, 20), { end: null, ended: null });
    going.moves.forEach(m => { m.state = 'planned'; });
    const c = compactRuns([going].concat(plain), 10);
    assert.equal(c.over, true);
    assert.deepEqual([c.runs.length, c.dropped], [1, 20], 'every ended run is gone');
    assert.equal(c.runs[0], going, 'the same object: its states are still set on it');
    const budget = Math.round(stored(plain) * 0.6);
    const a = compactRuns(plain.map(r => JSON.parse(JSON.stringify(packRun(r)))), budget), b = compactRuns(plain, budget);
    assert.ok(b.summarised > 3 && !b.over, `${b.summarised} summarised`);
    assert.deepEqual([a.summarised, a.bare, a.dropped, a.size], [b.summarised, b.bare, b.dropped, b.size]);
    assert.deepEqual(b.runs[3].counts, { moved: 19, failed: 1, stopped: 0, skipped: 0, held: 1 });
    assert.deepEqual(unpackRun(a.runs[19]).moves.map(m => m.state), plain[19].moves.map(m => m.state));
});

test('compaction: a run too big for its share of the room loses its table, it isn\'t dropped', () => {
    const c = compactRuns([fakeRun(1, 3), fakeRun(2, 200)], 24000);
    assert.equal(c.runs.length, 2);
    assert.equal(c.runs[1].moves, undefined);
    assert.equal(c.runs[1].counts.moved, 200);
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
                if (m.why.startsWith('To breed with ')) named++;
                assert.ok(whyOf(rec, m).full, `no explanation: ${m.why}`);
            }
            for (const h of rec.held) assert.ok(heldWhyOf(h).full, `no explanation: ${h.why}`);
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
    // the stored form is marked: storing it again or reading it as it is
    // changes nothing
    assert.equal(packed.packed, 1);
    assert.equal(back.packed, undefined);
    assert.equal(packRun(packed), packed, 'a stored record passes through');
    const mark = compactRuns([endRun(JSON.parse(JSON.stringify(rec)), 'done')].concat(fakeRun(900, 3)), 500).runs[0];
    assert.ok(Array.isArray(packRun(mark)) && runSize(mark) < 60, `a mark: ${JSON.stringify(packRun(mark))}`);
    assert.deepEqual(unpackRun(JSON.parse(JSON.stringify(packRun(mark)))), mark);
    assert.equal(runSize(packed), runSize(rec));
    assert.deepEqual(runSummaryOf(packed), runSummaryOf(rec));
    assert.equal(runSummaryOf(packed).counts.skipped, 1);
    // a plain record with held animals and no moves (stopped with nothing
    // planned) is not read as stored
    const none = endRun(makeRun({ species: 'Lion', kind: 'auto', model: before, info: INFO, plan: { held: [{ id: 'b', why: 'it left there lately' }] } }), 'stopped', 5);
    assert.deepEqual(none.moves, []);
    assert.equal(unpackRun(none), none);
    assert.deepEqual(unpackRun(JSON.parse(JSON.stringify(packRun(none)))).held, noId(none.held));
});
