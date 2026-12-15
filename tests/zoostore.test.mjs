// ZBM's data kept per zoo (js/mods/zbm/zoostore.js, park.js; release 1 plan Z4a; spec 12): each zoo's data apart, the
// others carried along unread, the room a zoo may take. With BEAST set to a BEAST checkout the same runs through BEAST's
// own page store (storecore.js); without it that test is a counted skip (CI has no BEAST checkout).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ASK_REPORT, BUDGET, createZooStore, sizeOf, storedSize } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/zoostore.js';
import { install } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/park.js';
import { compactRuns, packRun } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/run.js';

const A = 'f_01a13bea-4343_01a14659-0001';
const B = 'f_01a13bea-4343_01a14659-0002';

// a stand-in for mod.store (BEAST's storecore.js handle): `disk` is the slot Lua holds
function fakeStore(disk) {
    const fns = [];
    const s = {
        loaded: false, refuse: null, sets: 0,
        get: () => (s.loaded ? JSON.parse(JSON.stringify(disk.slot)) : null),
        set(v) {
            s.sets += 1;
            if (s.refuse) return Promise.reject(new Error(s.refuse));
            disk.slot = JSON.parse(JSON.stringify(v));
            return Promise.resolve();
        },
        onReady(fn) { fns.push(fn); if (s.loaded) fn(s.get()); },
        load() { s.loaded = true; for (const fn of fns) fn(s.get()); },
    };
    return s;
}

// one page: a zoo's, as the game makes it
function page(disk) {
    const store = fakeStore(disk);
    const timers = [];
    const reports = [];
    let asks = 0;
    const zoo = createZooStore({ store, ask: () => { asks += 1; }, setTimeout: fn => timers.push(fn), clearTimeout: () => { timers.length = 0; },
        report: (status, text) => reports.push(`${status} ${text}`) });
    return { zoo, store, timers, reports, asks: () => asks, tick: () => timers.splice(0).forEach(fn => fn()) };
}
function open(disk, key) {
    const p = page(disk);
    p.store.load();
    p.zoo.onKey({ key });
    return p;
}

test('two zoos apart: each gets its own data back; a save leaves the other\'s text as it was, byte for byte', async () => {
    const disk = { slot: {} };
    const a = open(disk, A);
    assert.deepEqual(a.zoo.data(), {}, 'a new zoo starts empty');
    a.zoo.data().species = { Cheetah: { auto: true, note: 'Hondo × Zuri said "hi" \\ ok' } };
    await a.zoo.save();
    const textA = disk.slot.zoos[A];
    const b = open(disk, B);
    assert.deepEqual(b.zoo.data(), {}, 'the other zoo sees none of it');
    b.zoo.data().species = { Cheetah: { auto: false } };
    await b.zoo.save();
    assert.equal(disk.slot.zoos[A], textA);
    assert.deepEqual(open(disk, A).zoo.data().species.Cheetah, { auto: true, note: 'Hondo × Zuri said "hi" \\ ok' });
    assert.deepEqual(open(disk, B).zoo.data().species.Cheetah, { auto: false });
});

test('a save keeps another zoo\'s text even when it doesn\'t read, and anything else in the slot', async () => {
    const disk = { slot: { zoos: { [B]: '{broken' }, later: 7 } };
    const a = open(disk, A);
    a.zoo.data().x = 1;
    await a.zoo.save();
    assert.equal(disk.slot.zoos[B], '{broken');
    assert.equal(disk.slot.later, 7);
    assert.deepEqual(a.reports, [], 'not this zoo\'s trouble');
});

test('nothing is given or saved before both the store and the key are there, in either order', async () => {
    for (const order of [['load', 'key'], ['key', 'load']]) {
        const disk = { slot: { zoos: { [A]: '{"x":1}' } } };
        const p = page(disk);
        const got = [];
        p.zoo.onReady(d => got.push(d));
        for (const what of order) {
            assert.equal(p.zoo.data(), null);
            assert.deepEqual(got, []);
            await assert.rejects(p.zoo.save(), /isn't loaded yet/);
            if (what === 'load') p.store.load();
            else p.zoo.onKey({ key: A });
        }
        assert.deepEqual(got, [{ x: 1 }]);
        assert.equal(p.store.sets, 0, 'reading writes nothing');
    }
});

test('the key is asked for until it comes, then no more; a later key or a profile load changes nothing', () => {
    const disk = { slot: {} };
    const p = page(disk);
    p.store.load();
    assert.equal(p.asks(), 1, 'asked at once');
    for (let i = 1; i < ASK_REPORT + 5; i++) p.tick();
    assert.equal(p.asks(), ASK_REPORT + 5);
    assert.equal(p.reports.length, 1, 'one line about it');
    p.zoo.onKey(null);
    p.zoo.onKey({});
    assert.equal(p.zoo.key(), null);
    p.zoo.onKey({ key: A });
    const data = p.zoo.data();
    data.x = 1;
    p.tick();
    assert.equal(p.asks(), ASK_REPORT + 5, 'no more asks');
    p.zoo.onKey({ key: B });
    p.store.load();
    assert.equal(p.zoo.key(), A);
    assert.equal(p.zoo.data(), data, 'the page keeps its object, unsaved changes too');
});

test('a refused save rejects with the reason; the saved data stays, and the next save carries the changes', async () => {
    const disk = { slot: { zoos: { [A]: '{"x":1}' } } };
    const p = open(disk, A);
    p.zoo.data().x = 2;
    p.store.refuse = 'over budget';
    await assert.rejects(p.zoo.save(), /over budget/);
    assert.equal(disk.slot.zoos[A], '{"x":1}');
    p.store.refuse = null;
    await p.zoo.save();
    assert.equal(disk.slot.zoos[A], '{"x":2}');
});

test('data that can\'t be JSON: save rejects, never throws; nothing is sent, and the next save is good', async () => {
    const disk = { slot: { zoos: { [A]: '{"x":1}' } } };
    const p = open(disk, A);
    p.zoo.data().me = p.zoo.data();
    await assert.rejects(p.zoo.save());
    assert.equal(p.store.sets, 0);
    delete p.zoo.data().me;
    await p.zoo.save();
    assert.equal(disk.slot.zoos[A], '{"x":1}');
});

test('a text that doesn\'t read: reported, the zoo starts empty and saves again, and one copy of the text is kept', async () => {
    for (const bad of ['{"x":', '[1]', '7']) {
        const disk = { slot: { zoos: { [A]: bad } } };
        const p = open(disk, A);
        assert.deepEqual(p.zoo.data(), {});
        assert.match(p.reports[0], /error zoo data: .* doesn't read/);
        p.zoo.data().x = 1;
        await p.zoo.save();
        assert.equal(disk.slot.zoos[A], '{"x":1}');
        assert.deepEqual(disk.slot.damaged, { key: A, text: bad });
        const b = open(disk, B);
        b.zoo.data().y = 1;
        await b.zoo.save();
        assert.deepEqual(disk.slot.damaged, { key: A, text: bad }, 'another zoo\'s save carries it along');
    }
});

test('the copy of a text that doesn\'t read takes room, before its first save and after; the newest replaces it', async () => {
    const bad = `{"x":"${'y'.repeat(30000)}`;
    const left = key => Math.floor((BUDGET - storedSize(A, bad) - (key === B ? storedSize(A, '{}') : 0)) / 3);
    const disk = { slot: { zoos: { [A]: bad } } };
    const a = open(disk, A);
    assert.equal(a.zoo.room(), left(A), 'counted from the start');
    await a.zoo.save();
    assert.equal(a.zoo.room(), left(A), 'and once');
    assert.equal(open(disk, B).zoo.room(), left(B), 'another zoo counts it too');
    disk.slot.zoos[B] = '{newer';
    await open(disk, B).zoo.save();
    assert.deepEqual(disk.slot.damaged, { key: B, text: '{newer' });
});

const WHY = 'Pairs with Hondo: offspring genes 76%, 100% young 1 in 12';
const run = i => ({ v: 1, species: 'Cheetah', kind: 'auto', at: 70 + i / 100, start: 1000 * i, end: 1000 * i + 300, ended: 'done',
    before: { pairs: 12, best: 'Hondo × Zuri' }, after: { pairs: 14, best: 'Hondo × Zuri' },
    moves: Array.from({ length: 12 }, (_, k) => ({ guid: `01a14659-4343-7274-b48f-${i * 100 + k}`, name: 'Zuri', from: 'Cheetah 01', to: 'Cheetah 02', stage: 'breed', why: WHY, state: 'moved' })) });

test('eight zoos with more history than fits: each compacted to its room, none refused; they settle at equal shares', async () => {
    const disk = { slot: {} };
    const keys = Array.from({ length: 8 }, (_, i) => `f_01a13bea-4343_zoo${i}`);
    const total = () => Object.entries(disk.slot.zoos).reduce((n, [k, text]) => n + storedSize(k, text), 0);
    assert.equal(open(disk, keys[0]).zoo.room(), Math.floor(BUDGET / 3), 'one zoo alone');
    let rooms = [];
    for (let round = 0; round < 12; round++) {
        rooms = [];
        for (const key of keys) {
            const p = open(disk, key);
            const room = p.zoo.room();
            rooms.push(room);
            // the eighth starts small (about 3,100) when seven are already full, then grows as they compact
            assert.ok(room > 2500, `${key} has room for ${room} in round ${round + 1}`);
            // over: 40 runs of one line each don't fit the eighth's first room; none is dropped (plan 8.4)
            const c = compactRuns(Array.from({ length: 40 }, (_, i) => packRun(run(i))), room);
            p.zoo.data().runs = c.runs;
            assert.ok(c.over || sizeOf(p.zoo.data()) < room + 20, 'its room, but for {"runs":…}');
            await p.zoo.save();
            assert.equal(open(disk, key).zoo.data().runs.length, 40, 'no run dropped');
            assert.ok(total() < BUDGET, `${total()} characters`);
        }
    }
    assert.ok(Math.min(...rooms) > 20000 && Math.max(...rooms) < 35000, `settled: ${rooms.join(', ')}`);
});

test('names outside ASCII are measured as they are stored: three zoos with Russian names are saved, each within its room', async () => {
    const disk = { slot: {} };
    const russian = i => {
        const r = run(i);
        for (const m of r.moves) m.name = 'Екатерина Великая';
        return packRun(r);
    };
    for (const key of ['f_hub_1', 'f_hub_2', 'f_hub_3']) {
        const p = open(disk, key);
        const room = p.zoo.room();
        const c = compactRuns(Array.from({ length: 250 }, (_, i) => russian(i)), room);
        p.zoo.data().runs = c.runs;
        await p.zoo.save();
        assert.equal(c.over, false);
        assert.ok(storedSize(key, disk.slot.zoos[key]) < room + 50, `${storedSize(key, disk.slot.zoos[key])} of ${room}`);
    }
});

test('the registration asks BEAST for the same budget', () => {
    const lua = readFileSync(new URL('../pack/ZooBreedingMaster/Main/database.zoobreedingmasterluadatabase.lua', import.meta.url), 'utf8');
    assert.equal(Number(lua.match(/store = \{ budget = (\d+)/)[1]), BUDGET);
});

test('park.js: asks Lua by event, takes its answer, and logs the zoo\'s data once', () => {
    const disk = { slot: { zoos: { [A]: '{"x":1}' } } };
    const store = fakeStore(disk);
    const handlers = {};
    const sent = [];
    const reports = [];
    const zoo = install({ engine: { on: (n, fn) => { handlers[n] = fn; }, trigger: (n, v) => sent.push([n, v]) }, store,
        setTimeout: () => 1, clearTimeout: () => {}, report: (...a) => reports.push(a) });
    assert.deepEqual(sent, [['ZBM_ZooAsk', 'key']]);
    store.load();
    handlers.ZBM_Zoo({ key: A });
    assert.deepEqual(zoo.data(), { x: 1 });
    assert.deepEqual(reports, [['ZooBreedingMaster', 'info', `zoo data: ${A}, 9 characters, room for ${Math.floor(BUDGET / 3)}`]]);
});

const BEAST = process.env.BEAST;
test('through BEAST\'s own page store: two zoos come back the same, sizes as BEAST counts them', { skip: BEAST ? false : 'skipped: 0 of 1 compared (set BEAST to a BEAST checkout)' }, async () => {
    const { createStores, parse, serialise } = await import(pathToFileURL(`${BEAST}/packs/BEAST/UI/UIGameface/js/beast/storecore.js`).href);
    let text = '{}';   // what BEAST's Lua holds
    async function beastPage(key) {
        const stores = createStores({
            trigger(line) {
                const [, mod, id, t] = line.match(/^([^\t]*)\t(\d+)\t(.*)$/s);
                text = t;
                stores.onPush({ mod, id: Number(id), ok: true, ready: true, text });
            },
            setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: id => clearTimeout(id), report: (...a) => assert.fail(a.join(' ')) });
        const zoo = createZooStore({ store: stores.handle('ZooBreedingMaster'), ask: () => {}, setTimeout: () => 1, clearTimeout: () => {}, report: (...a) => assert.fail(a.join(' ')) });
        stores.onPush({ mod: 'ZooBreedingMaster', ready: true, text });
        zoo.onKey({ key });
        await new Promise(resolve => zoo.onReady(resolve));
        return zoo;
    }
    const a = await beastPage(A);
    a.data().runs = [run(1), run(2)];
    a.data().note = 'a "quote", a \\ and ×, \u007f, \n';
    await a.save();
    const b = await beastPage(B);
    b.data().runs = [run(3)];
    await b.save();
    const before = JSON.parse(JSON.stringify(a.data()));
    assert.deepEqual((await beastPage(A)).data(), before);
    assert.deepEqual((await beastPage(B)).data(), { runs: [run(3)] });
    const counted = Object.entries(parse(text).zoos).reduce((n, [k, t]) => n + storedSize(k, t), 0);
    assert.ok(Math.abs(counted - serialise(parse(text)).length) < 20, `${counted} counted, ${text.length} stored`);
});
