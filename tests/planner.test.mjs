// The page's data side (release 1 plan Z4): the questions to Lua (asks.js), the herd from BEAST's snapshot (herd.js),
// each species' settings (settings.js) and the global ones (globals.js), and one species' run planned (planner.js): the
// same moves as Auto's own steps on the same inputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./gameface-loader.mjs', import.meta.url);
const J = '/js/mods/zbm/';
const load = name => import(new URL(`../pack/ZooBreedingMaster/UI/UIGameface${J}${name}`, import.meta.url));
const { ANSWER_MS, createAsks } = await load('asks.js');
const { createHerd } = await load('herd.js');
const { ADVANCED, MORE, UP_FRONT, createSettings } = await load('settings.js');
const { createPlanner, FACTS_MS, placesFor } = await load('planner.js');
const { staleWhy } = await load('plancheck.js');
const { endRun } = await load('run.js');
const { getPref, readSettings, OPTIMISER_PREF, SEARCH_PREF } = await load('globals.js');
const { getOptimiser, deepSettings } = await load('kinprogdeep.js');
const { planAutoRun } = await load('kinautocore.js');
const { noteModMove } = await load('kinautoledger.js');
const { planProgrammeAsync } = await load('kinprogramme.js');
const { buildKinModel } = await load('kincore.js');
const { START_TUNING } = await load('kinprogtune.js');
const { breedingPairsIn } = await load('explain.js');
const { makeZoo } = await import('./helpers/zoogen.mjs');

const clone = v => JSON.parse(JSON.stringify(v));
const LUA = readFileSync(new URL('../pack/ZooBreedingMaster/Main/database.zoobreedingmasterluadatabase.lua', import.meta.url), 'utf8');

test('asks: an answer in parts, two at once, Lua silent', async () => {
    const sent = [], timers = [], reports = [];
    const asks = createAsks({ trigger: (e, t) => sent.push([e, t]), setTimeout: (fn, ms) => { timers.push([fn, ms]); return timers.length - 1; }, clearTimeout: i => { timers[i] = null; }, report: (...a) => reports.push(a.join(' ')) });
    const a = asks.ask('species', 'Lion', '7', '100,101'), b = asks.ask('zoo');
    assert.deepEqual(sent, [['ZBM_Ask', 'a1\tspecies\tLion\t7\t100,101'], ['ZBM_Ask', 'a2\tzoo']]);
    asks.onAnswer('a1', 1, 2, '{"info":{"x"');
    asks.onAnswer('nobody', 1, 1, '{}');
    asks.onAnswer('a1', 2, 2, ':1},"errors":["room: no"]}');
    assert.deepEqual(await a, { info: { x: 1 }, errors: ['room: no'] });
    assert.match(reports[0], /^warn asking the game: room: no$/);
    asks.onAnswer('a2', 1, 1, '{broken');
    assert.equal(await b, null);
    assert.match(reports[1], /^error .*doesn't read/);
    const live = () => timers.filter(Boolean);
    assert.equal(live().length, 0, 'nothing waits: no timer');
    const c = asks.ask('zoo'), d = asks.ask('zoo');
    assert.equal(live().length, 1);
    assert.equal(live()[0][1], ANSWER_MS);
    live()[0][0]();
    assert.deepEqual([await c, await d, asks.waiting()], [null, null, 0]);
});

// ----- settings
const data = () => ({});
const zooModel = seed => buildKinModel(clone(makeZoo(seed).snap));

test('settings: the defaults of spec 7, each kept as the planner reads it, and only what changed', () => {
    const d = data();
    const s = createSettings(d, 't1');
    const defaults = Object.fromEntries([...UP_FRONT, ...MORE, ...ADVANCED].filter(x => x.kind !== 'habitats' && x.kind !== 'animals').map(x => [x.key, s.get('Lion', x.key)]));
    assert.deepEqual(defaults, { 'tune.goal': 'ceiling', every: 3, fill: 'balanced', trade: true, ratio: 'auto', step: 3, thin: true, 'tune.bondBreakCost': 'default', 'tune.kinRule': 'default',
        kin: 0.0625, 'tune.relatedPenalty': 'default', 'tune.spareOut': 'default', 'tune.outsiderCost': 'default', 'tune.overCapacityPenalty': 'default', 'tune.structurePenalty': 'default',
        'tune.lineBonus': 'default', 'tune.strandBonus': 'default', 'tune.moveCost': 'default' });
    assert.deepEqual([d.auto.sp, d.more], [{}, {}], 'reading keeps nothing');
    assert.deepEqual(s.of('Lion').tune, START_TUNING);
    for (const x of [...UP_FRONT, ...MORE, ...ADVANCED]) {
        if (!x.choices) continue;
        for (const c of x.choices) {
            s.set('Lion', x.key, c.id);
            assert.equal(s.get('Lion', x.key), c.id, `${x.key} = ${c.id}`);
        }
        s.set('Lion', x.key, defaults[x.key]);
        assert.equal(s.get('Lion', x.key), defaults[x.key], x.key);
    }
    s.set('Lion', 'trade', false);
    s.set('Lion', 'tune.goal', 'default');
    s.set('Lion', 'tune.lineBonus', 'high');
    s.set('Lion', 'kin', 0.25);
    const back = createSettings(clone(d), 't2');
    assert.equal(back.get('Lion', 'trade'), false);
    assert.deepEqual(back.of('Lion').tune, { lineBonus: 'high' }, 'Average young is kept, though it is the planner\'s default');
    assert.equal(back.of('Lion').kin, 0.25);
    assert.deepEqual(back.of('Zebra').tune, START_TUNING, 'another species is untouched');
    assert.deepEqual(back.auto(), []);
    back.set('Lion', 'on', true);
    assert.deepEqual(back.auto(), ['Lion']);
});

test('settings: Run every shortened counts from now; broken data reads as the defaults', () => {
    const d = data();
    const s = createSettings(d, 't');
    s.set('Lion', 'on', true, 840);
    d.auto.sp.Lion.next = 850;
    s.set('Lion', 'every', 1, 841);
    assert.equal(s.of('Lion').next, 842);
    for (const bad of [{ auto: 7, more: [], habitats: 'x' }, { auto: { v: 1 }, more: { Lion: 'x' } }]) {
        const b = createSettings(bad, 't');
        assert.equal(b.get('Lion', 'every'), 3);
        b.set('Lion', 'ratio', '1:2');
        assert.equal(b.get('Lion', 'ratio'), '1:2');
    }
});

test('habitats set aside and animals hands off: found again after the zoo loads with new entity ids', () => {
    const z = makeZoo(2);
    const snap = clone(z.snap);
    snap.habs = snap.habitats.map((h, i) => ({ id: h.id, name: h.name, hid: `h${i}` }));
    const model = buildKinModel(clone(snap));
    const sp = z.species[0];
    const hab = snap.habitats[0].id, pin = snap.animals.find(a => a.species === sp);
    const d = data();
    const s = createSettings(d, 't1');
    assert.equal(s.habitats(model).size, 0);
    s.toggleHabitat(sp, model, hab);
    assert.deepEqual(Array.from(s.habitats(model).get(hab)), [sp]);
    s.togglePin(model, pin.id);
    assert.deepEqual(s.pins(sp, model).map(a => a.id), [pin.id]);
    // the next load: every entity id another
    const ids = new Map();
    const other = id => { if (!ids.has(id)) ids.set(id, String(9000 + ids.size)); return ids.get(id); };
    const later = clone(snap);
    for (const h of later.habitats) h.id = other(h.id);
    for (const h of later.habs) h.id = other(h.id);
    for (const a of later.animals) { a.id = other(a.id); if (a.hab) a.hab = other(a.hab); }
    const next = buildKinModel(later);
    const t = createSettings(clone(d), 't2');
    t.rekey(next);
    assert.deepEqual(Array.from(t.habitats(next).keys()), [other(hab)]);
    assert.deepEqual(t.pins(sp, next).map(a => a.guid), [pin.guid]);
    t.toggleHabitat(sp, next, other(hab));
    assert.equal(t.habitats(next).size, 0);
});

// ----- the global settings
const handle = over => key => Object.assign({ search: 'Standard', optimiser: 'Classic', deep: 'Standard', deepStarts: '16', deepEffort: '1', deepRepair: 'Light', deepMinutes: '30', deepPatience: 'Off' }, over)[key];

test('the global settings: every option of the registration is one the planner knows', () => {
    const fields = Array.from(LUA.matchAll(/key = "(\w+)", type = "choice", options = \{ ([^}]*) \}, default = "([^"]*)"/g)).map(m => [m[1], Array.from(m[2].matchAll(/"([^"]*)"/g)).map(x => x[1]), m[3]]);
    assert.equal(fields.length, 8);
    readSettings(handle(Object.fromEntries(fields.map(([k, , d]) => [k, d]))));
    assert.equal(getPref(SEARCH_PREF), 'default');
    assert.deepEqual(getOptimiser(), { engine: 'classic', preset: 'standard', cpu: 'normal' });
    const seen = key => new Set(fields.find(f => f[0] === key)[1].map(v => {
        readSettings(handle(Object.assign({ deep: 'Custom' }, { [key]: v })));
        return JSON.stringify([getPref(SEARCH_PREF), getOptimiser(), deepSettings()]);
    })).size;
    for (const [key, options] of fields) assert.equal(seen(key), options.length, `${key}: each option its own value`);
    readSettings(handle({ deep: 'Custom', deepMinutes: 'No limit', deepPatience: '4', deepStarts: '4096' }));
    assert.deepEqual([deepSettings().limitMin, deepSettings().patience, deepSettings().starts], [0, 4, 4096]);
    readSettings(handle({}));
    assert.ok(getPref(OPTIMISER_PREF));
});

// ----- the herd
test('the herd: species with their counts, one model a close-kin line, BEAST\'s snapshot not changed', () => {
    const z = makeZoo(3);
    const snap = clone(z.snap);
    const before = JSON.stringify(snap);
    const herd = createHerd();
    assert.deepEqual([herd.known(), herd.species(), herd.model()], [false, [], null]);
    herd.take(snap);
    const row = herd.of(z.species[0]);
    const mine = snap.animals.filter(a => a.species === z.species[0]);
    assert.equal(row.animals, mine.length);
    assert.equal(row.adults + row.young, mine.length);
    assert.equal(row.young, mine.filter(a => a.juv).length);
    assert.deepEqual(new Set(row.habitats), new Set(mine.map(a => a.hab).filter(Boolean)));
    assert.equal(row.trade, mine.filter(a => a.lt === 'trade').length);
    assert.equal(herd.model(), herd.model(1 / 16));
    assert.notEqual(herd.model(0.25), herd.model());
    assert.equal(herd.model(0.25).closeKinship, 0.25);
    assert.equal(JSON.stringify(snap), before);
    const print = herd.print(z.species[0]);
    const moved = clone(z.snap);
    moved.animals.find(a => a.species === z.species[0]).hab = '';
    herd.take(moved);
    assert.notEqual(herd.print(z.species[0]), print, 'a moved animal changes what a plan depends on');
    // a shoal or a colony has no animals of its own to move
    const shoal = clone(z.snap);
    shoal.speciesFacts[z.species[0]].collective = true;
    herd.take(shoal);
    assert.deepEqual([herd.of(z.species[0]), herd.species().map(s => s.species)], [null, z.species.slice(1)]);
});

// ----- a plan
// open: as the game has it, every habitat suits every species, and one more stands empty
function setup(seed, over = {}) {
    const z = makeZoo(seed);
    if (over.open) {
        const free = { id: 'free', name: 'Free', hid: 'free' };
        z.snap.habitats.push(free);
        z.dest.habitats.push({ id: free.id, name: free.name });
        for (const sp of z.species) {
            for (const h of z.snap.habitats) {
                z.dest.bySpecies[sp][h.id] = { ok: true };
                z.info[sp].habitats[h.id] = z.info[sp].habitats[h.id] || Object.values(z.info[sp].habitats)[0];
            }
        }
    }
    const herd = createHerd();
    herd.take(clone(z.snap));
    const d = data();
    const settings = createSettings(d, 't');
    const asked = [];
    let now = 1000;
    const habitats = [];        // the habitats each ask about a species named
    const asks = { ask: (kind, sp, sample, habs) => {
        asked.push(sp || kind);
        if (kind === 'species') habitats.push(habs.split(',').filter(Boolean));
        if (over.silent) return Promise.resolve(null);
        return Promise.resolve(kind === 'zoo' ? { mode: 'franchise', year: 71, month: 2, monthProp: 0.5, tcMax: 150, tcCount: over.full ? 150 : 10 } : clone({ destinations: z.dest, info: z.info[sp], stored: 2 }));
    } };
    const searched = [];        // the options each search was given
    const search = (model, species, info, destinations, o) => { searched.push(o.options); return planProgrammeAsync(model, species, info, destinations, o); };
    const planner = createPlanner({ asks, herd, settings: () => settings, now: () => (now += 10), search, sent: over.sent });
    return { z, herd, settings, planner, asked, habitats, searched, later: ms => { now += ms; } };
}

test('a plan is Auto\'s own, for every species of a zoo', async () => {
    readSettings(handle({}));
    let moves = 0;
    for (const seed of [1, 2]) {
        const { z, planner } = setup(seed);
        for (const sp of z.species) {
            const { run, why } = await planner.plan(sp, 'manual');
            assert.equal(why, undefined);
            const model = buildKinModel(clone(z.snap));
            const own = planAutoRun({ model, species: sp, info: z.info[sp], destinations: placesFor(z.dest, model, sp, new Map()), settings: { on: true }, view: {}, tradeFree: 140, tune: Object.assign({}, START_TUNING), months: 71 * 12 + 1.5 });
            assert.deepEqual(run.moves.map(m => [m.id, m.stage]), own.moves.concat(own.waits).map(m => [String(m.id), m.stage || 'programme']), `${seed} ${sp}`);
            assert.ok(run.kind === 'manual' && run.at === 71 * 12 + 1.5 && run.moves.every(m => m.state === 'planned'));
            assert.equal(run.idle, own.programme.after.idle);
            moves += run.moves.length;
        }
    }
    assert.ok(moves > 10, `${moves} moves`);
});

test('a species\' settings reach its plan', async () => {
    const { z, settings, planner } = setup(1);
    const sp = z.species.find(x => z.snap.animals.filter(a => a.species === x).length > 12) || z.species[0];
    const base = (await planner.plan(sp, 'manual')).run.moves.length;
    settings.set(sp, 'step', 0);
    settings.set(sp, 'thin', false);
    const fewest = (await planner.plan(sp, 'manual')).run;
    assert.ok(fewest.moves.length < base, `${fewest.moves.length} of ${base}`);
    assert.ok(fewest.moves.every(m => m.stage !== 'thin'));
    for (const a of z.snap.animals.filter(x => x.species === sp)) settings.togglePin(buildKinModel(clone(z.snap)), a.id);
    assert.equal((await planner.plan(sp, 'manual')).run.moves.length, 0, 'every animal hands off');
});

test('the close-kin line reaches the plan: first cousins are close kin at 1/16, not at 1/4', async () => {
    const { z, herd, settings, planner } = setup(1);
    const snap = clone(z.snap);
    const sp = z.species[0];
    // two of its breeders in one habitat, made first cousins
    const model = herd.model();
    const [one, two] = Array.from(model.groups.keys()).flatMap(hab => breedingPairsIn(model, hab, sp, z.info[sp]))[0];
    const [m, f] = [one, two].map(x => snap.animals.find(a => a.id === x.id));
    for (const a of snap.animals) if (a.species === sp) a.par = [];
    m.par = ['p1', 'p2'];
    f.par = ['p3', 'p4'];
    snap.anc = { p1: ['gp1', 'gp2'], p3: ['gp1', 'gp2'] };
    herd.take(snap);
    const kin = async line => { settings.set(sp, 'kin', line); return (await planner.plan(sp, 'manual')).run.before.kinPairs; };
    assert.deepEqual([await kin(0.0625), await kin(0.25)], [1, 0]);
});

test('a full trade centre reaches the plan: nothing is sent there', async () => {
    let sent = 0, kept = 0;
    for (const seed of [1, 2, 3]) {
        const room = setup(seed), full = setup(seed, { full: true });
        const tc = r => r.run.moves.filter(m => m.to === 'Trade centre').length;
        for (const sp of room.z.species) {
            sent += tc(await room.planner.plan(sp, 'manual'));
            kept += tc(await full.planner.plan(sp, 'manual'));
        }
    }
    assert.ok(sent > 0 && kept === 0, `${sent} sent; with no room ${kept}`);
});

test('with no habitat set aside a species goes where it lives and to free habitats, never in with others; set aside, where the player says', async () => {
    const ok = { ok: true };
    const dest = { habitats: [], bySpecies: { Lion: { 1: ok, 2: ok, 3: ok, 4: ok, 5: { ok: false, reason: 'the water is saltwater' } }, Crab: { 1: ok } } };
    const before = JSON.stringify(dest);
    // 1 lions and crabs, 2 crabs alone, 3 free, 4 a dead crab's
    const model = { animals: new Map([['Lion', '1'], ['Crab', '1'], ['Crab', '2'], ['Crab', '4', false], ['Crab', '']].map(([species, hab, alive], i) => [String(i), { species, hab, alive }])) };
    const to = (species, aside) => Object.entries(placesFor(dest, model, species, aside).bySpecies[species]).filter(([, d]) => d.ok).map(([h]) => h);
    assert.deepEqual(to('Lion', new Map()), ['1', '3', '4']);
    assert.deepEqual(to('Lion', new Map([['2', new Set(['Lion'])]])), ['1', '2', '3', '4'], 'the player set one aside: the programme keeps to it itself');
    assert.equal(placesFor(dest, model, 'Lion', new Map()).bySpecies.Lion[2].reason, 'Another species lives there');
    assert.equal(placesFor(dest, model, 'Lion', new Map()).bySpecies.Crab, dest.bySpecies.Crab);
    assert.equal(JSON.stringify(dest), before);
    // whole plans on seeded zoos
    let into = 0, free = 0, moves = 0;
    for (let i = 1; i <= 14; i++) {
        const { z, planner } = setup(i, { open: true });
        const names = new Map(z.snap.habitats.map(h => [h.name, h.id]));
        const live = (hab, sp) => z.snap.animals.filter(a => a.hab === hab && (!sp || a.species === sp)).length;
        for (const sp of z.species) {
            const { run } = await planner.plan(sp, 'manual');
            for (const m of run.moves) {
                if (!names.has(m.to)) continue;
                moves += 1;
                assert.ok(live(names.get(m.to), sp) || !live(names.get(m.to)), `zoo ${i}: ${sp} in with others at ${m.to}`);
                free += live(names.get(m.to)) ? 0 : 1;
            }
            const raw = planAutoRun({ model: buildKinModel(clone(z.snap)), species: sp, info: z.info[sp], destinations: z.dest, settings: { on: true }, view: {}, tradeFree: 140, tune: Object.assign({}, START_TUNING), months: 853.5 });
            into += raw.moves.filter(m => m.to !== 'trade' && live(String(m.to)) && !live(String(m.to), sp)).length;
        }
    }
    assert.ok(moves > 50 && free > 0 && into > 10, `${moves} moves, ${free} to free habitats; the carried planner alone sends ${into} in with others`);
});

test('where an animal was just sent, or will go once another has left, is taken: no other species is planned into it', async () => {
    // each plan of the seeded zoos that fills the free habitat; another species' animal on its way there changes it
    let taken = 0, own = 0;
    for (let i = 1; i <= 14; i++) {
        const open = setup(i, { open: true });
        for (const sp of open.z.species) {
            const first = await open.planner.plan(sp, 'auto');
            if (!first.todo.some(t => t.to === 'free')) continue;
            const other = open.z.snap.animals.find(a => a.species !== sp && a.hab);
            if (!other) continue;
            const theirs = setup(i, { open: true, sent: () => [{ id: String(other.id), to: 'free' }] });
            const second = await theirs.planner.plan(sp, 'auto');
            assert.equal(second.todo.some(t => t.to === 'free'), false, `zoo ${i} ${sp}`);
            taken += 1;
            // one of its own on its way there: not free, but its own; the plan knows who is expected
            const mine = open.z.snap.animals.find(a => a.species === sp && a.hab && !a.juv && !first.todo.some(t => t.id === String(a.id)));
            const its = setup(i, { open: true, sent: () => [{ id: String(mine.id), to: 'free' }] });
            const third = await its.planner.plan(sp, 'auto');
            if (!third.todo.some(t => t.to === 'free')) continue;
            assert.equal(third.uses.habitats.get('free').adults.has(String(mine.id)), true, `zoo ${i} ${sp}`);
            own += 1;
        }
    }
    assert.ok(taken > 5 && own > 2, `${taken} plans with the habitat taken, ${own} with one of its own on its way there`);
});

test('an animal a run moved stays put for a year in Auto\'s plans; a Manual plan may move it, and neither moves one hands off', async () => {
    const { z, herd, settings, planner } = setup(1);
    const sp = z.species.find(s => s === 'Wolf') || z.species[0];
    const ids = r => r.todo.map(t => t.id).sort();
    const before = await planner.plan(sp, 'auto');
    assert.ok(before.todo.length > 2);
    const held = before.todo[0].id, model = herd.model();
    noteModMove(settings.ledger, model, held, model.animals.get(held).hab, 'elsewhere', (71 * 12 + 1.5) / 12 - 0.5);
    const auto = await planner.plan(sp, 'auto'), now = await planner.plan(sp, 'now'), manual = await planner.plan(sp, 'manual');
    assert.deepEqual([ids(auto).includes(held), ids(now).includes(held), ids(manual)], [false, false, ids(before)]);
    // a year on, it may move again
    for (const h of Object.values(settings.ledger.hist)) for (const x of h) x[2] -= 0.6;
    assert.deepEqual(ids(await planner.plan(sp, 'auto')), ids(before));
    settings.togglePin(model, held);
    for (const kind of ['auto', 'manual']) assert.equal(ids(await planner.plan(sp, kind)).includes(held), false, kind);
});

test('Thin out alone: the animals Auto\'s own run thins out, whatever the species\' other steps are set to, and nothing is searched', async () => {
    let moves = 0;
    for (const seed of [1, 2, 4, 6]) {
        const { z, planner, settings, searched } = setup(seed);
        for (const sp of z.species) {
            const own = await planner.plan(sp, 'auto');
            const searches = searched.length;
            settings.set(sp, 'thin', false);
            settings.set(sp, 'trade', false);
            const { run, todo } = await planner.plan(sp, 'thin');
            assert.deepEqual(run.moves.map(m => [m.id, m.why]), own.run.moves.filter(m => m.stage === 'thin').map(m => [m.id, m.why]), `${seed} ${sp}`);
            assert.deepEqual([run.kind, searched.length, todo.every(t => t.to === 'trade'), run.moves.every(m => m.stage === 'thin')], ['thin', searches, true, true]);
            moves += run.moves.length;
        }
    }
    assert.ok(moves > 10, `${moves} moves`);
    // a leader too old to breed goes with the whole run, which finds the group another one, not with Thin out
    const { z, planner, herd } = setup(1);
    Object.assign(z.info.Wolf, { leaderMale: true, leaderFemale: true });
    const leads = async kind => (await planner.plan('Wolf', kind)).run.moves.filter(m => /and it leads its group/.test(m.why)).length;
    let found = 0;
    for (const { id } of z.snap.animals.filter(a => a.species === 'Wolf' && a.hab && !a.juv && !a.preg)) {
        const snap = clone(z.snap);
        Object.assign(snap.animals.find(a => a.id === id), { age: 12, infertile: true, alpha: true });
        herd.take(snap);
        if (!await leads('auto')) continue;
        found += 1;
        assert.equal(await leads('thin'), 0);
    }
    assert.ok(found > 0);
});

// a few animals' Vitality and Longevity strands made the best there are, the same ones each time
function withStrongGenes(snap, share) {
    let x = 12345;
    const next = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    for (const a of snap.animals) if (a.genes) for (const k of ['S', 'L']) a.genes[k] = a.genes[k].replace(/^.{6}|.{6}$/g, h => (next() < share ? 'AAAAAA' : h));
    return snap;
}
test('Thin out alone parts no pair a 100% young depends on, as Auto\'s own run doesn\'t', async () => {
    for (const [seed, share, fill, id, why] of [[1, 0.15, 'balanced', '33', /^held: brings the 6\/6 Vitality strand/], [37, 0.6, 'core', '26', /^the best pair for a 100% young/]]) {
        const { z, planner, settings, herd } = setup(seed);
        herd.take(withStrongGenes(clone(z.snap), share));
        settings.set('Zebra', 'fill', fill);
        const own = await planner.plan('Zebra', 'auto'), alone = await planner.plan('Zebra', 'thin');
        assert.deepEqual(alone.run.moves.map(m => m.id), own.run.moves.filter(m => m.stage === 'thin').map(m => m.id), `seed ${seed}`);
        assert.match(alone.run.held.find(h => h.id === id).why, why);
    }
});

test('Thin out alone with nobody to send away says why', async () => {
    const { planner, settings } = setup(2);
    const roomy = await planner.plan('Lion', 'thin');
    assert.deepEqual([roomy.todo, roomy.run.notes[0], endRun(roomy.run, 'done').why], [[], 'No habitat has more adults than the room kept for them', 'No habitat has more adults than the room kept for them']);
    settings.set('Lion', 'fill', 'core');
    const full = await planner.plan('Lion', 'thin');
    assert.equal(full.todo.length, 0);
    assert.match(full.run.notes[0], /^\S.* has 2 adults more than the room kept for them, but none to spare$/);
    // on Auto, the ones a run moved within the year are why: each adult of the wolves' habitats here
    const { planner: auto, settings: s, herd } = setup(1);
    s.set('Wolf', 'on', true);
    const model = herd.model();
    for (const a of model.animals.values()) if (a.species === 'Wolf' && a.hab) noteModMove(s.ledger, model, a.id, '2', a.hab, (71 * 12 + 1.5) / 12 - 0.2);
    const kept = await auto.plan('Wolf', 'thin');
    assert.equal(kept.todo.length, 0);
    const text = kept.run.notes[0].match(/^(.+) has \d+ adults? more than the room kept for them, but none to spare: (\d+) were moved within the year, so Auto leaves them there$/);
    assert.ok(text, kept.run.notes[0]);
    assert.ok(Number(text[2]) >= 3);
    // the trade center is full: its own reason, on the animals' rows
    const { planner: packed } = setup(1, { full: true });
    const r = await packed.plan('Wolf', 'thin');
    assert.deepEqual([r.todo.length, r.run.held.length, r.run.held[0].why], [0, 4, 'the trade centre is full']);
    assert.ok(!r.run.notes.some(n => /room kept for them/.test(n)), r.run.notes.join(' / '));
    // the room of the habitats it lives in is what Thin out goes by: not known, the card says so
    const { z, planner: blind } = setup(2);
    z.info.Lion.habitats = {};
    assert.match((await blind.plan('Lion', 'thin')).estimates[0], /^Uses estimates: the game gave no space figures for \S/);
});

test('Thin out alone heeds the year\'s hold on an Auto species, and hands off always', async () => {
    const { herd, settings, planner } = setup(1);
    const ids = async () => (await planner.plan('Wolf', 'thin')).todo.map(t => t.id).sort();
    const before = await ids();
    assert.ok(before.length > 2);
    const held = before[0], model = herd.model();
    noteModMove(settings.ledger, model, held, model.animals.get(held).hab, 'elsewhere', (71 * 12 + 1.5) / 12 - 0.5);
    assert.deepEqual(await ids(), before, 'Manual: the player looks it over');
    settings.set('Wolf', 'on', true);
    assert.equal((await ids()).includes(held), false, 'Auto');
    settings.set('Wolf', 'on', false);
    settings.togglePin(model, held);
    assert.equal((await ids()).includes(held), false, 'hands off');
});

test('Thin out alone: Stop while the game is asked; out of date when the habitats it thins have changed', async () => {
    const { z, herd, settings, planner } = setup(1);
    const going = planner.plan('Wolf', 'thin');
    planner.stop();
    assert.deepEqual(await going, { why: 'stopped' });
    const plan = await planner.plan('Wolf', 'thin');
    const names = { species: s => s, place: plan.place };
    const stale = snap => { herd.take(snap); return staleWhy(plan.uses, herd.model(), settings.planPrint('Wolf', herd.model()), names); };
    assert.equal(stale(clone(z.snap)), null);
    const moved = new Set(plan.todo.map(t => t.id));
    const from = z.snap.animals.find(a => String(a.id) === plan.todo[0].id).hab;
    const gone = clone(z.snap);
    const other = gone.animals.find(a => a.species === 'Wolf' && a.hab === from && !a.juv && !moved.has(String(a.id)));
    other.hab = gone.habitats.find(h => h.id !== from).id;
    assert.equal(stale(gone), `${other.name} has left ${plan.place(from)}`, 'one adult fewer there: it may send one too many');
});

test('Classic search, a global setting, reaches the search: how many layouts it may try, and how long', async () => {
    const limits = async word => {
        readSettings(handle({ search: word }));
        const { z, planner, searched } = setup(1);
        await planner.plan(z.species[0], 'manual');
        return [searched[0].maxEvaluations, searched[0].timeBudgetMs];
    };
    const all = [];
    for (const word of ['Quick', 'Standard', 'Long', 'Very long']) all.push(await limits(word));
    readSettings(handle({}));
    assert.deepEqual([all[0], all[2], all[3]], [[600000, 1500], [10000000, 20000], [30000000, 60000]]);
    assert.ok(all[1][0] > all[0][0] && all[1][0] < all[2][0], `Standard between Quick and Long: ${all[1]}`);
});

test('a habitat set aside for a species is asked about, though none of it lives there', async () => {
    const { z, herd, settings, planner, habitats } = setup(1);
    const sp = z.species[0];
    await planner.askSpecies(sp);
    const own = herd.of(sp).habitats;
    const other = z.snap.habitats.find(h => !own.includes(h.id)).id;
    settings.toggleHabitat(sp, herd.model(), other);
    await planner.askSpecies(sp);
    assert.deepEqual(habitats, [own.slice().sort(), own.concat(other).sort()], 'asked again at once, the new one with them');
});

test('one plan at a time; Stop ends it; the facts are asked again after a minute; Lua silent', async () => {
    const { z, planner, asked, later } = setup(1);
    const sp = z.species[0];
    const first = planner.plan(sp, 'manual');
    assert.equal(planner.job().species, sp);
    assert.deepEqual(await planner.plan(sp, 'manual'), { why: 'busy' });
    planner.stop();
    assert.deepEqual(await first, { why: 'stopped' });
    assert.equal(planner.job(), null);
    asked.length = 0;
    await planner.askSpecies(sp);
    assert.deepEqual(asked, [], 'still fresh');
    assert.equal(planner.facts(sp).stored, 2);
    later(FACTS_MS);
    await planner.askSpecies(sp);
    assert.deepEqual(asked, [sp]);
    assert.deepEqual(await setup(1, { silent: true }).planner.plan(sp, 'manual'), { why: 'no answer' });
    assert.deepEqual(await planner.plan('Nothing_Here', 'manual'), { why: 'no answer' });
});

test('Deep plans a Manual run only, and Stop keeps its best so far', async () => {
    readSettings(handle({ optimiser: 'Deep', deep: 'Custom', deepStarts: '4096', deepMinutes: 'No limit' }));
    const { z, planner } = setup(1);
    const sp = z.species.find(x => z.snap.animals.filter(a => a.species === x).length > 12) || z.species[0];
    const p = planner.plan(sp, 'manual');
    const manual = planner.job();
    const poll = setInterval(() => { if (planner.job() && planner.job().deep && planner.job().progress > 0) planner.stop(); }, 5);
    const { run } = await p;
    assert.ok(run && run.moves.length > 0);
    const going = planner.plan(sp, 'now');
    const now = planner.job();
    const { run: auto } = await going;
    clearInterval(poll);
    assert.deepEqual([manual.deep, now.deep], [true, false]);
    assert.ok(auto, 'Run now searches as Auto does, to its end');
    readSettings(handle({}));
});

test('a plan\'s estimates name the habitats the species lives in or goes to, not every free one the game hasn\'t measured', async () => {
    readSettings(handle({}));
    let used = 0;
    for (const seed of [1, 2]) {
        const { z, planner } = setup(seed, { open: true });
        for (const sp of z.species) {
            const free = z.info[sp].habitats.free;
            z.info[sp].habitats.free = { calculating: true };
            const { run, todo, estimates } = await planner.plan(sp, 'manual');
            const goes = todo.some(t => t.to === 'free');
            assert.equal(estimates.some(t => /still measuring Free/.test(t)), goes, `${seed} ${sp}: ${run.moves.length} moves`);
            used += goes ? 1 : 0;
            z.info[sp].habitats.free = free;
        }
    }
    const { z, planner } = setup(1, { open: true });
    const sp = z.species[0], home = z.snap.animals.find(a => a.species === sp && a.hab).hab;
    z.info[sp].habitats[home] = {};
    assert.match((await planner.plan(sp, 'manual')).estimates.join(), /no space figures for/, 'one it lives in');
    assert.ok(used > 0, 'some plans go there');
});
