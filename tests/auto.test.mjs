// Auto (release 1 plan Z6; spec 4.1, 4.2, 4.5, 7.7): whose turn it is, Run now, what a plan needs of the herd, the next date,
// Stop, off, the zoo closing. On a stand-in herd, plans given by hand, the real runner (runner.js) and settings, and a
// hand-driven clock. The whole page with the real planner: page.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./gameface-loader.mjs', import.meta.url);
const load = name => import(new URL(`../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/${name}`, import.meta.url));
const { AWAY_MOST, HERD_MS, RETRY_MS, SETTLE_MS, TICK_MS, createAuto } = await load('auto.js');
const { AGAIN_MS, TRIES, createRunner } = await load('runner.js');
const { createSettings } = await load('settings.js');

const PAUSE = 1500, NOW = 852.5;
const animal = (id, species, hab, over = {}) => Object.assign({ id, guid: `g${id}`, name: id.toUpperCase(), species, hab, lt: 'habitat', sex: 0, alive: true }, over);
const modelOf = list => ({ animals: new Map(list.map(a => [a.id, Object.assign({}, a)])), habitats: new Map(['1', '2', '3', '4'].map(h => [h, { id: h, name: `Habitat ${h}` }])) });

// a zoo with these species on Auto (their next dates); moves: species -> the moves of its next plan
function zoo(next, list, moves = {}) {
    const data = { auto: undefined, runs: [] };
    const settings = createSettings(data, 't');
    for (const [sp, at] of Object.entries(next)) {
        settings.set(sp, 'on', true);
        settings.ledger.sp[sp].next = at;
    }
    let now = 1e6, id = 0, seq = 1, model = modelOf(list), month = NOW, job = null, held = null;
    const timers = new Map(), log = [], watchers = new Set();
    const z = { data, settings, log, moves, list, stale: null, saves: 0, refreshed: 0, dates: 0, reports: [], gate: null };
    const planner = {
        months: () => month,
        askZoo: async () => { z.dates += 1; },
        job: () => job,
        stop() { if (job) job.stop = true; },
        async plan(species, kind) {
            log.push(`plan ${species} ${kind}`);
            job = { species, kind, stop: false };
            const mine = job;
            if (z.gate) await z.gate;
            job = null;
            if (mine.stop) return { why: 'stopped' };
            const m = z.moves[species];
            if (m === 'throws') throw new Error('broken');
            if (typeof m === 'string') return { why: m };
            const todo = (m || []).map(([aid, to, wait]) => Object.assign({ id: aid, guid: `g${aid}`, to }, wait ? { wait: Object.assign({ id: aid, to, from: '1', hab: to }, wait) } : {}));
            return { run: { species, kind, at: month, start: now, end: null, ended: null, held: [], notes: [], moves: todo.map(t => ({ id: t.id, guid: t.guid, name: t.id.toUpperCase(), to: t.to, why: 'breeding programme', state: 'planned' })) }, todo };
        },
    };
    const herd = { model: () => model, seq: () => seq, of: sp => (list.some(a => a.species === sp) ? { species: sp } : null) };
    const shared = { planner, herd, runs: () => data.runs, save: () => { z.saves += 1; }, settings: () => settings, stale: () => z.stale,
        watch: fn => { watchers.add(fn); return () => watchers.delete(fn); }, refresh: () => { z.refreshed += 1; }, changed() {}, now: () => now,
        setTimeout: (fn, ms) => { id += 1; timers.set(id, [fn, now + ms, ms]); return id; }, clearTimeout: i => timers.delete(i), report: (...a) => z.reports.push(a.join(' ')) };
    const runner = createRunner(Object.assign({}, shared, { months: () => month, pinned: () => false, unticked: () => false, moved() {}, pauseMs: () => PAUSE,
        move: todo => { log.push(`${todo.id}>${todo.to}`); if (z.silent) return Promise.resolve({ moved: false, why: 'wait', again: true }); if (z.slow) return new Promise(r => { z.slow.push(() => r({ moved: true, why: '' })); }); const a = list.find(x => x.id === todo.id); a.hab = todo.to; return Promise.resolve({ moved: true, why: '' }); } }));
    const auto = createAuto(Object.assign({}, shared, { runner }));
    const settle = () => new Promise(r => setTimeout(r, 0));
    return Object.assign(z, { auto, runner, planner,
        // time goes by, its timers with it
        async pass(ms) {
            const end = now + ms;
            for (let n = 0; n < 500; n++) {
                await settle();
                const due = [...timers].filter(([, t]) => t[1] <= end).sort((a, b) => a[1][1] - b[1][1])[0];
                if (!due) break;
                timers.delete(due[0]);
                now = Math.max(now, due[1][1]);
                due[1][0]();
            }
            now = end;
            await settle();
        },
        // a fresh herd for whoever watches
        async herd() { seq += 1; model = modelOf(list); for (const fn of [...watchers]) fn(); await settle(); },
        month(m) { month = m; }, watched: () => watchers.size, timers: () => timers.size, next: sp => settings.ledger.sp[sp].next, settle });
}
const two = () => [animal('l', 'Lion', '1'), animal('z', 'Zebra', '3')];

test('no species on Auto: it asks nothing, watches nothing, no timer', async () => {
    const z = zoo({}, two());
    z.auto.open();
    await z.pass(SETTLE_MS * 3);
    assert.deepEqual([z.log, z.dates, z.watched(), z.timers(), z.auto.due()], [[], 0, 0, 0, []]);
});

test('the schedule: a minute after the zoo loads, the first whose date has come, one species at a time, each from a fresh herd', async () => {
    const z = zoo({ Lion: 850, Zebra: 849, Gnu: NOW + 1 }, two().concat(animal('g', 'Gnu', '4')), { Lion: [['l', '2']], Zebra: [['z', '4']] });
    z.auto.open();
    await z.pass(SETTLE_MS - 1);
    assert.deepEqual([z.log, z.watched(), z.auto.due()], [[], 0, []], 'the zoo has just loaded');
    await z.pass(TICK_MS);
    assert.deepEqual([z.log, z.watched(), z.auto.due(), z.auto.stateOf('Lion')], [[], 1, ['Zebra', 'Lion'], { due: true }], 'it waits for a herd');
    await z.herd();
    assert.deepEqual(z.log, ['plan Zebra auto', 'z>4'], 'planned and moved, nothing asked');
    assert.deepEqual([z.data.runs.length, z.data.runs[0].kind, z.data.runs[0].ended], [1, 'auto', 'done']);
    assert.equal(z.next('Zebra'), NOW + 3, 'the next date: from the run\'s end, as often as the species is set to');
    // the next one waits until the herd shows the last one's moves: two reads after them
    await z.pass(PAUSE);
    await z.herd();
    assert.equal(z.log.length, 2);
    assert.ok(z.refreshed > 0);
    await z.herd();
    assert.deepEqual(z.log.slice(2), ['plan Lion auto', 'l>2']);
    await z.pass(TICK_MS);
    assert.deepEqual([z.auto.due(), z.watched(), z.auto.stateOf('Gnu')], [[], 0, null], 'nothing is due: the herd is no longer read');
    z.month(NOW + 1);
    await z.pass(TICK_MS);
    await z.herd();
    await z.herd();
    assert.deepEqual(z.log.slice(4), ['plan Gnu auto']);
});

test('nothing to move: one line in the history, and the next date', async () => {
    const z = zoo({ Lion: 0 }, two());
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    assert.deepEqual([z.data.runs.map(r => [r.species, r.kind, r.ended, r.why]), z.next('Lion'), z.saves], [[['Lion', 'auto', 'nothing', 'the herd is as the plan wants it']], NOW + 3, 1]);
});

test('Run now: at once, ahead of the schedule, and the next date counts from it', async () => {
    const z = zoo({ Lion: NOW + 2, Zebra: 0 }, two(), { Lion: [['l', '2']] });
    z.auto.open();
    z.auto.now('Lion');
    z.auto.now('Lion');
    assert.deepEqual([z.auto.wanted('Lion'), z.auto.wanted('Zebra')], [true, false]);
    z.auto.now('Lion');
    await z.settle();
    assert.deepEqual([z.dates, z.timers()], [1, 1], 'one round of asks, however often it is pressed');
    await z.herd();
    assert.deepEqual([z.log, z.data.runs[0].kind, z.next('Lion'), z.auto.wanted('Lion')], [['plan Lion now', 'l>2'], 'now', NOW + 3, false], 'not held up by the minute after a load');
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    await z.herd();
    assert.deepEqual(z.log.slice(2), ['plan Zebra auto']);
    // pressed for one whose date has come: in turn once, first; with nothing to move it is over as well
    z.moves.Lion = [];
    await z.pass(HERD_MS);
    z.month(NOW + 4);
    await z.pass(TICK_MS);
    z.auto.now('Zebra');
    z.auto.now('Lion');
    assert.deepEqual(z.auto.due(), ['Zebra', 'Lion']);
    for (let i = 0; i < 3; i++) await z.herd();
    assert.deepEqual([z.log.slice(3), z.auto.wanted('Zebra'), z.auto.wanted('Lion'), z.auto.due()], [['plan Zebra now', 'plan Lion now'], false, false, []]);
});

test('what the ledger holds of moves over a year ago goes with each run', async () => {
    const z = zoo({ Lion: 0 }, two());
    z.settings.ledger.hist = { gl: [['Habitat 2', '', NOW / 12 - 0.5]], gz: [['Habitat 2', '', NOW / 12 - 1.5]] };
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    assert.deepEqual(Object.keys(z.settings.ledger.hist), ['gl']);
});

test('Thin out now: first in turn, at once, and the schedule stays; cut off, it isn\'t due again', async () => {
    const z = zoo({ Lion: NOW + 2, Zebra: 0 }, two(), { Lion: [['l', 'trade']] });
    z.auto.open();
    z.auto.now('Lion', 'thin');
    z.auto.now('Lion');
    assert.deepEqual([z.auto.wanted('Lion'), z.next('Lion')], [true, NOW + 2], 'one ask a species: the first');
    await z.settle();
    await z.herd();
    assert.deepEqual([z.log, z.data.runs[0].kind, z.data.runs[0].ended, z.next('Lion'), z.auto.wanted('Lion')], [['plan Lion thin', 'l>trade'], 'thin', 'done', NOW + 2, false]);
    // nothing to send away: one line, the same
    z.moves.Lion = [];
    await z.pass(HERD_MS);
    z.auto.now('Lion', 'thin');
    for (let i = 0; i < 2; i++) await z.herd();
    const last = z.data.runs.filter(r => r.species === 'Lion').pop();
    assert.deepEqual([last.kind, last.ended, z.next('Lion'), z.auto.wanted('Lion')], ['thin', 'nothing', NOW + 2, false]);
    // the zoo closes under it
    const c = zoo({ Lion: NOW + 2 }, two(), { Lion: [['l', 'trade']] });
    c.slow = [];
    c.auto.open();
    c.auto.now('Lion', 'thin');
    await c.settle();
    await c.herd();
    c.auto.close();
    c.runner.close();
    assert.deepEqual([c.data.runs[0].ended, c.next('Lion')], ['stopped', NOW + 2]);
});

test('Thin out now whose plan fails is tried again after ten minutes, and can be pressed again before', async () => {
    const z = zoo({ Lion: NOW + 2 }, two(), { Lion: 'no answer' });
    z.auto.open();
    z.auto.now('Lion', 'thin');
    await z.settle();
    await z.herd();
    assert.deepEqual([z.log, z.auto.wanted('Lion'), z.auto.stateOf('Lion'), z.next('Lion')], [['plan Lion thin'], false, null, NOW + 2]);
    z.moves.Lion = [['l', 'trade']];
    await z.pass(RETRY_MS + TICK_MS);
    await z.herd();
    assert.deepEqual([z.log.slice(1), z.data.runs[0].kind, z.auto.wanted('Lion')], [['plan Lion thin', 'l>trade'], 'thin', false]);
    // Run now pressed meanwhile takes its place
    const r = zoo({ Lion: NOW + 2 }, two(), { Lion: 'no answer' });
    r.auto.open();
    r.auto.now('Lion', 'thin');
    await r.settle();
    await r.herd();
    r.moves.Lion = [];
    r.auto.now('Lion');
    assert.equal(r.next('Lion'), 0);
    await r.pass(HERD_MS);
    await r.herd();
    await r.herd();
    assert.deepEqual(r.log, ['plan Lion thin', 'plan Lion now']);
});

test('hands off stays with an animal that is out of the zoo when a run ends: in storage, say', async () => {
    const z = zoo({ Lion: 0 }, two());
    z.settings.ledger.pins = { gl: 1, stored: 1 };
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    assert.deepEqual([z.next('Lion'), z.settings.ledger.pins], [NOW + 3, { gl: 1, stored: 1 }]);
});

test('the year\'s hold stays with an animal that is out of the zoo: a plan may count it from storage', async () => {
    const z = zoo({ Lion: 0 }, two());
    const years = NOW / 12;
    z.settings.ledger.hist = { gone: [['Habitat 3', '', years - 2], ['Habitat 3', '', years - 0.5]], old: [['Habitat 3', '', years - 1.2]], gl: [['Habitat 3', '', years - 0.5]] };
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    const { hist } = z.settings.ledger;
    assert.deepEqual([Object.keys(hist).sort(), hist.gone.length], [['gl', 'gone'], 1], 'for a year, no longer');
});

test('an animal Auto sent away stays sent away when it is in storage: the last ones are kept in mind', async () => {
    const z = zoo({ Lion: 0 }, two());
    z.settings.ledger.leave = Object.assign(Object.fromEntries(Array.from({ length: AWAY_MOST + 5 }, (_, i) => [`s${i}`, 1])), { gl: 1 });
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    const { leave } = z.settings.ledger;
    assert.deepEqual([Object.keys(leave).length, leave.s4, leave.s5, leave[`s${AWAY_MOST + 4}`], leave.gl], [AWAY_MOST + 1, undefined, 1, 1, 1]);
});

test('an older save loaded: a next run further off than one Run every is due, and what was moved after that date isn\'t held', async () => {
    // saved a year and more later: the lions' next run, and holds from then
    const z = zoo({ Lion: NOW + 15, Zebra: NOW + 2 }, two(), { Lion: [['l', '2']] });
    const at = months => Math.round(months / 12 * 1000) / 1000;
    Object.assign(z.settings.ledger, {
        hist: { gl: [['Habitat 3', '', at(NOW - 5)], ['Habitat 2', '', at(NOW + 8)]], gz: [['Habitat 4', '', at(NOW + 1)]], gk: [['Habitat 4', '', at(NOW)]] },
        leave: { gz: 1, gk: 1 },
    });
    z.list.push(animal('k', 'Zebra', '3'));
    z.auto.open();
    await z.settle();
    assert.deepEqual([z.next('Lion'), z.next('Zebra')], [0, NOW + 2], 'the zebras\' is within their three months: it stands');
    assert.deepEqual([z.settings.ledger.hist, z.settings.ledger.leave], [{ gl: [['Habitat 3', '', at(NOW - 5)]], gk: [['Habitat 4', '', at(NOW)]] }, { gk: 1 }]);
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    assert.deepEqual([z.log, z.next('Lion')], [['plan Lion auto', 'l>2'], NOW + 3]);
    // only as the zoo loads: after that dates come from runs
    z.settings.ledger.hist.gz = [['Habitat 4', '', at(NOW + 1)]];
    await z.pass(TICK_MS * 2);
    assert.ok(z.settings.ledger.hist.gz);
});

test('a species with an animal on the move keeps its turn and lets the next one go first', async () => {
    const z = zoo({ Lion: 0, Zebra: 1 }, two());
    z.list[0].moving = true;
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    assert.deepEqual([z.log, z.auto.stateOf('Lion'), z.auto.due()], [['plan Zebra auto'], { held: 'L' }, ['Lion']]);
    z.list[0].moving = false;
    const asked = z.refreshed;
    await z.pass(HERD_MS + TICK_MS);
    assert.ok(z.refreshed > asked, 'the herd is asked for again');
    await z.herd();
    assert.deepEqual(z.log.slice(1), ['plan Lion auto']);
});

test('the player\'s runs go first: Auto plans nothing while one has moves to make or a plan is being made', async () => {
    const z = zoo({ Zebra: 0 }, two());
    const { run, todo } = await z.planner.plan('Lion', 'manual');
    run.moves.push({ id: 'l', state: 'planned' }, { id: 'l', state: 'planned' });
    todo.push({ id: 'l', to: '2' }, { id: 'l', to: '1' });
    z.log.length = 0;
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    z.runner.start({ run, todo, check: () => null });
    await z.herd();
    assert.deepEqual([z.log, z.runner.busy()], [['l>2'], true]);
    await z.pass(PAUSE);
    assert.deepEqual([z.runner.busy(), z.runner.behind()], [false, true]);
    await z.herd();
    await z.herd();
    await z.pass(TICK_MS);
    assert.deepEqual(z.log, ['l>2', 'l>1', 'plan Zebra auto']);
    assert.equal(z.next('Zebra'), NOW + 3);
});

test('while the player\'s plan is being made Auto waits, and goes on after it', async () => {
    const z = zoo({ Zebra: 0 }, two());
    let go;
    z.gate = new Promise(r => { go = r; });
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    const mine = z.planner.plan('Lion', 'manual');
    await z.herd();
    assert.deepEqual(z.log, ['plan Lion manual']);
    go();
    await mine;
    await z.pass(TICK_MS);
    assert.deepEqual(z.log.slice(1), ['plan Zebra auto']);
});

test('a run that only waits for animals lets the next species go; its own next date comes with its end', async () => {
    const z = zoo({ Lion: 0, Zebra: 1 }, two().concat(animal('m', 'Lion', '2')), { Lion: [['l', '4'], ['m', '1', { after: ['l'], names: ['L'], from: '2' }]] });
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    z.list[0].hab = '1';
    z.list[0].moving = true;                   // the keeper hasn't come yet
    await z.pass(PAUSE);
    await z.herd();
    await z.herd();
    await z.pass(TICK_MS);
    assert.deepEqual(z.log, ['plan Lion auto', 'l>4', 'plan Zebra auto']);
    assert.deepEqual([z.next('Lion'), z.auto.due()], [0, []], 'still going, so not due');
    Object.assign(z.list[0], { hab: '4', moving: false });
    await z.herd();
    await z.pass(TICK_MS);
    await z.herd();
    assert.deepEqual([z.log.slice(3), z.next('Lion')], [['m>1'], NOW + 3]);
});

test('Stop ends that run only: the species stays on Auto, with its next date; Stop while it is planned does the same', async () => {
    const z = zoo({ Lion: 0 }, two(), { Lion: [['l', '2'], ['l', '3']] });
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    z.runner.stop(z.runner.going()[0]);
    assert.deepEqual([z.data.runs[0].ended, z.next('Lion'), z.settings.of('Lion').on], ['stopped', NOW + 3, true]);
    const p = zoo({ Lion: 0 }, two(), { Lion: [['l', '2']] });
    let go;
    p.gate = new Promise(r => { go = r; });
    p.auto.open();
    await p.pass(SETTLE_MS + TICK_MS);
    await p.herd();
    assert.deepEqual([p.auto.stateOf('Lion'), p.auto.wanted('Lion'), p.auto.due()], [{ planning: true }, true, []]);
    p.planner.stop();
    go();
    await p.settle();
    assert.deepEqual([p.log, p.data.runs, p.next('Lion')], [['plan Lion auto'], [], NOW + 3]);
});

test('turned off: its run ends after the move in hand, a plan being made is dropped; turned on, a run at once', async () => {
    const z = zoo({ Lion: 0 }, two(), { Lion: [['l', '2'], ['l', '3']] });
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    z.settings.set('Lion', 'on', false);
    z.auto.turned('Lion');
    await z.pass(PAUSE);
    assert.deepEqual([z.log, z.data.runs[0].ended], [['plan Lion auto', 'l>2'], 'stopped']);
    await z.pass(TICK_MS);
    assert.deepEqual([z.timers(), z.watched(), z.auto.stateOf('Lion')], [0, 0, null]);
    z.settings.set('Lion', 'on', true);
    z.auto.turned('Lion');
    await z.settle();
    await z.herd();
    await z.herd();
    assert.deepEqual(z.log.slice(2), ['plan Lion auto', 'l>2']);
    const p = zoo({ Lion: 0 }, two(), { Lion: [['l', '2']] });
    let go;
    p.gate = new Promise(r => { go = r; });
    p.auto.open();
    await p.pass(SETTLE_MS + TICK_MS);
    await p.herd();
    p.settings.set('Lion', 'on', false);
    p.auto.turned('Lion');
    go();
    await p.settle();
    assert.deepEqual([p.log, p.data.runs, p.auto.wanted('Lion')], [['plan Lion auto'], [], false]);
    // Run now pressed, then off before its turn; nothing to move, but off by the time that is known: neither is told of
    const q = zoo({ Lion: NOW + 1, Zebra: 0 }, two());
    q.gate = new Promise(r => { go = r; });
    q.auto.open();
    await q.pass(SETTLE_MS + TICK_MS);
    await q.herd();
    q.auto.now('Lion');
    for (const sp of ['Lion', 'Zebra']) {
        q.settings.set(sp, 'on', false);
        q.auto.turned(sp);
    }
    go();
    await q.pass(TICK_MS);
    assert.deepEqual([q.log, q.data.runs, q.auto.due()], [['plan Zebra auto'], [], []]);
});

test('the zoo changed while it was planned: nothing is moved, and it is planned again', async () => {
    const z = zoo({ Lion: 0 }, two(), { Lion: [['l', '2']] });
    z.stale = 'L has moved';
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    assert.deepEqual([z.log, z.data.runs, z.auto.wanted('Lion'), z.next('Lion')], [['plan Lion auto'], [], false, 0]);
    z.stale = null;
    await z.herd();
    assert.equal(z.log.length, 1, 'not at once: what is changing may go on');
    await z.pass(HERD_MS + TICK_MS);
    await z.herd();
    assert.deepEqual(z.log.slice(1), ['plan Lion auto', 'l>2']);
});

test('a plan that fails, and a species with no animals here: looked at again after ten minutes, the others go on', async () => {
    for (const bad of ['no answer', 'throws']) {
        const z = zoo({ Gnu: 0, Lion: 1, Zebra: 2 }, two(), { Lion: bad });
        z.auto.open();
        await z.pass(SETTLE_MS + TICK_MS);
        await z.herd();
        assert.deepEqual([z.log, z.data.runs.map(r => r.species), z.next('Lion')], [['plan Lion auto', 'plan Zebra auto'], ['Zebra'], 1]);
        assert.ok(z.reports.some(r => /warn Lion: Auto: /.test(r)));
        await z.pass(TICK_MS);
        assert.deepEqual([z.auto.due(), z.watched()], [[], 0]);
        await z.pass(RETRY_MS);
        await z.herd();
        assert.deepEqual(z.log.slice(2), ['plan Lion auto']);
        // the player doesn't wait for it: Run now, as often as it fails, or Auto off and on
        for (const n of [3, 4]) {
            z.auto.now('Lion');
            await z.herd();
            assert.deepEqual([z.log.slice(n), z.auto.wanted('Lion')], [['plan Lion now'], false]);
        }
        z.settings.set('Lion', 'on', false);
        z.auto.turned('Lion');
        z.settings.set('Lion', 'on', true);
        z.moves.Lion = [];
        z.auto.turned('Lion');
        await z.settle();
        await z.herd();
        assert.deepEqual([z.log.slice(5), z.next('Lion')], [['plan Lion auto'], NOW + 3]);
    }
});

test('the zoo closes mid-run: the run ends without a next date, so the species is due when it is back', async () => {
    const z = zoo({ Lion: 5 }, two(), { Lion: [['l', '2'], ['l', '3']] });
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    z.auto.close();
    z.runner.close();
    assert.deepEqual([z.data.runs[0].ended, z.next('Lion'), z.watched()], ['stopped', 5, 0]);
    await z.pass(HERD_MS * 4);
    assert.equal(z.log.length, 2);
    // a Run now long before its date is due again as well
    const r = zoo({ Lion: NOW + 5 }, two(), { Lion: [['l', '2'], ['l', '3']] });
    r.auto.open();
    r.auto.now('Lion');
    await r.settle();
    await r.herd();
    assert.equal(r.log.length, 2);
    r.auto.close();
    r.runner.close();
    assert.deepEqual([r.data.runs[0].ended, r.next('Lion') <= NOW], ['stopped', true]);
    // while a plan is being made: what comes of it is dropped
    const p = zoo({ Lion: 5 }, two(), { Lion: [['l', '2']] });
    let go;
    p.gate = new Promise(r => { go = r; });
    p.auto.open();
    await p.pass(SETTLE_MS + TICK_MS);
    await p.herd();
    p.auto.close();
    go();
    await p.settle();
    assert.deepEqual([p.log, p.data.runs, p.next('Lion')], [['plan Lion auto'], [], 5]);
});

test('the game gives no answer for ten minutes: the run is cut off, and the species is due again', async () => {
    const z = zoo({ Lion: 0 }, two(), { Lion: [['l', '2'], ['l', '3']] });
    z.silent = true;
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    await z.pass(AGAIN_MS * TRIES);
    assert.deepEqual([z.data.runs[0].ended, z.log.length, z.next('Lion'), z.auto.due()], ['stopped', 1 + TRIES, 0, ['Lion']]);
    z.silent = false;
    await z.pass(TICK_MS);
    await z.herd();
    assert.deepEqual(z.log.slice(1 + TRIES), ['plan Lion auto', 'l>2']);
});

test('off and quickly on again: a run at once, though the old plan or the move in hand ends only then', async () => {
    const flick = z => {
        for (const on of [false, true]) {
            z.settings.set('Lion', 'on', on);
            z.auto.turned('Lion');
        }
    };
    // while a move is with the game
    const z = zoo({ Lion: 0 }, two(), { Lion: [['l', '2'], ['l', '3']] });
    z.slow = [];
    z.auto.open();
    await z.pass(SETTLE_MS + TICK_MS);
    await z.herd();
    flick(z);
    z.slow.shift()();
    await z.settle();
    assert.deepEqual([z.data.runs[0].ended, z.next('Lion'), z.auto.due()], ['stopped', 0, ['Lion']]);
    await z.pass(PAUSE);
    await z.herd();
    await z.herd();
    assert.deepEqual(z.log.slice(2), ['plan Lion auto', 'l>2']);
    // while it is planned: that plan isn't moved, whatever it says, and the next one is made at once
    for (const moves of [[['l', '2']], []]) {
        const p = zoo({ Lion: 0 }, two(), { Lion: moves });
        let go;
        p.gate = new Promise(r => { go = r; });
        p.auto.open();
        await p.pass(SETTLE_MS + TICK_MS);
        await p.herd();
        flick(p);
        p.gate = null;
        go();
        await p.settle();
        assert.deepEqual(p.log, ['plan Lion auto', 'plan Lion auto'].concat(moves.map(([a, to]) => `${a}>${to}`)));
        assert.equal(p.data.runs.length, 1);
    }
});

test('off while its run waits for the pause after the last move: nothing is moved; on again, it is planned anew at once', async () => {
    for (const again of [false, true]) {
        const z = zoo({ Zebra: 0 }, two(), { Zebra: [['z', '4']] });
        const { run, todo } = await z.planner.plan('Lion', 'manual');
        run.moves.push({ id: 'l', state: 'planned' });
        todo.push({ id: 'l', to: '2' });
        z.auto.open();
        await z.pass(SETTLE_MS + TICK_MS);
        z.runner.start({ run, todo, check: () => null });
        await z.settle();
        await z.herd();
        await z.herd();
        assert.deepEqual([z.log.slice(1), z.runner.busy()], [['l>2', 'plan Zebra auto'], true], 'planned, its first move held back by the pause');
        for (const on of again ? [false, true] : [false]) {
            z.settings.set('Zebra', 'on', on);
            z.auto.turned('Zebra');
        }
        await z.pass(PAUSE);
        await z.herd();
        await z.settle();
        assert.deepEqual([z.log.slice(3), z.data.runs.length], again ? [['plan Zebra auto', 'z>4'], 2] : [[], 1]);
    }
});
