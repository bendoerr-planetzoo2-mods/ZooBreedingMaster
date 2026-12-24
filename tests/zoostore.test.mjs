// ZBM's data kept per zoo (js/mods/zbm/zoostore.js, park.js; release 1 plan Z4a; spec 12): each zoo's data apart, the
// others carried along unread, the room a zoo may take. With BEAST set to a BEAST checkout the same runs through BEAST's
// own page store (storecore.js); without it that test is a counted skip, unless CI or BEAST_REQUIRED=1 is set: then it
// fails (tests/helpers/beast.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { beast } from './helpers/beast.mjs';
import { fakeDocument, node } from './helpers/dom.mjs';
import { ASK_REPORT, BUDGET, MIN_ROOM, createZooStore } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/zoostore.js';
import { runSize } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/run.js';

// park.js takes the planner, whose modules name each other as the game does ('/js/...')
register('./gameface-loader.mjs', import.meta.url);
const { install } = await import('../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/park.js');

const A = 'f_01a13bea-4343_01a14659-0001';
const B = 'f_01a13bea-4343_01a14659-0002';

// a zoo's data as the slot keeps it
const kept = (text, saved = 1) => ({ saved, text });
// a value's characters as BEAST stores them (storecore.js): what its budget counts
const beastSize = v => (typeof v === 'string' ? v.length + 2 + (v.match(/["\\]/g) || []).length
    : typeof v !== 'object' ? String(v).length
        : 2 + Object.entries(v).reduce((n, [k, x]) => n + k.length + 4 + beastSize(x), 0));

// a stand-in for mod.store (BEAST's storecore.js handle): `disk` is the slot Lua holds
function fakeStore(disk) {
    const fns = [];
    const s = {
        loaded: false, refuse: null, sets: 0,
        get: () => (s.loaded ? JSON.parse(JSON.stringify(disk.slot)) : null),
        set(v) {
            s.sets += 1;
            if (s.refuse) return Promise.reject(new Error(s.refuse));
            if (beastSize(v) > BUDGET) return Promise.reject(new Error(`over budget: ${beastSize(v)}`));
            disk.slot = JSON.parse(JSON.stringify(v));
            return Promise.resolve();
        },
        onReady(fn) { fns.push(fn); if (s.loaded) fn(s.get()); },
        load() { s.loaded = true; for (const fn of fns) fn(s.get()); },
    };
    return s;
}

let clock = 1000;
// one page: a zoo's, as the game makes it
function page(disk) {
    const store = fakeStore(disk);
    const timers = [];
    const reports = [];
    let asks = 0;
    const zoo = createZooStore({ store, ask: () => { asks += 1; }, setTimeout: fn => timers.push(fn), clearTimeout: () => { timers.length = 0; }, now: () => (clock += 1000),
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
    const textA = JSON.stringify(disk.slot.zoos[A]);
    const b = open(disk, B);
    assert.deepEqual(b.zoo.data(), {}, 'the other zoo sees none of it');
    b.zoo.data().species = { Cheetah: { auto: false } };
    await b.zoo.save();
    assert.equal(JSON.stringify(disk.slot.zoos[A]), textA);
    assert.deepEqual(open(disk, A).zoo.data().species.Cheetah, { auto: true, note: 'Hondo × Zuri said "hi" \\ ok' });
    assert.deepEqual(open(disk, B).zoo.data().species.Cheetah, { auto: false });
});

test('a save keeps another zoo\'s text even when it doesn\'t read, and anything else in the slot', async () => {
    const disk = { slot: { zoos: { [B]: kept('{broken') }, later: 7 } };
    const a = open(disk, A);
    a.zoo.data().x = 1;
    await a.zoo.save();
    assert.deepEqual(disk.slot.zoos[B], kept('{broken'));
    assert.equal(disk.slot.later, 7);
    assert.deepEqual(a.reports, [], 'not this zoo\'s trouble');
});

test('nothing is given or saved before both the store and the key are there, in either order', async () => {
    for (const order of [['load', 'key'], ['key', 'load']]) {
        const disk = { slot: { zoos: { [A]: kept('{"x":1}') } } };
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
    const disk = { slot: { zoos: { [A]: kept('{"x":1}') } } };
    const p = open(disk, A);
    p.zoo.data().x = 2;
    p.store.refuse = 'over budget';
    await assert.rejects(p.zoo.save(), /over budget/);
    assert.equal(disk.slot.zoos[A].text, '{"x":1}');
    p.store.refuse = null;
    await p.zoo.save();
    assert.equal(disk.slot.zoos[A].text, '{"x":2}');
});

test('data that can\'t be JSON: save rejects, never throws; nothing is sent, and the next save is good', async () => {
    const disk = { slot: { zoos: { [A]: kept('{"x":1}') } } };
    const p = open(disk, A);
    p.zoo.data().me = p.zoo.data();
    await assert.rejects(p.zoo.save());
    assert.equal(p.store.sets, 0);
    delete p.zoo.data().me;
    await p.zoo.save();
    assert.equal(disk.slot.zoos[A].text, '{"x":1}');
});

test('a text that doesn\'t read: reported, the zoo starts empty and saves again, and one copy of the text is kept', async () => {
    for (const bad of ['{"x":', '[1]', '7']) {
        const disk = { slot: { zoos: { [A]: kept(bad) } } };
        const p = open(disk, A);
        assert.deepEqual(p.zoo.data(), {});
        assert.match(p.reports[0], /error zoo data: .* doesn't read/);
        p.zoo.data().x = 1;
        await p.zoo.save();
        assert.equal(disk.slot.zoos[A].text, '{"x":1}');
        assert.deepEqual(disk.slot.damaged, { key: A, text: bad });
        const b = open(disk, B);
        b.zoo.data().y = 1;
        await b.zoo.save();
        assert.deepEqual(disk.slot.damaged, { key: A, text: bad }, 'another zoo\'s save carries it along');
    }
});

test('the copy of a text that doesn\'t read takes room, before its first save and after; the newest replaces it', async () => {
    const bad = `{"x":"${'y'.repeat(30000)}`;
    const disk = { slot: { zoos: { [A]: kept(bad) } } };
    const empty = open({ slot: {} }, A).zoo.room();
    const near = (room, what) => assert.ok(Math.abs(empty - room - 10000) < 50, `${what}: ${room} of ${empty}`);
    const a = open(disk, A);
    near(a.zoo.room(), 'counted from the start');
    await a.zoo.save();
    near(a.zoo.room(), 'and once');
    near(open(disk, B).zoo.room(), 'another zoo counts it too');
    disk.slot.zoos[B] = kept('{newer');
    await open(disk, B).zoo.save();
    assert.deepEqual(disk.slot.damaged, { key: B, text: '{newer' });
});

const WHY = 'With Hondo +2';
const run = (i, name = 'Zuri') => ({ v: 1, species: 'Cheetah', kind: 'auto', at: 70 + i, start: 1000 * i, end: 1000 * i + 300, ended: 'done',
    before: { pairs: 12, best: 'Hondo × Zuri' }, after: { pairs: 14, best: 'Hondo × Zuri' },
    moves: Array.from({ length: 12 }, (_, k) => ({ guid: `01a14659-4343-7274-b48f-${i * 100 + k}`, name, sex: 1, from: 'Cheetah 01', to: 'Cheetah 02', stage: 'breed', why: WHY, offspring: 0.76, top: 0.9, chance: 0.0833, state: 'moved' })) });
const runs = (n, name) => Array.from({ length: n }, (_, i) => run(i, name));
const AUTO = { Cheetah: { auto: true, every: 3, next: 843 } };
// a visit to a zoo: its history set, saved; what it then has
async function visit(disk, key, history) {
    const p = open(disk, key);
    if (history) p.zoo.data().runs = history;
    p.zoo.data().species = AUTO;
    const room = p.zoo.room();
    await p.zoo.save();
    assert.deepEqual(p.reports, []);
    return { room, runs: p.zoo.data().runs };
}
const historySize = disk => key => (JSON.parse(disk.slot.zoos[key].text).runs || []).reduce((n, r) => n + runSize(r) + 1, 1);

test('the history comes back in its plain form, a mark too, and saving it again changes nothing', async () => {
    const disk = { slot: {} };
    const first = await visit(disk, A, [{ bare: 1, species: 'Lion', kind: 'now', at: 2, ended: 'done', moved: 7 }].concat(runs(3)));
    assert.equal(JSON.parse(disk.slot.zoos[A].text).runs[1].packed, 1, 'stored packed');
    const text = disk.slot.zoos[A].text;
    const p = open(disk, A);
    assert.deepEqual(p.zoo.data().runs, first.runs);
    assert.deepEqual(p.zoo.data().runs[0], { bare: 1, species: 'Lion', kind: 'now', at: 2, ended: 'done', moved: 7 });
    assert.equal(p.zoo.data().runs[1].moves[0].name, 'Zuri');
    assert.equal(p.zoo.size(), text.length + text.match(/["\\]/g).length);
    await p.zoo.save();
    assert.equal(disk.slot.zoos[A].text, text);
});

test('a list of runs the caller holds stays the zoo\'s through its saves', async () => {
    const disk = { slot: {} };
    const p = open(disk, A);
    p.zoo.data().runs = runs(300);
    const held = p.zoo.data().runs;
    await p.zoo.save();
    held.push(run(999));
    await p.zoo.save();
    const back = open(disk, A).zoo.data().runs;
    assert.equal(back[back.length - 1].at, run(999).at);
});

test('one zoo with years of runs: its room, every setting kept, the newest run whole, the oldest gone', async () => {
    const disk = { slot: {} };
    const a = await visit(disk, A, runs(2500));
    assert.ok(a.room > 86000 && a.room < BUDGET / 3, `room for ${a.room}`);
    assert.ok(historySize(disk)(A) <= a.room);
    assert.ok(a.runs.length > 450 && a.runs.length < 2500, `${a.runs.length} runs`);
    assert.equal(a.runs[a.runs.length - 1].moves.length, 12);
    assert.deepEqual(open(disk, A).zoo.data().species, AUTO);
});

test('names outside ASCII are measured as they are stored', async () => {
    const disk = { slot: {} };
    for (const key of ['f_hub_1', 'f_hub_2', 'f_hub_3']) {
        const { room } = await visit(disk, key, runs(400, 'Екатерина Великая'));
        assert.ok(historySize(disk)(key) <= room, `${historySize(disk)(key)} of ${room}`);
    }
});

test('zoos opened once and left, each with more history than fits: no save is refused; the one saved longest ago gives up its oldest runs', async () => {
    const disk = { slot: {} };
    const keys = Array.from({ length: 20 }, (_, i) => `f_01a13bea-4343_zoo${i}`);
    const has = key => JSON.parse(disk.slot.zoos[key].text);
    let partly = 0;
    for (const [i, key] of keys.entries()) {
        const before = JSON.parse(JSON.stringify(disk.slot));
        const v = await visit(disk, key, runs(200));
        assert.ok(v.room >= MIN_ROOM && historySize(disk)(key) <= v.room, `${key}: ${historySize(disk)(key)} of ${v.room}`);
        assert.ok(v.runs[v.runs.length - 1].moves, 'its newest run whole');
        // the others: changed from the one saved longest ago on, each emptied before the next is touched
        const changed = keys.slice(0, i).filter(k => disk.slot.zoos[k].text !== before.zoos[k].text);
        const withRuns = keys.slice(0, i).filter(k => JSON.parse(before.zoos[k].text).runs.length);
        assert.deepEqual(changed, withRuns.slice(0, changed.length));
        for (const k of changed.slice(0, -1)) assert.equal(has(k).runs.length, 0);
        if (changed.length && has(changed[changed.length - 1]).runs.length) partly += 1;
        for (const k of changed) {
            const was = JSON.parse(before.zoos[k].text).runs, now = has(k).runs;
            const at = r => (Array.isArray(r) ? r[2] : r.at);
            assert.deepEqual(now.map(at), was.slice(was.length - now.length).map(at), 'the oldest go');
            assert.equal(disk.slot.zoos[k].saved, before.zoos[k].saved, 'not a save of that zoo');
        }
    }
    assert.ok(keys.every(k => has(k).species.Cheetah.auto), 'every zoo keeps its settings');
    assert.ok(partly > 3, `only as far as needed: ${partly} times the last one touched kept some runs`);
    assert.equal(has(keys[0]).runs.length, 0);
    // the first zoo opened again: it has room again
    const back = await visit(disk, keys[0], runs(200));
    assert.ok(back.runs.length > 50);
    assert.equal(has(keys[0]).runs.length, back.runs.length);
});

test('eight zoos played in turn: none refused, and no zoo starves', async () => {
    const disk = { slot: {} };
    const keys = Array.from({ length: 8 }, (_, i) => `f_01a13bea-4343_zoo${i}`);
    for (let round = 0; round < 12; round++) {
        for (const key of keys) {
            const v = await visit(disk, key, runs(80));
            assert.ok(v.runs.length >= 40 && v.runs[v.runs.length - 1].moves, `${key}: ${v.runs.length} runs in round ${round + 1}`);
        }
    }
    const sizes = keys.map(historySize(disk));
    assert.ok(Math.min(...sizes) > 10000, sizes.join(', '));
});

test('the others have no history left: this zoo\'s own oldest runs go, so its settings still save', async () => {
    const disk = { slot: { zoos: {} } };
    const settings = 'x'.repeat(30000);
    for (let i = 0; i < 7; i++) disk.slot.zoos[`f_${i}`] = kept(JSON.stringify({ species: settings, runs: [] }), i);
    const a = open(disk, A);
    Object.assign(a.zoo.data(), { species: settings, runs: runs(200) });
    await a.zoo.save();
    const back = open(disk, A).zoo.data();
    assert.equal(back.species, settings);
    assert.ok(back.runs.length > 50 && back.runs[back.runs.length - 1].moves, `${back.runs.length} runs`);
});

test('no history left to drop: the copy of the damaged text goes, with a line in the log; a slot full of settings is refused', async () => {
    const disk = { slot: { zoos: {}, damaged: { key: B, text: 'z'.repeat(100000) } } };
    for (let i = 0; i < 5; i++) disk.slot.zoos[`f_${i}`] = kept(JSON.stringify({ species: 'x'.repeat(30000), runs: [] }), i);
    const a = open(disk, A);
    Object.assign(a.zoo.data(), { species: 'x'.repeat(30000), runs: runs(8) });
    await a.zoo.save();
    assert.equal(disk.slot.damaged, undefined);
    assert.ok(a.zoo.data().runs.length === 8 && a.zoo.data().runs[0].moves, 'the copy\'s room was enough: no run is cut');
    assert.match(a.reports.join(), new RegExp(`warn zoo data: no room for the copy of ${B}'s text`));
    a.zoo.data().species = 'x'.repeat(130000);
    await assert.rejects(a.zoo.save(), /over budget/);
    assert.equal(JSON.parse(disk.slot.zoos[A].text).species.length, 30000);
    assert.ok(Object.keys(disk.slot.zoos).length === 6, 'every zoo is still there');
});

test('the registration asks BEAST for the same budget', () => {
    const lua = readFileSync(new URL('../pack/ZooBreedingMaster/Main/database.zoobreedingmasterluadatabase.lua', import.meta.url), 'utf8');
    assert.equal(Number(lua.match(/store = \{ budget = (\d+)/)[1]), BUDGET);
});

test('park.js: asks Lua by event, takes its answer, and logs the zoo\'s data once', () => {
    const disk = { slot: { zoos: { [A]: kept('{"x":1}') } } };
    const store = fakeStore(disk);
    const handlers = {};
    const sent = [];
    const reports = [];
    const { zoo } = install({ engine: { on: (n, fn) => { handlers[n] = fn; }, trigger: (n, v) => sent.push([n, v]) }, store,
        document: fakeDocument(), page: { body: node(), onShow() {}, onHide() {}, isShown: () => false }, settings: null, addButton() {}, subscribe() {},
        loc: { exists: () => false, translate: s => s }, seasons: () => [], setTimeout: () => 1, clearTimeout: () => {}, now: () => 1, report: (...a) => reports.push(a) });
    assert.deepEqual(sent, [['ZBM_ZooAsk', 'key'], ['ZBM_SendHello', '']]);
    store.load();
    handlers.ZBM_Zoo({ key: A });
    assert.equal(zoo.data().x, 1);
    assert.equal(reports.length, 1);
    assert.match(reports[0].join(' '), new RegExp(`^ZooBreedingMaster info zoo data: ${A}, 9 characters, room for 872\\d\\d of run history$`));
});

const STORECORE = 'packs/BEAST/UI/UIGameface/js/beast/storecore.js';
const BEAST = beast([STORECORE], 'skipped: 0 of 1 compared (set BEAST to a BEAST checkout)');
test('through BEAST\'s own page store: two zoos come back the same, and a full slot is within BEAST\'s budget', { skip: BEAST.skip }, async () => {
    assert.ok(BEAST.ok, BEAST.why);
    const { createStores, parse, serialise } = await import(pathToFileURL(path.join(BEAST.root, STORECORE)).href);
    let text = '{}';   // what BEAST's Lua holds
    async function beastPage(key) {
        const stores = createStores({
            trigger(line) {
                const [, mod, id, t] = line.match(/^([^\t]*)\t(\d+)\t(.*)$/s);
                text = t;
                stores.onPush({ mod, id: Number(id), ok: true, ready: true, text });
            },
            setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: id => clearTimeout(id), report: (...a) => assert.fail(a.join(' ')) });
        const zoo = createZooStore({ store: stores.handle('ZooBreedingMaster'), ask: () => {}, setTimeout: () => 1, clearTimeout: () => {}, now: () => (clock += 1000), report: (...a) => assert.fail(a.join(' ')) });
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
    b.data().x = 'ok';
    await b.save();
    const before = JSON.parse(JSON.stringify(a.data()));
    assert.deepEqual((await beastPage(A)).data(), before);
    assert.deepEqual((await beastPage(B)).data(), { runs: [run(3)], x: 'ok' });
    // a full slot, as BEAST counts it
    for (let i = 0; i < 12; i++) {
        const z = await beastPage(`f_hub_full${i}`);
        z.data().runs = runs(200, i % 2 ? 'Zuri' : 'Шура');
        await z.save();
    }
    const size = serialise(parse(text)).length;
    assert.ok(size <= BUDGET && size > BUDGET * 0.95, `${size} of ${BUDGET}`);
});
