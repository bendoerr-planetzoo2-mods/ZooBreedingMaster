// The runs that move animals (release 1 plan Z5; spec 4.3 to 4.11): one move at a time, refusals, the moves that wait, Stop,
// a plan's turn, what is stored, a run a quit left open; whether a plan still fits the zoo; the ask to the game. On a
// stand-in herd and a hand-driven clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./gameface-loader.mjs', import.meta.url);
const load = name => import(new URL(`../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/${name}`, import.meta.url));
const { AGAIN_MS, LOOK_MS, TRIES, createRunner, settleRuns } = await load('runner.js');
const { SILENT_MS, createMoves } = await load('moves.js');
const { estimatesOf, staleWhy, usesOf } = await load('plancheck.js');
const { placesFor } = await load('planner.js');
const { createSettings } = await load('settings.js');
const { explainMoves, tooYoungUntil } = await load('explain.js');
const { emptyLedger, noteModMove } = await load('kinautoledger.js');
const { packRun, unpackRun } = await load('run.js');
const { stateOf } = await load('words.js');

const settle = () => new Promise(r => setTimeout(r, 0));
const PAUSE = 1500;
const animal = (id, hab, over = {}) => Object.assign({ id, guid: `g${id}`, name: id.toUpperCase(), species: 'Lion', hab: hab === 'trade' ? '' : hab, lt: hab === 'trade' ? 'trade' : 'habitat', sex: 0, alive: true }, over);
const modelOf = list => ({ animals: new Map(list.map(a => [a.id, a])), habitats: new Map(['1', '2', '3', '4'].map(h => [h, { id: h, name: `Habitat ${h}` }])) });
const planOf = (moves, over = {}) => Object.assign({
    run: { species: 'Lion', kind: 'manual', at: 850, start: 1, end: null, ended: null, held: [], notes: [], before: null, after: null,
        moves: moves.map(([id, to]) => ({ id, guid: `g${id}`, name: id.toUpperCase(), from: 'Habitat 1', to: to === 'trade' ? 'Trade centre' : `Habitat ${to}`, why: 'breeding programme', state: 'planned' })) },
    todo: moves.map(([id, to, wait]) => Object.assign({ id, guid: `g${id}`, to }, wait ? { wait: Object.assign({ id, to, from: '1', hab: to }, wait) } : {})),
    check: () => null,
}, over);

// a zoo: its herd as `list`, read again by herd(); the game's answers given by hand (answer) or at once (auto)
function zoo(list, over = {}) {
    let seq = 1, now = 1000, id = 0, auto = null, watcher = null;
    let model = modelOf(list);
    const timers = new Map(), asked = [], runs = [], saves = [], reports = [], moved = [];
    let give = null;
    const shut = new Set();
    const runner = createRunner(Object.assign({
        move: todo => { asked.push(`${todo.id}>${todo.to}`); return auto ? Promise.resolve(auto(todo)) : new Promise(r => { give = r; }); },
        herd: { model: () => model, seq: () => seq }, watch: fn => { watcher = fn; return () => { watcher = null; }; }, refresh() { zooOf.refreshed += 1; },
        months: () => 852.5, runs: () => runs, save: () => saves.push(JSON.stringify(runs.map(packRun))), pinned: x => x === 'p', unticked: (sp, to) => sp === 'Lion' && shut.has(to), moved: (...a) => moved.push(a.join(' ')), pauseMs: () => PAUSE, changed() { zooOf.changes += 1; },
        now: () => (now += 100), setTimeout: (fn, ms) => { id += 1; timers.set(id, [fn, ms]); return id; }, clearTimeout: i => timers.delete(i), report: (...a) => reports.push(a.join(' ')),
    }, over));
    const zooOf = { runner, shut, asked, runs, saves, reports, moved, refreshed: 0, changes: 0, list,
        auto(fn) { auto = fn; },
        async answer(moved = true, why = '', again = false) { const g = give; give = null; g({ moved, why, again }); await settle(); },
        async tick(ms = PAUSE) { const due = [...timers].filter(([, t]) => t[1] === ms); for (const [i, [fn]] of due) { timers.delete(i); fn(); } await settle(); return due.length; },
        async herd(change) { if (change) change(Object.fromEntries(list.map(a => [a.id, a]))); seq += 1; model = modelOf(list); if (watcher) watcher(); await settle(); },
        waiting: () => [...timers.values()].map(t => t[1]), watched: () => !!watcher };
    return zooOf;
}
const states = run => run.moves.map(m => m.state + (m.note ? `: ${m.note}` : ''));

test('a run: one move at a time with the pause between, a refusal on its row, saved at its start and its end', async () => {
    const z = zoo([animal('a', '1'), animal('b', '1'), animal('c', '1')]);
    const plan = planOf([['a', '2'], ['b', 'trade'], ['c', '3']]);
    let started = 0;
    plan.started = () => { started += 1; };
    z.runner.start(plan);
    assert.deepEqual([z.asked, z.runs[0] === plan.run, plan.run.going, plan.run.at, started, z.saves.length], [['a>2'], true, 1, 852.5, 1, 1]);
    assert.deepEqual(z.runner.going(), [plan.run]);
    await z.answer();
    await z.herd();
    assert.deepEqual([states(plan.run), z.asked.length], [['moved', 'planned', 'planned'], 1], 'the next one waits for the pause, whatever the herd does');
    await z.tick();
    await z.answer(false, 'The trade centre is full.');
    await z.tick();
    assert.deepEqual(z.asked, ['a>2', 'b>trade', 'c>3']);
    await z.answer();
    assert.deepEqual(z.moved, ['a 1 2', 'c 1 3'], 'each move made, from where to where');
    assert.deepEqual(states(plan.run), ['moved', 'failed: The trade centre is full', 'moved']);
    assert.deepEqual([plan.run.ended, 'going' in plan.run, plan.run.end > plan.run.start, z.saves.length, z.runner.going()], ['done', false, true, 2, []]);
    await z.tick();
    assert.equal(z.watched(), false, 'the herd is no longer asked for');
    assert.ok(z.reports.some(r => /Lion: B to trade: The trade centre is full/.test(r)));
});

test('every move refused: the run ends as refused; hands-off animals stay', async () => {
    const z = zoo([animal('a', '1'), animal('p', '1')]);
    z.auto(() => ({ moved: false, why: 'Listed on the Market' }));
    const plan = planOf([['a', '2'], ['p', '2']]);
    z.runner.start(plan);
    await settle();
    await z.tick();
    assert.deepEqual([plan.run.ended, states(plan.run), z.asked], ['refused', ['failed: Listed on the Market', 'skipped: You marked it "hands off"'], ['a>2']]);
});

test('a habitat unticked while the run goes on: the moves into it not made yet are skipped, the others go on', async () => {
    const z = zoo([animal('a', '1'), animal('b', '1'), animal('c', '1'), animal('d', '2'), animal('w', '1')]);
    const plan = planOf([['a', '2'], ['b', '2'], ['c', '3'], ['d', 'trade'], ['w', '2', { after: [], names: [], at: '1' }]]);
    z.runner.start(plan);
    z.shut.add('2');
    await z.answer();
    for (let i = 0; i < 2; i++) {
        await z.tick();
        if (i) await z.answer();
    }
    await z.tick();
    await z.answer();
    await z.tick();
    await z.herd();
    await z.herd();
    assert.deepEqual(states(plan.run), ['moved', 'skipped: You unticked that habitat', 'moved', 'moved', 'skipped: You unticked that habitat']);
    assert.deepEqual([z.asked, z.moved, plan.run.ended], [['a>2', 'c>3', 'd>trade'], ['a 1 2', 'c 1 3', 'd 2 trade'], 'done'], 'the one with the game already is made');
});

test('Stop: the move in hand is finished, the rest stay as not made', async () => {
    const z = zoo([animal('a', '1'), animal('b', '1')]);
    const plan = planOf([['a', '2'], ['b', '2'], ['a', '3']]);
    z.runner.start(plan);
    z.runner.stop(plan.run);
    assert.deepEqual([plan.run.ended, z.runner.stopping(plan.run)], [null, true]);
    await z.answer();
    assert.deepEqual([plan.run.ended, states(plan.run).slice(0, 2), z.saves.length], ['stopped', ['moved', 'stopped'], 2]);
    await z.tick();
    assert.equal(z.asked.length, 1);
    // between two moves it ends at once
    const b = zoo([animal('a', '1'), animal('b', '1')]);
    const two = planOf([['a', '2'], ['b', '2']]);
    b.runner.start(two);
    await b.answer();
    b.runner.stop(two.run);
    assert.equal(two.run.ended, 'stopped');
});

test('a move that waits for another to leave goes once a herd read after it shows it gone', async () => {
    const list = [animal('a', '2'), animal('b', '1'), animal('c', '1')];
    const z = zoo(list);
    const plan = planOf([['a', '3'], ['b', '2', { after: ['a'], names: ['A'] }], ['c', '2', { after: ['b'], names: ['B'], hab: '1' }]]);
    z.runner.start(plan);
    assert.deepEqual(states(plan.run), ['planned', 'planned: waits until A has left', 'planned: waits until B has left']);
    assert.equal(z.runner.waitsFor(plan.run), null, 'it is still moving animals');
    await z.answer();
    await z.tick();
    assert.equal(z.runner.waitsFor(plan.run), 'A +1');
    assert.ok(z.refreshed >= 1);
    // a herd read begun before the move still has A standing there: not "did not leave"
    await z.herd();
    assert.deepEqual([states(plan.run)[1], z.asked.length], ['planned: waits until A has left', 1]);
    await z.herd(h => { h.a.moving = true; });
    assert.equal(z.asked.length, 1, 'on its way');
    const asks = z.refreshed;
    assert.equal(await z.tick(LOOK_MS), 1);
    assert.equal(z.refreshed, asks + 1, 'the herd is asked for again');
    await z.herd(h => { h.a.moving = false; h.a.hab = '3'; });
    assert.deepEqual(z.asked, ['a>3', 'b>2'], 'A has left');
    await z.answer();
    assert.deepEqual(states(plan.run).slice(0, 2), ['moved', 'moved']);
    // B stays after all: the last one is dropped, and the run is done
    await z.tick();
    await z.herd();
    await z.herd();
    assert.deepEqual([states(plan.run)[2], plan.run.ended], ['skipped: B did not leave', 'done']);
});

test('a chain: each goes once the one before it has left; one that stays ends the rest, told on their rows', async () => {
    const chain = () => planOf([['a', '4'], ['b', '1', { after: ['a'], names: ['A'], from: '2' }], ['c', '2', { after: ['b'], names: ['B'], from: '3' }]]);
    const z = zoo([animal('a', '1'), animal('b', '2'), animal('c', '3')]);
    const plan = chain();
    z.runner.start(plan);
    await z.answer();
    await z.tick();
    await z.herd(h => { h.a.hab = '4'; });
    await z.herd();
    assert.deepEqual([z.asked, states(plan.run)[2]], [['a>4', 'b>1'], 'planned: waits until B has left'], 'B has only just been asked: C waits on');
    await z.answer();
    await z.tick();
    await z.herd(h => { h.b.moving = true; });
    await z.herd(h => { h.b.moving = false; h.b.hab = '1'; });
    assert.deepEqual(z.asked, ['a>4', 'b>1', 'c>2']);
    await z.answer();
    assert.deepEqual([plan.run.ended, states(plan.run)], ['done', ['moved', 'moved', 'moved']]);
    // B's move is refused: C can't go either
    const y = zoo([animal('a', '1'), animal('b', '2'), animal('c', '3')]), other = chain();
    y.runner.start(other);
    await y.answer();
    await y.tick();
    await y.herd(h => { h.a.hab = '4'; });
    await y.herd();
    await y.answer(false, 'It has escaped');
    await y.tick();
    await y.herd();
    assert.deepEqual([other.run.ended, states(other.run)], ['done', ['moved', 'failed: It has escaped', 'skipped: B did not leave']]);
    // two that wait for each other, which the planner never makes: the run ends all the same
    const x = zoo([animal('a', '1'), animal('b', '2')]);
    const knot = planOf([['a', '2', { after: ['b'], names: ['B'], from: '1' }], ['b', '1', { after: ['a'], names: ['A'], from: '2' }]]);
    x.runner.start(knot);
    await x.herd();
    assert.deepEqual([knot.run.ended, x.asked], ['done', []]);
});

test('a second run waits its turn and is checked again; a run that only waits lets it start', async () => {
    const z = zoo([animal('a', '1'), animal('b', '2'), animal('z', '3', { species: 'Zebra' }), animal('g', '3', { species: 'Gnu' })]);
    const one = planOf([['a', '2'], ['b', '1', { after: ['a'], names: ['A'], from: '2' }]]);
    let why = null;
    const two = planOf([['z', '4']], { check: () => why }), three = planOf([['g', '4']]);
    two.run.species = 'Zebra';
    three.run.species = 'Gnu';
    z.runner.start(one);
    z.runner.start(two);
    z.runner.start(two);
    z.runner.start(three);
    assert.deepEqual([z.runner.ahead(one.run), z.runner.ahead(two.run), z.runner.ahead(three.run), z.runs.length], [null, 'Lion', 'Zebra', 1]);
    await z.answer();
    why = 'Z has moved';
    await z.tick();
    // Lion waits for A; Zebra's plan no longer fits; Gnu's goes
    assert.deepEqual([z.asked, z.runner.ahead(two.run), two.run.going, z.runs.length], [['a>2', 'g>4'], null, undefined, 2]);
    assert.deepEqual(z.runner.going().map(r => r.species), ['Lion', 'Gnu']);
    await z.answer();
    assert.equal(three.run.ended, 'done');
    // taken back before its turn
    const d = zoo([animal('a', '1'), animal('z', '3')]);
    const first = planOf([['a', '2']]), later = planOf([['z', '4']]);
    d.runner.start(first);
    d.runner.start(later);
    d.runner.drop(later.run);
    await d.answer();
    await d.tick();
    assert.deepEqual([d.asked, later.run.going], [['a>2'], undefined]);
});

test('a habitat stays taken while its animal waits for a keeper, however many herds are read', async () => {
    const names = { species: s => s, place: h => `Habitat ${h}` };
    const list = [animal('a', '1'), ...[1, 2, 3, 4, 5].map(n => animal(`l${n}`, '1')), animal('z', '3', { species: 'Zebra' })];
    const z = zoo(list);
    const uses = usesOf(modelOf(list), 'Zebra', [{ id: 'z', to: '4' }]);
    const lion = planOf([['a', '4'], ...[1, 2, 3, 4, 5].map(n => [`l${n}`, '2'])]);
    const zebra = planOf([['z', '4']], { check: () => staleWhy(uses, modelOf(list), '', names, z.runner.sent()) });
    zebra.run.species = 'Zebra';
    z.runner.start(lion);
    z.runner.start(zebra);
    // the game took the move: a transport job, but the animal still stands in its old habitat
    await z.answer();
    for (let i = 0; i < 5; i++) {
        await z.herd(h => { h.a.moving = true; });
        await z.tick();
        await z.answer();
    }
    await z.tick();
    assert.equal(lion.run.ended, 'done');
    assert.deepEqual([z.asked.includes('z>4'), zebra.run.going, zebra.check()], [false, undefined, 'Lion moved into Habitat 4']);
    // a plan made meanwhile has it as the lions' too
    const dest = { bySpecies: { Zebra: { 3: { ok: true }, 4: { ok: true } }, Lion: { 4: { ok: true } } }, habitats: [] };
    const free = sp => Object.entries(placesFor(dest, sp, createSettings({}, 't').placesOf(sp, modelOf(list), z.runner.sent())).bySpecies[sp]).filter(([, d]) => d.ok).map(([h]) => h);
    assert.deepEqual([free('Zebra'), free('Lion')], [['3'], ['4']]);
    // arrived: the herd says it
    await z.herd(h => { h.a.moving = false; h.a.hab = '4'; });
    await z.herd();
    assert.equal(z.runner.sent().some(m => m.id === 'a'), false);
    assert.equal(zebra.check(), 'Lion moved into Habitat 4');
    // a move that still waits holds its habitat too: D goes to the free Habitat 4 once N has left
    const dogs = [animal('n', '1'), animal('d', '2'), animal('z', '3', { species: 'Zebra' })];
    const w = zoo(dogs);
    const free4 = usesOf(modelOf(dogs), 'Zebra', [{ id: 'z', to: '4' }]);
    w.runner.start(planOf([['n', '2'], ['d', '4', { after: ['n'], names: ['N'], from: '2', at: '1' }]]));
    await w.answer();
    assert.deepEqual([w.runner.busy(), w.runner.behind()], [false, true], 'only a wait is left: the next plan may start, once the herd shows the move');
    assert.deepEqual(w.runner.sent(), [{ id: 'n', to: '2', seq: 1 }, { id: 'd', to: '4' }]);
    assert.equal(staleWhy(free4, modelOf(dogs), '', names, w.runner.sent()), 'Lion moved into Habitat 4');
    await w.herd(h => { h.n.hab = '2'; });
    await w.herd();
    assert.equal(w.runner.behind(), false);
    // with the game now, not yet made
    await w.tick();
    assert.deepEqual([w.asked, w.runner.sent()], [['n>2', 'd>4'], [{ id: 'd', to: '4' }]]);
    assert.equal(staleWhy(free4, modelOf(dogs), '', names, w.runner.sent()), 'Lion moved into Habitat 4');
    // refused: it is free, though another move of the run still waits
    const c = zoo([animal('n', '1', { moving: true }), animal('d', '2'), animal('e', '3')]);
    c.runner.start(planOf([['d', '4', { after: [], names: [], from: '2', at: '2' }], ['e', '1', { after: ['n'], names: ['N'], from: '3', at: '1' }]]));
    await c.herd();
    assert.deepEqual([c.asked, c.runner.sent()], [['d>4'], [{ id: 'e', to: '1' }, { id: 'd', to: '4' }]]);
    await c.answer(false, 'The game refused the move');
    assert.deepEqual(c.runner.sent(), [{ id: 'e', to: '1' }]);
    // turned back instead: the habitat is free again
    const b = zoo([animal('a', '1')]);
    b.runner.start(planOf([['a', '4']]));
    await b.answer();
    await b.herd(h => { h.a.moving = true; });
    await b.herd();
    assert.equal(b.runner.sent().length, 1);
    await b.herd(h => { h.a.moving = false; });
    assert.deepEqual(b.runner.sent(), []);
});

test('Move now pressed twice runs the plan once; a run that only waits doesn\'t hold it up', async () => {
    // the page makes a new object on every press
    const z = zoo([animal('a', '1'), animal('s', '3', { species: 'Zebra' })]);
    const one = planOf([['a', '2']]), two = planOf([['s', 'trade']]);
    z.runner.start(one);
    await z.answer();
    z.runner.start(Object.assign({}, two));
    z.runner.start(Object.assign({}, two));
    await z.tick();
    await z.answer();
    await z.tick();
    assert.deepEqual([z.asked, two.run.ended, states(two.run), z.runs.length], [['a>2', 's>trade'], 'done', ['moved'], 2]);
    const w = zoo([animal('a', '2'), animal('b', '1'), animal('s', '3', { species: 'Zebra' })]);
    w.runner.start(planOf([['a', '3'], ['b', '2', { after: ['a'], names: ['A'] }]]));
    await w.answer();
    await w.tick();
    assert.deepEqual(w.waiting(), [LOOK_MS]);
    w.runner.start(planOf([['s', '4']]));
    assert.deepEqual(w.asked, ['a>3', 's>4'], 'at once, not at the next look');
});

test('asked again after no answer, the first ask had done it: made', async () => {
    const silent = { moved: false, why: 'No answer from the game', again: true };
    for (const [to, why, state] of [['2', 'It is already there', 'moved'], ['2', 'Already being moved', 'moved'], ['trade', 'No longer in the zoo', 'moved'], ['2', 'No longer in the zoo', 'failed: No longer in the zoo']]) {
        const z = zoo([animal('a', '1')]);
        const answers = [silent, { moved: false, why }];
        z.auto(() => answers.shift());
        const plan = planOf([['a', to]]);
        z.runner.start(plan);
        await settle();
        await z.tick(AGAIN_MS);
        assert.deepEqual(states(plan.run), [state]);
    }
    for (const why of ['It is already there', 'Already being moved']) {
        const first = zoo([animal('a', '1')]);
        first.auto(() => ({ moved: false, why }));
        const plan = planOf([['a', '2']]);
        first.runner.start(plan);
        await settle();
        assert.deepEqual(states(plan.run), [`failed: ${why}`], 'not on a first ask');
    }
    // a move that waited, taken by the game though it gave no answer: its animal gone from where it was isn't "moved meanwhile"
    const w = zoo([animal('a', '1')]);
    const answers = [silent, { moved: true, why: '' }];
    w.auto(() => answers.shift());
    const plan = planOf([['a', '2', { after: [], names: [], at: '1' }]]);
    w.runner.start(plan);
    await w.herd();
    assert.deepEqual([w.asked, plan.run.moves[0].state], [['a>2'], 'planned']);
    await w.herd(h => { h.a.moving = true; h.a.hab = '2'; });
    await w.tick(AGAIN_MS);
    assert.deepEqual([w.asked, states(plan.run), plan.run.ended, w.moved], [['a>2', 'a>2'], ['moved'], 'done', ['a 1 2']]);
});

test('the zoo is paused: the run waits however long that is, and says so', async () => {
    const z = zoo([animal('a', '1'), animal('b', '1')]);
    let paused = true;
    z.auto(todo => (paused ? { moved: false, why: 'paused', again: true, paused: true } : { moved: true, why: '' }));
    const plan = planOf([['a', 'trade'], ['b', '2']]);
    z.runner.start(plan);
    await settle();
    assert.equal(z.runner.paused(plan.run), true);
    assert.equal(stateOf(plan.run, 1000, { paused: true }).text, '0 of 2 · the zoo is paused');
    for (let i = 0; i < TRIES * 2; i++) await z.tick(AGAIN_MS);
    assert.deepEqual([plan.run.ended, states(plan.run), z.asked.length], [null, ['planned', 'planned'], 1 + TRIES * 2]);
    paused = false;
    await z.tick(AGAIN_MS);
    assert.deepEqual([states(plan.run), z.runner.paused(plan.run)], [['moved', 'planned'], false]);
    await z.tick();
    assert.deepEqual([states(plan.run), plan.run.ended], [['moved', 'moved'], 'done']);
    // nothing was begun then: no try, so "already there" isn't this run's doing; and a move that waited is looked at anew
    const n = zoo([animal('a', '1')]);
    const answers = [{ moved: false, why: 'paused', again: true, paused: true }, { moved: false, why: 'It is already there' }];
    n.auto(() => answers.shift());
    const there = planOf([['a', '2']]);
    n.runner.start(there);
    await settle();
    await n.tick(AGAIN_MS);
    assert.deepEqual(states(there.run), ['failed: It is already there']);
    const w = zoo([animal('a', '1')]);
    w.auto(() => ({ moved: false, why: 'paused', again: true, paused: true }));
    const waits = planOf([['a', '2', { after: [], names: [], at: '1' }]]);
    w.runner.start(waits);
    await w.herd();
    assert.deepEqual([w.asked, w.runner.busy()], [['a>2'], false]);
    // the player may move it while the zoo is paused: from where it is then. But not when an ask before that got no answer:
    // the game may have made the move, and it is told from where it was
    const stopped = { moved: false, why: 'paused', again: true, paused: true };
    for (const [before, then, from] of [[[stopped], { moved: true, why: '' }, '3'], [[{ moved: false, why: 'No answer from the game', again: true }, stopped], { moved: false, why: 'It is already there' }, '1']]) {
        const m = zoo([animal('a', '1')]);
        const says = before.concat(then);
        m.auto(() => says.shift());
        m.runner.start(planOf([['a', '2']]));
        await settle();
        await m.herd(h => { h.a.hab = from === '3' ? '3' : '2'; });
        while (says.length) await m.tick(AGAIN_MS);
        assert.deepEqual(m.moved, [`a ${from} 2`]);
    }
    // Stop works while it waits
    const s = zoo([animal('a', '1')]);
    s.auto(() => ({ moved: false, why: 'paused', again: true, paused: true }));
    const stop = planOf([['a', '2']]);
    s.runner.start(stop);
    await settle();
    s.runner.stop(stop.run);
    assert.deepEqual([stop.run.ended, states(stop.run)], ['stopped', ['stopped']]);
});

test('the zoo isn\'t ready: asked again, and the run stops after a while; an error is a refusal', async () => {
    const z = zoo([animal('a', '1'), animal('b', '1')]);
    z.auto(() => ({ moved: false, why: 'wait', again: true }));
    const plan = planOf([['a', '2'], ['b', '2']]);
    z.runner.start(plan);
    await settle();
    assert.deepEqual([states(plan.run), z.waiting()], [['planned', 'planned'], [AGAIN_MS]]);
    for (let i = 0; i < TRIES; i++) await z.tick(AGAIN_MS);
    assert.deepEqual([z.asked.length, plan.run.ended, states(plan.run)], [TRIES, 'stopped', ['failed: No answer from the game', 'stopped']]);
    const e = zoo([animal('a', '1')], { move: () => Promise.reject(new Error('boom')) });
    const bad = planOf([['a', '2']]);
    e.runner.start(bad);
    await settle();
    assert.deepEqual([bad.run.ended, states(bad.run)], ['refused', ['failed: The move failed: boom']]);
});

test('a run says when it is over, its ending set and before it is saved; not when the zoo closes under it', async () => {
    const z = zoo([animal('a', '1')]);
    const over = [];
    const plan = planOf([['a', '2']], { ended: () => over.push(plan.run.ended, z.saves.length, z.runner.going().length) });
    z.runner.start(plan);
    assert.equal(z.runner.busy(), true);
    await z.answer();
    assert.deepEqual([over, z.saves.length, z.runner.busy()], [['done', 1, 0], 2, false]);
    z.runner.start(planOf([['a', '3']]));
    assert.deepEqual([z.asked.length, z.runner.busy()], [1, true], 'a plan that waits for the pause to be over');
    const c = zoo([animal('a', '1')]);
    c.runner.start(planOf([['a', '2']], { ended: () => over.push('closed') }));
    c.runner.close();
    assert.equal(over.length, 3);
});

test('the zoo closes mid-run: it is ended as stopped, and an answer after it changes nothing', async () => {
    const z = zoo([animal('a', '1'), animal('b', '1')]);
    const plan = planOf([['a', '2'], ['b', '2']]);
    z.runner.start(plan);
    z.runner.start(planOf([['b', '3']]));
    z.runner.close();
    await z.answer();
    await z.tick();
    assert.deepEqual([plan.run.ended, states(plan.run), z.asked.length, z.watched(), z.waiting()], ['stopped', ['stopped', 'stopped'], 1, false, []]);
});

test('a run a quit left open is ended by where its animals are, matched by GUID', () => {
    const plan = planOf([['a', '2'], ['b', '3'], ['c', 'trade'], ['d', 'trade'], ['e', '2'], ['f', '4']]);
    Object.assign(plan.run, { going: 1 });
    plan.run.moves[5].note = 'waits until A has left';
    const stored = JSON.parse(JSON.stringify(packRun(plan.run)));
    const run = unpackRun(stored);
    assert.equal(run.moves[0].id, undefined, 'the stored form has no entity ids');
    const done = { species: 'Lion', ended: 'done', moves: [{ guid: 'x', state: 'moved' }] }, bare = { bare: 1, species: 'Lion', ended: 'done' }, live = planOf([['a', '4']]).run;
    // other entity ids than before: A arrived, B is on its way, C is gone, D still in its habitat, E dead, F at home
    const model = modelOf([animal('11', '2', { guid: 'ga' }), animal('12', '1', { guid: 'gb', moving: true }), animal('14', '1', { guid: 'gd' }), animal('15', '2', { guid: 'ge', alive: false }), animal('16', '1', { guid: 'gf' })]);
    assert.equal(settleRuns([done, bare, run, live], model, [live]), 1);
    assert.deepEqual([run.ended, run.end, 'going' in run, states(run)], ['stopped', null, false, ['moved', 'moved', 'moved', 'stopped', 'stopped', 'stopped']]);
    assert.equal(live.ended, null, 'a run being made now is left alone');
    const whole = unpackRun(JSON.parse(JSON.stringify(packRun(planOf([['a', '2']]).run))));
    settleRuns([whole], model);
    assert.equal(whole.ended, 'done', 'every move was made');
});

test('a run a quit left open: the moves it made get their year\'s hold, as if noted when they were made', () => {
    const { run } = planOf([['a', '2'], ['b', '3'], ['c', 'trade'], ['d', 'trade'], ['e', '2'], ['f', '4']]);
    run.moves[1].from = 'Trade centre';
    run.moves[5].state = 'moved';       // saved as made, with its hold, when another run began
    const model = modelOf([animal('11', '2', { guid: 'ga' }), animal('12', '1', { guid: 'gb', moving: true }), animal('14', 'trade', { guid: 'gd' }), animal('15', '1', { guid: 'ge' }), animal('16', '4', { guid: 'gf' })]);
    model.snapshot = { habs: [{ id: '1', hid: 71, name: 'Habitat 1' }] };
    const ledger = Object.assign(emptyLedger(), { hist: { ga: [['Habitat 3', '73', 69.5]] }, leave: { gb: 1 } });
    settleRuns([run], model, [], ledger);
    assert.deepEqual(states(run), ['moved', 'moved', 'moved', 'moved', 'stopped', 'moved']);
    const at = Math.round(850 / 12 * 1000) / 1000;
    assert.deepEqual(ledger.hist, { ga: [['Habitat 3', '73', 69.5], ['Habitat 1', '71', at]], gb: [['Trade centre', 'trade', at]], gc: [['Habitat 1', '71', at]], gd: [['Habitat 1', '71', at]] });
    assert.deepEqual(ledger.leave, { gc: 1, gd: 1 }, 'sent to the trade centre: not brought back; brought from it: no longer');
    const same = Object.assign(emptyLedger(), {});
    noteModMove(same, modelOf([animal('14', '1', { guid: 'gd' })]), '14', '1', 'trade', 850 / 12);
    assert.deepEqual([same.hist.gd[0][0], same.hist.gd[0][2], same.leave.gd], ['Habitat 1', ledger.hist.gd[0][2], 1], 'the same as a move noted as it is made');
    // with no date a hold can't end, so there is none
    const undated = planOf([['a', '2']]).run;
    undated.at = null;
    const none = emptyLedger();
    settleRuns([undated], model, [], none);
    assert.deepEqual([undated.ended, none.hist], ['done', {}]);
});

test('a plan out of date: what it uses has changed, in words; the rest of the zoo may change', () => {
    const list = () => [animal('a', '1'), animal('m', '2'), animal('y', '2', { juv: true }), animal('s', '1'), animal('z', '3', { species: 'Zebra' })];
    const names = { species: s => ({ Zebra: 'Plains Zebra' }[s] || s), place: h => `Habitat ${h}` };
    const moves = [{ id: 'a', to: '2' }, { id: 's', to: 'trade' }, { id: 'a', to: '4' }];
    const uses = usesOf(modelOf(list()), 'Lion', moves, 'set');
    const why = (change, settings = 'set', sent = []) => {
        const l = list();
        const by = Object.fromEntries(l.map(a => [a.id, a]));
        change(by, l);
        return staleWhy(uses, modelOf(l), settings, names, sent);
    };
    assert.equal(why(() => {}), null);
    assert.equal(why((h, l) => l.push(animal('n', '2', { juv: true }), animal('o', '1'), animal('q', '3', { species: 'Zebra' }))), null, 'a birth, and animals where the plan sends none');
    assert.equal(why(() => {}, 'other'), 'Its settings have changed');
    assert.equal(why(h => { h.a.hab = '3'; }), 'A has moved');
    assert.equal(why(h => { h.a.moving = true; }), 'A is being moved');
    assert.equal(why(h => { h.a.preg = true; }), 'A is pregnant');
    assert.equal(why((h, l) => l.splice(0, 1)), 'A is no longer in the zoo');
    assert.equal(why(h => { h.z.hab = '4'; }), 'Plains Zebra moved into Habitat 4', 'the free habitat is taken');
    assert.equal(why((h, l) => l.push(animal('n', '2'))), 'N is in Habitat 2 now');
    assert.equal(why(h => { h.y.juv = false; }), 'Y has grown up in Habitat 2');
    assert.equal(why(h => { h.m.hab = '3'; }), 'M has left Habitat 2');
    assert.equal(why(h => { h.m.alive = false; }), 'M is no longer in the zoo');
    assert.equal(why(() => {}, 'set', [{ id: 'z', to: '4' }]), 'Plains Zebra moved into Habitat 4', 'a move another run has just made, before the herd shows it');
    assert.equal(staleWhy(uses, null, 'set', names), null, 'no herd yet');
    // seven species with a plan for the same empty habitat: the first one to move there puts the others out of date
    const seven = ['B', 'C', 'D', 'E', 'F', 'G', 'H'].map((sp, i) => animal(`x${i}`, '1', { species: sp }));
    const plans = seven.map(a => usesOf(modelOf(seven), a.species, [{ id: a.id, to: '4' }]));
    const after = modelOf(seven.map((a, i) => (i ? a : Object.assign({}, a, { hab: '4' }))));
    assert.deepEqual(plans.slice(1).map(u => staleWhy(u, after, '', names)), Array(6).fill('B moved into Habitat 4'));
});

test('what a plan was made without', () => {
    const place = h => `Habitat ${h}`;
    const full = { conception: [[1]], habitats: { 1: { available: { land: 1 } }, 2: { calculating: true }, 3: {} } };
    assert.deepEqual(estimatesOf(full, ['1'], place), []);
    assert.deepEqual(estimatesOf(null, ['1'], place), ['Uses estimates: the game gave no rules for this species']);
    assert.deepEqual(estimatesOf(full, ['1', '2', '3', '4'], place), ['Uses estimates: the game gave no space figures for Habitat 3, Habitat 4', 'The game is still measuring Habitat 2']);
    assert.deepEqual(estimatesOf({ habitats: {} }, ['1'], place), ['Uses estimates: the game gave no breeding chances and no space figures for Habitat 1']);
});

test('a move with no pair yet says when the animal is too young to breed', () => {
    const info = { fertilityAges: { maturity: 4, infertility: 16 } };
    const model = { animals: new Map([['n', { id: 'n', name: 'Nyasha', species: 'Lion', sex: 0, age: 3.9, hab: '2' }], ['o', { id: 'o', name: 'Old', species: 'Lion', sex: 0, age: 5, hab: '2' }]]), groups: new Map() };
    const why = (id, reason) => explainMoves({ after: model, info, moves: [{ id, to: '2', reason }] })[0].why;
    assert.equal(why('n', 'breeding programme'), 'too young until 4 years');
    assert.equal(why('n', 'no place in a breeding group'), 'no place in a breeding group', 'the planner\'s own reason stays');
    assert.equal(why('o', 'breeding programme'), 'breeding programme');
    assert.deepEqual([tooYoungUntil({ age: 2.4 }, { fertilityAges: { maturity: 2.5 } }), tooYoungUntil({ age: 2 }, {}), tooYoungUntil(null, info)], [2.5, null, null]);
});

test('the ask to the game: one text, one answer; silence and "busy" ask again later', async () => {
    const sent = [], timers = [];
    const m = createMoves({ trigger: (...a) => sent.push(a), setTimeout: (fn, ms) => timers.push([fn, ms]), clearTimeout: i => { timers[i - 1] = null; } });
    const one = m.move({ id: '7', guid: 'g7', to: '102' });
    assert.deepEqual(sent, [['ZBM_Move', 'm1\t7\tg7\t102']]);
    m.onAnswer('m9', true, '');
    m.onAnswer('m1', true, '');
    m.onAnswer('m1', false, 'late');
    assert.deepEqual([await one, timers[0]], [{ moved: true, why: '', again: false, paused: false }, null]);
    const two = m.move({ id: '7', guid: 'g7', to: 'trade' }), three = m.move({ id: '8', guid: 'g8', to: 'trade' }), four = m.move({ id: '9', guid: 'g9', to: 'trade' });
    m.onAnswer('m2', false, 'busy');
    m.onAnswer('m3', false, 'The trade centre is full');
    assert.equal(timers[3][1], SILENT_MS);
    timers[3][0]();
    assert.deepEqual([(await two).again, (await two).paused, (await three).again, await four], [true, false, false, { moved: false, why: 'No answer from the game', again: true }]);
    const five = m.move({ id: '7', guid: 'g7', to: 'trade' });
    m.onAnswer('m5', false, 'paused');
    assert.deepEqual(await five, { moved: false, why: 'paused', again: true, paused: true });
});
