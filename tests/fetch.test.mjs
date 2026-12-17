// Animals from storage (release 1 plan Z8): the zoo page's ask (fetch.js) and the hub page's part of the visit (hub.js).
// The Lua between them is tests/lua/test_fetch.lua.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFetch, SILENT_MS } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/fetch.js';
import { createVisit, GIVE_UP_MS, STEADY_MS } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/hub.js';
import { fakeDocument, node } from './helpers/dom.mjs';

function clock() {
    const timers = new Map();
    let id = 0;
    return {
        setTimeout: (fn, ms) => { id += 1; timers.set(id, [fn, ms]); return id; },
        clearTimeout: i => timers.delete(i),
        tick(ms) { for (const [i, [fn, at]] of [...timers]) if (at === ms) { timers.delete(i); fn(); } },
        size: () => timers.size,
    };
}

test('the ask: one at a time, its answer by GUID, silence ends it', async () => {
    const t = clock(), sent = [];
    const f = createFetch({ trigger: (n, v) => sent.push([n, v]), setTimeout: t.setTimeout, clearTimeout: t.clearTimeout });
    const one = f.bring([{ guid: 'a', species: 'Lion' }, { guid: 'b', species: 'Wild_Dog' }], true);
    assert.deepEqual(sent, [['ZBM_Fetch', 'f1\t1\tLion:a,Wild_Dog:b']]);
    assert.equal(f.busy(), true);
    assert.deepEqual(await f.bring([{ guid: 'c', species: 'Lion' }]), { here: new Map(), why: 'busy', again: true, paused: false });
    f.onAnswer('f9', 'a=1', '');
    assert.equal(f.busy(), true, 'another ask\'s answer');
    f.onAnswer('f1', 'a=7,b=8', '');
    assert.deepEqual(await one, { here: new Map([['a', '7'], ['b', '8']]), why: '', again: false, paused: false });
    const two = f.bring([{ guid: 'c', species: 'Lion' }]);
    f.onAnswer('f2', '', 'paused');
    assert.deepEqual(await two, { here: new Map(), why: 'paused', again: true, paused: true });
    const three = f.bring([{ guid: 'c', species: 'Lion' }]);
    f.onAnswer('f3', '', 'No longer in storage');
    assert.deepEqual([(await three).again, f.busy(), t.size()], [false, false, 0]);
    const four = f.bring([{ guid: 'c', species: 'Lion' }]);
    t.tick(SILENT_MS);
    assert.deepEqual([(await four).why, f.busy()], ['No answer from the game', false]);
    f.onAnswer('f4', 'c=1', '');        // too late: nobody waits
});

const row = (slot, over = {}) => ({ context: ['hubAnimalsData', 'animalStorageData', 'list', slot], values: Object.assign({ isShoal: false, isMoving: false, auctionTimerSeconds: 0 }, over) });
function hub() {
    const t = clock(), on = {}, sent = [], reports = [], body = node();
    let list = { rows: [], complete: false }, heard = null;
    const v = createVisit({
        document: fakeDocument(), body, engine: { on: (n, fn) => { on[n] = fn; }, trigger: (n, x) => sent.push([n, x]) },
        subscribe: (fields, fn) => { heard = fn; return () => { heard = null; }; }, rows: () => list,
        species: id => ({ Lion: 'Lion', Wild_Dog: 'African Wild Dog' }[id] || id), setTimeout: t.setTimeout, clearTimeout: t.clearTimeout, report: (...a) => reports.push(a.join(' ')),
    });
    return { v, t, on, sent, body, reports, heard: () => heard, list(rows, complete = true) { list = { rows, complete }; if (heard) heard({ complete }); } };
}

test('the visit: the card with each species, the rows told once the list has stood still, the card gone at its end', () => {
    const h = hub();
    assert.deepEqual(h.sent, [['ZBM_VisitHello', '']]);
    h.on.ZBM_Visit('f1', 'Wild_Dog=2,Lion=1');
    assert.equal(h.body.text(), 'Zoo Breeding Master From storage African Wild Dog 2 Lion 1');
    h.list([], false);
    h.list([row('animal_0'), row('animal_1', { isMoving: true }), row('animal_2', { isShoal: true }), row('animal_3', { auctionTimerSeconds: 60 }), row('animal_4', { auctionTimerSeconds: undefined })]);
    assert.equal(h.sent.length, 1, 'not at once');
    h.list([], false);
    h.t.tick(STEADY_MS);
    assert.equal(h.sent.length, 1, 'the list changed again meanwhile');
    h.list([row('animal_0'), row('animal_1', { isMoving: true }), row('animal_2', { isShoal: true }), row('animal_3', { auctionTimerSeconds: 60 }), row('animal_4', { auctionTimerSeconds: undefined })]);
    h.t.tick(STEADY_MS);
    assert.deepEqual(h.sent[1], ['ZBM_VisitRows', 'f1\tanimal_0,animal_4'], 'not one on its way, a shoal, or one listed');
    h.on.ZBM_VisitEnd('f9');
    assert.equal(h.v.visiting(), true);
    h.on.ZBM_VisitEnd('f1');
    assert.deepEqual([h.v.visiting(), h.body.children.length, h.heard(), h.t.size()], [false, 0, null, 0], 'nothing is left');
});

test('the visit: a list that is still being built is not told', () => {
    const h = hub();
    h.list([row('animal_0')], false);
    h.on.ZBM_Visit('f1', 'Lion=2');
    h.t.tick(STEADY_MS);
    h.list([row('animal_0'), row('animal_1')], false);
    h.t.tick(STEADY_MS);
    assert.equal(h.sent.length, 1, 'half of it, however long it stands still');
    h.list([row('animal_0'), row('animal_1'), row('animal_2')]);
    h.t.tick(STEADY_MS);
    assert.deepEqual(h.sent[1], ['ZBM_VisitRows', 'f1\tanimal_0,animal_1,animal_2']);
});

test('the visit: an empty list is one still to come, also the one BEAST calls complete after 3 s', () => {
    const h = hub();
    h.list([]);
    h.on.ZBM_Visit('f1', 'Lion=1');
    h.t.tick(STEADY_MS);
    h.list([]);
    h.t.tick(STEADY_MS);
    assert.equal(h.sent.length, 1, 'nothing is told of it');
    h.list([row('animal_3')]);
    h.t.tick(STEADY_MS);
    assert.deepEqual(h.sent[1], ['ZBM_VisitRows', 'f1\tanimal_3']);
});

test('the visit: a list that is there already, many species as one line, no list at all', () => {
    const h = hub();
    h.list([row('animal_7')]);
    h.on.ZBM_Visit('f1', 'A=1,B=2,C=3,D=4,E=5,F=6,G=7');
    assert.equal(h.body.text(), 'Zoo Breeding Master From storage 7 species 28');
    h.t.tick(STEADY_MS);
    assert.deepEqual(h.sent[1], ['ZBM_VisitRows', 'f1\tanimal_7']);
    h.on.ZBM_Visit('f2', 'Lion=1');
    assert.equal(h.body.children.length, 1, 'a new visit takes the place of one left over');
    h.list([], false);
    h.t.tick(GIVE_UP_MS);
    assert.deepEqual(h.sent[h.sent.length - 1], ['ZBM_VisitOver', 'f2']);
    assert.deepEqual([h.v.visiting(), h.body.children.length, h.t.size()], [false, 0, 0]);
    assert.ok(h.reports.length === 1);
});
