// Plan with stored animals (spec 8.4; release 1 plan Z9): a stored breeder in the planner's herd (stored.js, herd.js,
// planner.js) and a run that fetches the ones its plan picked before its moves (runner.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./gameface-loader.mjs', import.meta.url);
const load = name => import(new URL(`../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/${name}`, import.meta.url));
const { isStored, withStock } = await load('stored.js');
const { createHerd } = await load('herd.js');
const { createPlanner } = await load('planner.js');
const { createSettings } = await load('settings.js');
const { STORED_PREF, setPref, readSettings } = await load('globals.js');
const { normalizeSnapshot } = await load('kincore.js');
const { AGAIN_MS, LAND_LOOKS, LOOK_MS, TRIES, createRunner, settleRuns } = await load('runner.js');
const { emptyLedger } = await load('kinautoledger.js');
const { staleWhy } = await load('plancheck.js');
const { visitOf } = await load('fetch.js');
const { founderGenes, makeZoo, rng } = await import('./helpers/zoogen.mjs');
const clone = v => JSON.parse(JSON.stringify(v));
const settle = () => new Promise(r => setTimeout(r, 0));

// breeders in storage, as zbm.facts.lua tells them: some with the best letters
function stockOf(species, n, seed, best = 2) {
    const r = rng(seed);
    const animals = Array.from({ length: n }, (_, i) => ({ guid: `u${seed}-${i}`, name: i ? `S${i}` : '[STRING_LITERAL:Value=|Zeinab|]', sex: i % 2, maturity: 1 + (i % 3),
        genes: i < best * 2 ? { F: 'ABCDEFGHIJAB', I: 'CDEFGHIJABCD', S: 'A'.repeat(12), L: 'A'.repeat(12) } : founderGenes(r, 8), par: [`p${i}`, `q${i}`] }));
    return { animals, anc: { p0: ['r1', 'r2'] } };
}

test('a stored animal in the herd: waiting at the trade centre, its age taken from its stage of life, one that is here already left out', () => {
    const snap = normalizeSnapshot(makeZoo(1).snap), here = snap.animals[0];
    const stock = stockOf('Lion', 4, 5);
    stock.animals[3].guid = here.guid;
    const s = withStock(snap, 'Lion', stock);
    const added = s.animals.slice(snap.animals.length);
    assert.deepEqual(added.map(a => [a.name, a.species, a.hab, a.lt, a.stored, isStored(a.id), a.fert.state]), [['Zeinab', 'Lion', '', 'trade', true, true, 'fertile'], ['S1', 'Lion', '', 'trade', true, true, 'fertile'], ['S2', 'Lion', '', 'trade', true, true, 'ending']]);
    const { maturity, infertility } = snap.speciesFacts.Lion;
    assert.deepEqual(added.map(a => a.age), [0.25, 0.5, 0.85].map(x => maturity + (infertility - maturity) * x));
    assert.deepEqual([s.anc.p0, snap.animals.some(a => a.stored), isStored('17')], [['r1', 'r2'], false, false]);
    for (const none of [null, {}, { animals: [] }]) assert.equal(withStock(snap, 'Lion', none), snap);
    // a species that breeds all its life: no age
    const ever = Object.assign({}, snap, { speciesFacts: { Lion: { maturity: 3, infertility: 999, life: 1000 } } });
    assert.equal(withStock(ever, 'Lion', stock).animals.slice(-1)[0].age, undefined);
});

function setup(seed, stock, over = {}) {
    const z = makeZoo(seed);
    const herd = createHerd();
    const snap = clone(z.snap);
    if (over.add) over.add(snap);
    herd.take(snap);
    const settings = createSettings({}, 't');
    const asked = [];
    let now = 1000;
    const asks = { ask: (kind, sp) => {
        asked.push(kind);
        return Promise.resolve(kind === 'zoo' ? { mode: 'franchise', year: 71, month: 2, monthProp: 0.5, tcMax: 250, tcCount: 10 } : kind === 'stock' ? clone((stock || {})[sp] === null ? null : (stock || {})[sp] || { animals: [], anc: {} }) : clone({ destinations: z.dest, info: z.info[sp] }));
    } };
    return { z, herd, settings, asked, planner: createPlanner({ asks, herd, settings: () => settings, now: () => (now += 10) }) };
}

test('the setting is off by default: storage isn\'t read. On, only for a whole run that may use breeders from the trade centre', async () => {
    readSettings(() => undefined);
    const p = setup(1, { Wolf: stockOf('Wolf', 12, 3) });
    for (const kind of ['auto', 'manual']) assert.ok((await p.planner.plan('Wolf', kind)).todo.every(t => !isStored(t.id)), kind);
    assert.equal(p.asked.includes('stock'), false);
    readSettings(k => (k === 'stored' ? true : undefined));
    await p.planner.plan('Wolf', 'thin');
    p.settings.set('Wolf', 'trade', false);
    await p.planner.plan('Wolf', 'auto');
    assert.equal(p.asked.includes('stock'), false, 'not for Thin out, nor with Use breeders from the trade centre off');
    p.settings.set('Wolf', 'trade', true);
    const r = await p.planner.plan('Wolf', 'auto');
    assert.equal(p.asked.includes('stock'), true);
    const picked = r.todo.filter(t => isStored(t.id));
    assert.ok(picked.length > 0, 'it picks from storage');
    for (const t of picked) {
        const m = r.run.moves.find(x => x.id === t.id);
        assert.deepEqual([m.from, m.guid, t.guid, t.to === 'trade'], ['Storage', t.guid, t.id.slice('stored:'.length), false]);
    }
    assert.match(r.estimates[0], /ages for stored animals/);
    assert.ok(!p.herd.model().animals.has(picked[0].id), 'the herd itself has none of them');
    // another animal of the plan has moved: out of date; one in storage is nobody's to see
    assert.equal(staleWhy(r.uses, p.herd.model(), p.settings.planPrint('Wolf', p.herd.model()), { species: s => s, place: r.place }), null);
    // another hands off, in storage too: the settings are the same when it is looked at again
    p.settings.ledger.pins[stockOf('Wolf', 12, 3).animals.find(a => !r.todo.some(t => t.guid === a.guid)).guid] = 1;
    const held = await p.planner.plan('Wolf', 'auto');
    assert.equal(staleWhy(held.uses, p.herd.model(), p.settings.planPrint('Wolf', p.herd.model()), { species: s => s, place: held.place }), null);
    readSettings(() => undefined);
});

test('no answer about storage: a plan without it, which says so', async () => {
    setPref(STORED_PREF, true);
    const line = /^Made without stored animals/;
    const r = await setup(1, { Wolf: null }).planner.plan('Wolf', 'manual');
    assert.ok(r.run && r.estimates.some(t => line.test(t)));
    assert.ok(!(await setup(1, {}).planner.plan('Wolf', 'manual')).estimates.some(t => line.test(t)), 'none there is an answer');
    setPref(STORED_PREF, false);
    assert.ok(!(await setup(1, { Wolf: null }).planner.plan('Wolf', 'manual')).estimates.some(t => line.test(t)), 'nor is it asked for with the setting off');
});

test('no visit can be made: Auto plans without storage until one is, the player\'s plans still pick from it', async () => {
    setPref(STORED_PREF, true);
    const p = setup(1, { Wolf: stockOf('Wolf', 12, 3) });
    const picks = async kind => (await p.planner.plan('Wolf', kind)).todo.some(t => isStored(t.id));
    assert.equal(p.planner.shut(), null);
    p.planner.noVisit('This zoo has no trade centre');
    assert.deepEqual([await picks('auto'), await picks('now'), await picks('manual'), p.planner.shut()], [false, false, true, 'This zoo has no trade centre']);
    p.planner.noVisit(null);
    assert.equal(await picks('auto'), true);
    p.planner.noVisit('This zoo has no trade centre');
    setPref(STORED_PREF, false);
    assert.equal(p.planner.shut(), null, 'nothing to say with the setting off');
});

test('how a visit went, by its answer', () => {
    const here = new Map([['a', '7']]), none = new Map();
    assert.deepEqual([{ here, why: '' }, { here: none, why: 'No longer in storage' }, { here: none, why: 'Nothing was sent' }].map(visitOf), ['made', 'made', 'left']);
    for (const r of [{ here: none, why: '' }, { here: none, why: 'This zoo has no trade centre' }, { here, why: 'Animal Storage didn\'t open' }]) assert.equal(visitOf(r), 'none');
    // the words are the Lua's
    const lua = readFileSync(new URL('../pack/ZooBreedingMaster/Main/zbm.fetch.lua', import.meta.url), 'utf8');
    for (const why of ['Nothing was sent', 'No longer in storage']) assert.ok(lua.includes(`"${why}"`), why);
});

test('one that didn\'t come is left out of Auto\'s plans, not of the player\'s', async () => {
    setPref(STORED_PREF, true);
    const p = setup(1, { Wolf: stockOf('Wolf', 12, 3) });
    const first = (await p.planner.plan('Wolf', 'auto')).todo.find(t => isStored(t.id));
    p.planner.missed(first.guid);
    const has = async kind => (await p.planner.plan('Wolf', kind)).todo.some(t => t.guid === first.guid);
    assert.deepEqual([await has('auto'), await has('now'), await has('manual')], [false, false, true]);
    setPref(STORED_PREF, false);
});

test('a stored breeder is planned with as the same animal at the trade centre is', async () => {
    setPref(STORED_PREF, true);
    let picked = 0, plans = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
        const names = makeZoo(seed).species;
        const stock = Object.fromEntries(names.map((sp, i) => [sp, stockOf(sp, 8, 100 * seed + i)]));
        const a = setup(seed, stock);
        // the same animals with a body in the zoo, waiting at its trade centre
        const b = setup(seed, null, { add: snap => {
            const n = normalizeSnapshot(snap);
            for (const sp of names) for (const x of withStock(n, sp, stock[sp]).animals.slice(n.animals.length)) snap.animals.push(Object.assign({}, x, { stored: undefined, fert: undefined, loc: 'Trade Centre' }));
            Object.assign(snap.anc, { p0: ['r1', 'r2'] });
        } });
        for (const sp of names) for (const kind of ['auto', 'manual']) {
            const [x, y] = [await a.planner.plan(sp, kind), await b.planner.plan(sp, kind)];
            assert.deepEqual(x.todo, y.todo, `zoo ${seed} ${sp} ${kind}`);
            assert.deepEqual(x.run.moves.map(m => [m.name, m.to, m.why]), y.run.moves.map(m => [m.name, m.to, m.why]));
            assert.deepEqual([x.run.before, x.run.after], [y.run.before, y.run.after]);
            picked += x.todo.filter(t => isStored(t.id)).length;
            plans += 1;
        }
    }
    setPref(STORED_PREF, false);
    assert.ok(picked > 10 && plans > 20, `${picked} picked in ${plans} plans`);
});

test('one a run moved within the year isn\'t fetched by Auto, nor one hands off by anyone', async () => {
    setPref(STORED_PREF, true);
    const p = setup(1, { Wolf: stockOf('Wolf', 12, 3) });
    const first = (await p.planner.plan('Wolf', 'auto')).todo.find(t => isStored(t.id));
    p.settings.ledger.hist[first.guid] = [['Habitat 1', '', (71 * 12 + 1.5) / 12 - 0.5]];
    const has = async kind => (await p.planner.plan('Wolf', kind)).todo.some(t => t.guid === first.guid);
    assert.deepEqual([await has('auto'), await has('manual')], [false, true]);
    p.settings.ledger.hist = {};
    p.settings.ledger.leave[first.guid] = 1;
    assert.deepEqual([await has('auto'), await has('manual')], [false, true], 'nor one Auto sent away');
    p.settings.ledger.pins[first.guid] = 1;
    assert.equal(await has('manual'), false);
    setPref(STORED_PREF, false);
});

// ----- the run
const animal = (id, hab, over = {}) => Object.assign({ id, guid: `g${id}`, name: `N${id}`, species: 'Lion', hab: hab === 'trade' ? '' : hab, lt: hab === 'trade' ? 'trade' : 'habitat', sex: 0, alive: true }, over);
const S = g => `stored:${g}`;
function zoo(list) {
    let seq = 1, now = 1000, id = 0, watcher = null, give = null, land = null;
    const timers = new Map(), log = [], moved = [], runs = [], missed = [], shut = [];
    const modelOf = () => ({ animals: new Map(list.map(a => [a.id, a])), habitats: new Map() });
    let model = modelOf();
    const runner = createRunner({
        move: t => { log.push(`${t.id}>${t.to}`); return new Promise(r => { give = r; }); },
        bring: animals => { log.push(`fetch ${animals.map(a => `${a.species}:${a.guid}`).join(',')}`); return new Promise(r => { land = r; }); },
        herd: { model: () => model, seq: () => seq }, watch: fn => { watcher = fn; return () => { watcher = null; }; }, refresh() { z.refreshed += 1; },
        missed: g => missed.push(g), noVisit: why => shut.push(why), months: () => 852.5, runs: () => runs, save() {}, pinned: () => false, unticked: () => false, moved: (...a) => moved.push(a.join(' ')), pauseMs: () => 1500, changed() {},
        now: () => (now += 100), setTimeout: (fn, ms) => { id += 1; timers.set(id, [fn, ms]); return id; }, clearTimeout: i => timers.delete(i), report() {},
    });
    const z = { runner, log, moved, runs, missed, shut, list, refreshed: 0,
        async landed(here, why = '', over = {}) { const g = land; land = null; g(Object.assign({ here: new Map(Object.entries(here)), why, again: false, paused: false }, over)); await settle(); },
        async made() { const g = give; give = null; g({ moved: true, why: '', again: false }); await settle(); },
        async tick(ms = 1500) { const due = [...timers].filter(([, t]) => t[1] === ms); for (const [i, [fn]] of due) { timers.delete(i); fn(); } await settle(); return due.length; },
        async herd() { seq += 1; model = modelOf(); if (watcher) watcher(); await settle(); } };
    return z;
}
const planOf = moves => ({ check: () => null,
    run: { species: 'Lion', kind: 'auto', at: 850, start: 1, end: null, ended: null, held: [], notes: [], moves: moves.map(([id, to]) => ({ id, guid: id.replace('stored:', ''), name: id, from: 'Storage', to, why: '', state: 'planned' })) },
    todo: moves.map(([id, to, wait]) => Object.assign({ id, guid: id.replace('stored:', ''), to }, wait ? { wait: Object.assign({ id, to, hab: to, names: ['x'] }, wait) } : {})) });
const states = run => run.moves.map(m => `${m.id} ${m.state}${m.note ? `: ${m.note}` : ''}`);

test('a run with stored animals: one visit for all of them, then its moves with their entity ids, once the herd has them', async () => {
    const z = zoo([animal('1', '1'), animal('2', '2')]);
    // the leader of habitat 1 leaves once the newcomer from storage is there
    const plan = planOf([[S('a'), '1'], [S('b'), '2'], ['2', '3'], ['1', 'trade', { from: '1', at: '1', kind: 'leader', arrive: [S('a')], after: [], arriveNames: ['a'], afterNames: [] }]]);
    z.runner.start(plan);
    assert.deepEqual([z.log, z.runner.busy()], [['fetch Lion:a,Lion:b'], true]);
    assert.deepEqual(z.runner.sent(), [{ id: '1', to: 'trade' }]);
    await z.landed({ a: '70', b: '71' });
    assert.deepEqual(plan.run.moves.map(m => m.id), ['70', '71', '2', '1']);
    await z.tick();
    assert.equal(z.log.length, 1, 'not before the herd shows them');
    assert.ok(z.refreshed >= 2 && z.runner.busy());
    z.list.push(animal('70', 'trade', { guid: 'a' }), animal('71', 'trade', { guid: 'b' }));
    await z.herd();
    assert.equal(z.log[1], '70>1');
    await z.made();
    assert.deepEqual(z.moved, ['70 trade 1'], 'from the trade centre, so its hold is noted');
    for (let i = 0; i < 2; i++) { await z.tick(); await z.made(); }
    assert.deepEqual(z.log.slice(2), ['71>2', '2>3']);
    Object.assign(z.list.find(a => a.id === '70'), { hab: '1', lt: 'habitat' });
    await z.tick();
    await z.herd();
    await z.herd();
    await z.tick(LOOK_MS);
    assert.equal(z.log[4], '1>trade', 'the one that waited for the newcomer');
    await z.made();
    assert.deepEqual([plan.run.ended, states(plan.run)], ['done', ['70 moved', '71 moved', '2 moved', '1 moved']]);
});

test('one doesn\'t come: told on its row, and the run ends with nothing moved; the others wait at the trade centre', async () => {
    const z = zoo([animal('1', '1'), animal('2', '2')]);
    // the old male of habitat 1 leaves, as a better one comes from storage
    const plan = planOf([[S('a'), '1'], [S('b'), '2'], ['1', 'trade'], ['2', '3', { from: '2', at: '2', kind: 'leader', arrive: [S('b')], after: [], arriveNames: ['b'], afterNames: [] }]]);
    let ended = 0;
    z.runner.start(Object.assign(plan, { ended: () => { ended += 1; } }));
    const before = z.refreshed;
    await z.landed({ b: '71' });
    await z.tick();
    assert.deepEqual([z.log.length, z.moved, z.missed, z.shut, ended, z.runner.going()], [1, [], ['a'], [], 1, []]);
    assert.deepEqual([plan.run.ended, states(plan.run)], ['refused', [`${S('a')} failed: It didn't come from storage`, '71 stopped', '1 stopped', '2 stopped']]);
    assert.ok(z.refreshed > before, 'the herd is read again, for the one that came');
    // the next run goes ahead
    z.runner.start(planOf([['2', '3']]));
    assert.equal(z.log[1], '2>3');
    const y = zoo([]);
    const only = planOf([[S('a'), '1']]);
    y.runner.start(only);
    await y.landed({}, 'This zoo has no trade centre.');
    assert.deepEqual([only.run.ended, states(only.run)], ['refused', [`${S('a')} failed: This zoo has no trade centre`]]);
    assert.deepEqual([y.missed, y.shut], [[], ['This zoo has no trade centre']], 'the visit\'s fault, not the animal\'s');
    const x = zoo([]);
    x.runner.start(planOf([[S('a'), '1']]));
    await x.landed({}, 'Nothing was sent');
    assert.deepEqual([x.missed, x.shut, x.runner.going()], [[], [], []], 'the player went back: that costs this run only');
});

test('no answer about the visit: asked again for ten minutes, then the run is cut off', async () => {
    const z = zoo([]);
    const plan = planOf([[S('a'), '1']]);
    let ended = 0;
    z.runner.start(Object.assign(plan, { ended: () => { ended += 1; } }));
    for (let i = 0; i < TRIES; i++) {
        assert.equal(plan.run.ended, null);
        await z.landed({}, 'busy', { again: true });
        await z.tick(AGAIN_MS);
    }
    assert.deepEqual([plan.run.ended, z.log.length, ended, z.missed], ['stopped', TRIES, 0, []], 'due again: its next date isn\'t set');
});

test('the zoo paused: asked again without end; Stop during the visit; a herd that never shows them', async () => {
    const z = zoo([]);
    const plan = planOf([[S('a'), '1']]);
    z.runner.start(plan);
    for (let i = 0; i < 130; i++) {
        await z.landed({}, 'paused', { again: true, paused: true });
        assert.equal(z.runner.paused(plan.run), true);
        await z.tick(AGAIN_MS);
    }
    assert.equal(z.log.length, 131);
    z.runner.stop(plan.run);
    await z.landed({ a: '70' });
    assert.deepEqual([plan.run.ended, states(plan.run)], ['stopped', ['70 stopped']]);
    const y = zoo([]);
    const p = planOf([[S('a'), '1']]);
    y.runner.start(p);
    await y.landed({ a: '70' });
    await y.tick();
    for (let i = 0; i < LAND_LOOKS + 1; i++) await y.tick(LOOK_MS);
    assert.deepEqual(y.log, ['fetch Lion:a', '70>1'], 'the game is asked all the same, and answers for it');
});

test('a quit after a fetched animal\'s move: the run is ended with it made, and its hold is noted as from the trade centre', () => {
    const { run } = planOf([[S('a'), 'Habitat 1'], [S('b'), 'Habitat 1']]);
    for (const m of run.moves) delete m.id;         // as it is kept: no ids
    const model = { animals: new Map([['7', animal('7', '1', { guid: 'a' })], ['8', animal('8', 'trade', { guid: 'b' })]]), habitats: new Map([['1', { id: '1', name: 'Habitat 1' }]]) };
    const ledger = emptyLedger();
    assert.equal(settleRuns([run], model, [], ledger), 1);
    assert.deepEqual([run.ended, run.moves.map(m => m.state)], ['stopped', ['moved', 'stopped']], 'the other one came, but wasn\'t moved');
    assert.deepEqual([Object.keys(ledger.hist), ledger.hist.a[0][1]], [['a'], 'trade']);
});
