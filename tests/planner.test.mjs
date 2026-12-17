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
const { settleRuns } = await load('runner.js');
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

test('habitats picked and animals hands off: found again after the zoo loads with new entity ids', () => {
    const z = makeZoo(2);
    const snap = clone(z.snap);
    snap.habs = snap.habitats.map((h, i) => ({ id: h.id, name: h.name, hid: `h${i}` }));
    const model = buildKinModel(clone(snap));
    const sp = z.species[0];
    const hab = snap.habitats[0].id, pin = snap.animals.find(a => a.species === sp);
    const d = data();
    const s = createSettings(d, 't1');
    assert.equal(s.habitats(model).size, 0);
    const own = s.placesOf(sp, model).ids, third = snap.habitats.find(h => !own.includes(h.id)).id;
    s.toggleHabitat(sp, model, third);
    assert.deepEqual(Array.from(s.habitats(model).keys()).sort(), own.concat(third).sort(), 'the first one picked keeps the ones it lives in');
    for (const h of own.concat(third)) if (h !== hab) s.toggleHabitat(sp, model, h);
    if (!own.concat(third).includes(hab)) s.toggleHabitat(sp, model, hab);
    assert.deepEqual(Array.from(s.habitats(model)), [[hab, new Set([sp])]]);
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
        z.snap.habs.push(free);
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
            const own = planAutoRun({ model, species: sp, info: z.info[sp], destinations: placesFor(z.dest, sp, { ids: z.snap.animals.filter(a => a.species === sp && a.hab).map(a => a.hab), picked: false }), settings: { on: true }, view: {}, tradeFree: 140, tune: Object.assign({}, START_TUNING), months: 71 * 12 + 1.5 });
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

// a small zoo: 1 lions and crabs, 2 crabs alone, 3 empty, 4 a dead crab's, 5 a lion on its own, one lion at the trade centre
const LIVES = [['l1', 'Lion', '1'], ['c1', 'Crab', '1'], ['c2', 'Crab', '2'], ['c3', 'Crab', '4', false], ['c4', 'Crab', ''], ['l2', 'Lion', '5'], ['l3', 'Lion', '']];
function small(list = LIVES) {
    const habitats = ['1', '2', '3', '4', '5'].map(id => [id, { id, name: `Pen ${id}`, kind: 'habitat' }]);
    return { animals: new Map(list.map(([id, species, hab, alive = true]) => [id, { id, guid: `g${id}`, species, hab, alive }])), habitats: new Map(habitats), snapshot: { habs: habitats.map(([id]) => ({ id, name: `Pen ${id}`, hid: `h${id}` })) } };
}
const at = (s, sp, model, sent) => s.placesOf(sp, model, sent).ids.sort();

test('where a species may go: the habitats it lives in and never another empty one, till the player picks', () => {
    const d = data(), s = createSettings(d, 't'), model = small();
    assert.deepEqual([at(s, 'Lion', model), at(s, 'Crab', model), at(s, 'Zebra', model)], [['1', '5'], ['1', '2'], []]);
    assert.deepEqual(at(s, 'Lion', model, [{ id: 'l3', to: '3' }, { id: 'c1', to: 'trade' }]), ['1', '3', '5'], 'one on its way to an empty habitat');
    assert.deepEqual(at(s, 'Crab', model, [{ id: 'c1', to: 'trade' }]), ['1', '2'], 'the trade centre is no habitat');
    assert.deepEqual(d.habitats, {}, 'only looked at: nothing is kept');
    // it follows the animals
    assert.deepEqual(at(s, 'Lion', small(LIVES.map(x => (x[0] === 'l2' ? ['l2', 'Lion', '3'] : x)))), ['1', '3']);
    // the first one ticked keeps the others; from then on it is as the player says
    s.toggleHabitat('Lion', model, '3');
    assert.deepEqual([at(s, 'Lion', model), s.placesOf('Lion', model).picked], [['1', '3', '5'], true]);
    assert.deepEqual(at(s, 'Crab', model), ['1', '2'], 'the crabs keep the pen they share with lions');
    for (const h of ['1', '5']) s.toggleHabitat('Lion', model, h);
    assert.deepEqual(at(s, 'Lion', model), ['3']);
    // the last one unticked: where it lives again
    s.toggleHabitat('Lion', model, '3');
    assert.deepEqual([at(s, 'Lion', model), d.habitats], [['1', '5'], {}]);
    // one of its own unticked first: a run going on moves nobody there any more
    const no = () => ['1', '5', '3', 'trade'].map(h => s.unticked('Lion', model, h));
    assert.deepEqual(no(), [false, false, false, false], 'no list of the player\'s');
    s.toggleHabitat('Lion', model, '1');
    assert.deepEqual(at(s, 'Lion', model), ['5']);
    assert.deepEqual([no(), s.unticked('Crab', model, '1')], [[true, false, true, false], false]);
    s.toggleHabitat('Lion', model, '5');
    assert.deepEqual(at(s, 'Lion', model), ['1', '5']);
});

test('a habitat a run emptied stays its species\', also after a restart; one the player emptied, or where others live now, doesn\'t', () => {
    const d = data(), s = createSettings(d, 't1'), model = small();
    // two leave pen 1 of three lions: not empty yet
    const three = small(LIVES.concat([['l4', 'Lion', '1'], ['l5', 'Lion', '1']]));
    s.ranFrom('Lion', three, '1', 'trade', new Set(['l1', 'l4']));
    assert.deepEqual(d.emptied, {});
    // one a keeper carries away counts as gone
    const off = small(LIVES.concat([['l4', 'Lion', '5']]));
    off.animals.get('l4').moving = true;
    const e = createSettings(data(), 't1');
    e.ranFrom('Lion', off, '5', '1', new Set(['l2']));
    assert.deepEqual(at(e, 'Lion', small([LIVES[0]])), ['1', '5']);
    // the last one of pen 5 goes to pen 1, and a crab that only passes through the trade centre leaves nothing
    s.ranFrom('Lion', model, '5', '1', new Set(['l2']));
    s.ranFrom('Crab', model, 'trade', '2', new Set(['c4']));
    const after = small(LIVES.map(x => (x[0] === 'l2' ? ['l2', 'Lion', '1'] : x)));
    assert.deepEqual([at(s, 'Lion', after), at(s, 'Crab', after)], [['1', '5'], ['1', '2']]);
    assert.ok(!JSON.stringify(d.emptied).includes('gl'), 'not told by who lived there');
    // a crab moved in: it is the crabs'
    const taken = small(LIVES.map(x => (x[0] === 'l2' ? ['l2', 'Lion', '1'] : x[0] === 'c4' ? ['c4', 'Crab', '5'] : x)));
    assert.deepEqual(at(s, 'Lion', taken), ['1']);
    // or the player picked it for the crabs
    const given = createSettings(clone(d), 't1');
    given.toggleHabitat('Crab', after, '5');
    assert.deepEqual([at(given, 'Lion', after), at(given, 'Crab', after)], [['1'], ['1', '2', '5']]);
    given.toggleHabitat('Crab', after, '5');
    assert.deepEqual(at(given, 'Lion', after), ['1'], 'nor once that is taken back');
    // picked for the crabs while a lion still lived there, then a run moved it out: unticked for the crabs, it is the lions'
    const shared = createSettings(data(), 't1');
    shared.toggleHabitat('Crab', model, '5');
    shared.ranFrom('Lion', model, '5', '1', new Set(['l2']));
    assert.deepEqual(at(shared, 'Lion', after), ['1']);
    shared.toggleHabitat('Crab', after, '5');
    assert.deepEqual([at(shared, 'Lion', after), at(shared, 'Crab', after)], [['1', '5'], ['1', '2']]);
    // each new herd: somebody lives there, and from then on it isn't the one the run emptied
    const seen = list => { const x = createSettings(clone(d), 't1'); const was = [x.filled(after), x.filled(small(list)), x.filled(small(list))]; return [was, at(x, 'Lion', after)]; };
    assert.deepEqual(seen(LIVES.map(x => (x[0] === 'c4' ? ['c4', 'Crab', '5'] : x[0] === 'l2' ? ['l2', 'Lion', '1'] : x))), [[false, true, false], ['1']], 'a crab came and went');
    assert.deepEqual(seen(LIVES), [[false, true, false], ['1']], 'the player put a lion back and took it away');
    // but not the last one itself, while the herd still shows it there
    const slow = createSettings(clone(d), 't1');
    assert.equal(slow.filled(model, new Set(['l2'])), false);
    const carried = small();
    carried.animals.get('l2').moving = true;
    assert.deepEqual([slow.filled(carried), at(slow, 'Lion', after)], [false, ['1', '5']]);
    // the next load: other entity ids
    const later = small();
    const id = h => `9${h}`;
    const next = { animals: new Map(Array.from(after.animals, ([k, a]) => [k, Object.assign({}, a, { hab: a.hab && id(a.hab) })])), habitats: new Map(Array.from(later.habitats.values(), h => [id(h.id), Object.assign({}, h, { id: id(h.id) })])),
        snapshot: { habs: later.snapshot.habs.map(h => Object.assign({}, h, { id: id(h.id) })) } };
    const t = createSettings(clone(d), 't2');
    t.rekey(next);
    assert.deepEqual(at(t, 'Lion', next), ['91', '95']);
    // a run sends one back there: no longer empty, so once the player empties it, it isn't the lions'
    t.ranFrom('Lion', next, 'trade', '95', new Set(['l3']));
    assert.deepEqual(at(t, 'Lion', next), ['91']);
    // the same when the player put one there: seen at the next load
    const u = createSettings(clone(d), 't3');
    u.rekey(model);
    assert.deepEqual([at(u, 'Lion', model), at(u, 'Lion', after)], [['1', '5'], ['1']]);
    // a tick of the player's ends it
    s.toggleHabitat('Lion', after, '5');
    assert.deepEqual([at(s, 'Lion', after), Object.keys(d.emptied)], [['1'], []]);
});

test('a picked and an emptied habitat are still known once the player renames them, also after a restart', () => {
    const d = data(), s = createSettings(d, 't1');
    const named = (names, ids = h => h) => { const m = small(LIVES.map(([id, sp, hab, ok]) => [id, sp, hab && ids(hab), ok]));
        m.habitats = new Map(Array.from(m.habitats.values(), h => [ids(h.id), Object.assign({}, h, { id: ids(h.id), name: names[h.id] || h.name })]));
        // the game's own numbers are others after each start
        m.snapshot.habs = m.snapshot.habs.map(h => ({ id: ids(h.id), name: names[h.id] || h.name, hid: ids('7') }));
        return m; };
    const model = named({});
    s.rekey(model);
    assert.equal(s.renamed(model), false, 'nothing kept');
    s.toggleHabitat('Lion', model, '3');
    s.ranFrom('Crab', model, '4', 'trade');
    assert.equal(s.renamed(model), false);
    // a restart, then a new name for each, and two that change theirs about
    const again = h => `8${h}`, names = { 3: 'Lion Den', 4: 'Tide Pool', 1: 'Pen 5', 5: 'Pen 1' };
    const t = createSettings(clone(d), 't2');
    t.rekey(named({}, again));
    assert.deepEqual([at(t, 'Lion', named(names, again)), at(t, 'Crab', named(names, again))], [['81', '83', '85'], ['81', '82', '84']], 'known by its id before the name is kept');
    const kept = data();
    const u = createSettings(kept, 't3');
    Object.assign(kept, clone(d));
    const v = createSettings(kept, 't3');
    v.rekey(named({}, again));
    assert.deepEqual([v.renamed(named(names, again)), v.renamed(named(names, again))], [true, false], 'saved once');
    const third = h => `6${h}`;
    const w = createSettings(clone(kept), 't4');
    w.rekey(named(names, third));
    assert.deepEqual([at(w, 'Lion', named(names, third)), at(w, 'Crab', named(names, third))], [['61', '63', '65'], ['61', '62', '64']]);
});

test('a habitat picked for another species too turns nobody out who lives there', async () => {
    const alone = setup(1), picked = setup(1);
    // zebras live in habitat 1 only, wolves in all three
    const at = (s, sp) => s.settings.placesOf(sp, s.herd.model());
    assert.deepEqual([at(alone, 'Zebra').ids, at(alone, 'Wolf').ids.sort()], [['1'], ['1', '2', '3']]);
    for (const h of ['2', '3']) picked.settings.toggleHabitat('Zebra', picked.herd.model(), h);
    assert.ok(at(picked, 'Zebra').picked);
    const [a, b] = [await alone.planner.plan('Wolf', 'manual'), await picked.planner.plan('Wolf', 'manual')];
    assert.ok(a.todo.length > 2);
    assert.deepEqual(b.todo, a.todo);
});

test('a run cut off by a quit: the habitat its last animal had left stays its species\'', () => {
    const run = { species: 'Lion', at: 852, moves: [{ name: 'L2', guid: 'gl2', from: 'Pen 5', to: 'Pen 1', state: 'planned' }, { name: 'L3', guid: 'gl3', from: 'Trade centre', to: 'Pen 2', state: 'planned' }] };
    const left = [];
    settleRuns([run], small(LIVES.map(x => (x[0] === 'l2' ? ['l2', 'Lion', '1'] : x[0] === 'l3' ? ['l3', 'Lion', '2'] : x))), [], null, (...a) => left.push(a));
    assert.deepEqual([run.moves.map(m => m.state), left], [['moved', 'moved'], [['Lion', '5']]]);
});

test('a plan keeps to the species\' own habitats, or to the picked ones; a species that lives nowhere has no plan', async () => {
    const ok = { ok: true };
    const dest = { habitats: [], bySpecies: { Lion: { 1: ok, 2: ok, 3: ok, 5: { ok: false, reason: 'the water is saltwater' } }, Crab: { 1: ok } } };
    const before = JSON.stringify(dest);
    const to = places => Object.entries(placesFor(dest, 'Lion', places).bySpecies.Lion).filter(([, x]) => x.ok).map(([h]) => h);
    assert.deepEqual(to({ ids: ['1', '5'], picked: false }), ['1']);
    assert.deepEqual(to({ ids: ['2'], picked: true }), ['2']);
    assert.equal(placesFor(dest, 'Lion', { ids: ['1'], picked: false }).bySpecies.Lion[2].reason, 'Not one of its habitats');
    assert.equal(placesFor(dest, 'Lion', { ids: ['1'], picked: false }).bySpecies.Crab, dest.bySpecies.Crab);
    assert.equal(JSON.stringify(dest), before);
    // at the trade centre only
    const lone = setup(1), sp = lone.z.species[0];
    const snap = clone(lone.z.snap);
    for (const a of snap.animals) if (a.species === sp) Object.assign(a, { hab: '', lt: 'trade' });
    lone.herd.take(snap);
    assert.deepEqual(await lone.planner.plan(sp, 'auto'), { why: 'no habitat' });
    lone.settings.toggleHabitat(sp, lone.herd.model(), lone.z.snap.habitats[0].id);
    assert.ok((await lone.planner.plan(sp, 'auto')).run);
    // whole plans on seeded zoos, where every habitat suits every species and one stands empty; then with that one picked
    let into = 0, empty = 0, moves = 0, unticked = 0;
    for (let i = 1; i <= 14; i++) {
        const { z, planner, settings, herd } = setup(i, { open: true });
        const names = new Map(z.snap.habitats.map(h => [h.name, h.id]));
        const live = (hab, sp) => z.snap.animals.filter(a => a.hab === hab && (!sp || a.species === sp)).length;
        for (const sp of z.species) {
            const { run } = await planner.plan(sp, 'manual');
            for (const m of run.moves) {
                if (!names.has(m.to)) continue;
                moves += 1;
                assert.ok(live(names.get(m.to), sp), `zoo ${i}: ${sp} to ${m.to}, where none of it lives`);
            }
            // one of its own unticked: nobody goes there
            const own = settings.placesOf(sp, herd.model()).ids;
            for (const h of own.length > 1 && i < 8 ? own : []) {
                settings.toggleHabitat(sp, herd.model(), h);
                unticked += 1;
                assert.ok((await planner.plan(sp, unticked % 2 ? 'auto' : 'manual')).todo.every(t => t.to !== h), `zoo ${i}: ${sp} into ${h}, which is unticked`);
                settings.toggleHabitat(sp, herd.model(), h);
            }
            for (const h of settings.placesOf(sp, herd.model()).picked ? own : []) settings.toggleHabitat(sp, herd.model(), h);
            assert.equal(settings.placesOf(sp, herd.model()).picked, false);
            settings.toggleHabitat(sp, herd.model(), 'free');
            const picked = (await planner.plan(sp, 'manual')).run.moves.filter(m => names.has(m.to));
            for (const m of picked) assert.ok(live(names.get(m.to), sp) || m.to === 'Free', `zoo ${i}: ${sp} to ${m.to}`);
            empty += picked.filter(m => m.to === 'Free').length;
            const raw = planAutoRun({ model: buildKinModel(clone(z.snap)), species: sp, info: z.info[sp], destinations: z.dest, settings: { on: true }, view: {}, tradeFree: 140, tune: Object.assign({}, START_TUNING), months: 853.5 });
            into += raw.moves.filter(m => m.to !== 'trade' && live(String(m.to)) && !live(String(m.to), sp)).length;
        }
    }
    assert.ok(moves > 50 && empty > 10 && into > 10 && unticked > 15, `${unticked} unticked; ${moves} moves, ${empty} to the empty habitat once picked; the carried planner alone sends ${into} in with others`);
});

test('an empty habitat one of its own is on its way to is the species\': the plan knows who is expected there', async () => {
    let own = 0;
    for (let i = 1; i <= 14; i++) {
        const z = makeZoo(i);
        for (const sp of z.species) {
            const mine = z.snap.animals.find(a => a.species === sp && a.hab && !a.juv);
            const its = setup(i, { open: true, sent: () => [{ id: String(mine.id), to: 'free' }] });
            const plan = await its.planner.plan(sp, 'auto');
            if (!plan.todo.some(t => t.to === 'free')) continue;
            assert.equal(plan.uses.habitats.get('free').adults.has(String(mine.id)), true, `zoo ${i} ${sp}`);
            own += 1;
        }
    }
    assert.ok(own > 2, `${own} plans`);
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

test('a habitat picked for a species is asked about, though none of it lives there', async () => {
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

test('a plan\'s estimates name the habitats the species lives in or goes to, not every picked one the game hasn\'t measured', async () => {
    readSettings(handle({}));
    let used = 0;
    for (const seed of [1, 2]) {
        const { z, planner, settings, herd } = setup(seed, { open: true });
        for (const sp of z.species) {
            settings.toggleHabitat(sp, herd.model(), 'free');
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
