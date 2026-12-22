// Find a habitat's page code (storagesend.js; spec 8.5), as PZ2QoL's tests/uiharness/kin_storagesend.mjs checked it in
// its harness. Animal Storage: the button under the game's Send to Zoo, its label and when it can't be pressed, one press
// = the arm then the game's own Send to Zoo for exactly the selection, the game's own Send to Zoo dropping the arm. The
// zoo: Lua's hand-over, one move at a time to the best habitat, the paused zoo, Stop, the card and its summary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSendButton, createSendRun, findSendRow, OWN_SEND_MS, SEND_LABEL, TOOLTIP } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/storagesend.js';
import { fakeDocument } from './helpers/dom.mjs';

// ------------------------------------------------------------- Animal Storage

// the game's preact.h and Button, as plain vnodes
const h = (nodeName, attributes, ...children) => ({ nodeName, attributes: attributes || {}, children: children.flat() });
const Button = function Button() {};
const ButtonTutorial = function ButtonTutorial() {};

// the game's storage panel (AnimalStorageInfoPanel.js onGetActionsContent, build 27267441): two rows (Compare; Send to Zoo
// and Return), then Quick trade and Release; Cancel only while an animal is on its way
function panel(state) {
    const p = {
        state, renders: 0, sends: 0,
        setState(s) { Object.assign(p.state, s); p.renders += 1; },
        onSelectSendToZoo: () => { p.sends += 1; if (p.onSend) p.onSend(); },
    };
    p.onGetActionsContent = s => {
        if (s.isMovingAnAnimal) return [h(Button, { label: '[AnimalExchange_TradeMoveCancelButton]' })];
        return [[
            h('div', { className: 'AnimalStorageInfoPanel_actionButtonsRow' }, h(Button, { label: '[AnimalExchange_CompareAnimals]' })),
            h('div', { className: 'AnimalStorageInfoPanel_actionButtonsRow' }, h(ButtonTutorial, { label: SEND_LABEL, disabled: s.sendToZooAllowed == false }), h(Button, { icon: 'img/icons/IconReturnToHabitat.svg' })),
        ], [h(Button, { label: '[AnimalExchange_TradeQuickTrade]' }), h(Button, { label: '[AnimalExchange_TradeReleaseToWild]' })]];
    };
    return p;
}

function hub(over = {}) {
    const on = {}, sent = [], reports = [];
    let now = 1e6;
    const engine = { on: (n, fn) => { on[n] = fn; }, trigger: (n, ...v) => sent.push([n, ...v]) };
    const b = createSendButton(Object.assign({ engine, h, Button, stringLiteral: s => `lit:${s}`, franchise: () => false, now: () => now, report: (...a) => reports.push(a.join(' ')) }, over));
    return { b, on, sent, reports, later: ms => { now += ms; } };
}

// our row in the actions: the one right after the Send to Zoo row
function ours(p) {
    const out = p.onGetActionsContent(p.state);
    const hit = findSendRow(out);
    const row = hit && hit.arr[hit.index + 1];
    return row && row.attributes.className === 'ZBM_sendRow' ? row : null;
}

test('Animal Storage: the button goes right under Send to Zoo, the panel drawn again once', () => {
    const t = hub();
    const p = panel({ selectedAnimalIDs: ['animal_1', 'animal_2', 'animal_3'], sendToZooAllowed: true, isMovingAnAnimal: false });
    assert.equal(ours(p), null, 'not before BEAST\'s hook has seen the panel');
    t.b.after({}, { base: {} });
    t.b.after({}, p);
    t.b.after({}, p);
    assert.equal(p.renders, 1, 'drawn again once');
    const out = p.onGetActionsContent(p.state);
    assert.equal(out[0].length, 3, 'in the Send to Zoo row\'s group');
    assert.equal(out[0][2].attributes.className, 'ZBM_sendRow');
    assert.equal(out[1].length, 2, 'Quick trade and Release untouched');
    const button = ours(p).children[0];
    assert.equal(button.nodeName, Button, 'the game\'s own Button');
    assert.deepEqual([button.attributes.label, button.attributes.icon, button.attributes.modifiers, button.attributes.disabled, button.attributes.tooltip],
        ['lit:Find a habitat (3)', 'img/icons/IconHabitatPin.svg', 'stretch', false, `lit:${TOOLTIP}`]);
    assert.equal(ours(p).children.length, 1, 'no note');
});

test('Animal Storage: PZ2QoL\'s refusals', () => {
    const t = hub({ franchise: () => true });
    const p = panel({ selectedAnimalIDs: [], sendToZooAllowed: false, isMovingAnAnimal: false });
    t.b.after({}, p);
    let row = ours(p);
    assert.equal(row.children[0].attributes.label, 'lit:Find a habitat');
    assert.equal(row.children[0].attributes.disabled, true);
    assert.match(row.children[0].attributes.tooltip, /^lit:Select the animals first/);
    assert.equal(row.children.length, 1, 'nothing selected: no note');
    p.state.selectedAnimalIDs = ['animal_1'];
    row = ours(p);
    assert.equal(row.children[0].attributes.label, 'lit:Find a habitat');
    assert.equal(row.children[0].attributes.tooltip, 'lit:The game can\'t send this selection to the zoo right now.');
    assert.equal(row.children[1].children[0], 'The game can\'t send this selection to the zoo right now.', 'the note under it');
    p.state.sendToZooAllowed = true;
    assert.equal(ours(p).children[0].attributes.disabled, false, 'a Franchise zoo: the press is the yes, as PZ2QoL');
    p.state.isMovingAnAnimal = true;
    assert.equal(findSendRow(p.onGetActionsContent(p.state)), null, 'on its way: the game shows Cancel, and no button');
});

test('Animal Storage: one press arms Lua for the selection, then presses the game\'s own Send to Zoo', () => {
    const t = hub();
    const ids = Array.from({ length: 70 }, (_, i) => `animal_${i}`);
    const p = panel({ selectedAnimalIDs: ids, sendToZooAllowed: true, isMovingAnAnimal: false });
    t.b.after({}, p);
    const button = ours(p).children[0];
    assert.equal(button.attributes.label, 'lit:Find a habitat (70)', 'select all');
    p.onSend = () => t.sent.push(['the game\'s Send to Zoo']);
    button.attributes.onSelect();
    assert.deepEqual(t.sent, [['ZBM_SendArm', '70'], ['the game\'s Send to Zoo']], 'the count first, so Lua knows the animals before the game sends them');
    t.sent.pop();
    assert.equal(p.sends, 1, 'the panel\'s own Send to Zoo, once');
    // the game's Send to Zoo event that follows is the button's
    t.on.AnimalStorage_SendToZoo(ids);
    assert.equal(t.sent.length, 1);
    // later, the game's own Send to Zoo or Return to Zoo: the arm is dropped
    t.later(OWN_SEND_MS + 1);
    t.on.AnimalStorage_SendToZoo(ids);
    t.on.AnimalStorage_ReturnToZoo(ids);
    assert.deepEqual(t.sent.slice(1), [['ZBM_SendDisarm', ''], ['ZBM_SendDisarm', '']]);
});

test('Animal Storage: a panel whose actions it can\'t read turns the button off after three tries', () => {
    const t = hub({ h: () => { throw new Error('no h'); } });
    const p = panel({ selectedAnimalIDs: ['animal_1'], sendToZooAllowed: true, isMovingAnAnimal: false });
    t.b.after({}, p);
    for (let i = 0; i < 4; i++) assert.equal(p.onGetActionsContent(p.state)[0].length, 2, 'the game\'s actions as they are');
    assert.equal(t.b.off(), true);
    assert.equal(t.reports.length, 1);
    assert.match(t.reports[0], /^error "Find a habitat" is off: no h$/);
});

// ------------------------------------------------------------- the zoo

const hab = (id, extra = {}) => Object.assign({ id: String(id), name: `Habitat ${id}`, ok: true, reach: true, total: 5, same: 0, crowded: false }, extra);
const facts = (extra = {}) => Object.assign({ id: '7', guid: 'g7', name: 'Kesi', species: 'Lion', alive: true, lt: 'trade', moving: false, assigned: '', busy: false, mode: 'franchise', parentHabs: [], habitats: [] }, extra);

// a fake zoo: the place answers, moves that put an animal on its way (or are refused), a clock that only moves when the run
// waits
function zoo(animals, o = {}) {
    let now = 0;
    const on = {}, sent = [], asked = [], moves = [], reports = [];
    const state = new Map(animals.map(a => [a.id, facts(a)]));
    const doc = fakeDocument();
    let refreshed = 0, opened = 0;
    const answers = o.answers || {};
    const r = createSendRun({
        document: doc, body: doc.body,
        engine: { on: (n, fn) => { on[n] = fn; }, trigger: (n, v) => sent.push([n, v]) },
        ask: async (kind, id) => {
            asked.push([kind, id]);
            const f = state.get(id);
            return f ? JSON.parse(JSON.stringify(f)) : { id, gone: true };
        },
        move: async todo => {
            moves.push([todo.id, todo.guid, todo.to]);
            const queue = answers[todo.id];
            const a = queue && queue.length ? queue.shift() : { moved: true, why: '' };
            if (a.moved) state.get(todo.id).moving = true;
            if (o.onMove) o.onMove(todo);
            return Object.assign({ again: false, paused: false }, a);
        },
        pauseMs: () => 1500,
        species: id => ({ Lion: 'Lion', Zebra: 'Plains Zebra' }[id] || id),
        openMain: () => { opened += 1; },
        refresh: () => { refreshed += 1; },
        setTimeout: (fn, ms) => { now += ms; queueMicrotask(fn); return 1; }, clearTimeout: () => {},
        now: () => now,
        report: (...a) => reports.push(a.join(' ')),
    });
    const card = () => r.card();
    const settle = async () => { for (let i = 0; i < 2000 && r.running(); i++) await new Promise(res => setImmediate(res)); };
    const press = words => { const b = card().all('BEAST_button').find(x => x.text() === words); assert.ok(b, `no ${words}`); b.fire('click'); };
    return { r, on, sent, asked, moves, reports, doc, card, settle, press, refreshed: () => refreshed, opened: () => opened };
}

test('the zoo: Lua\'s animals, one move at a time to the best habitat, then the summary', async () => {
    const habs = [hab(500, { same: 2 }), hab(501), hab(502, { ok: false })];
    const z = zoo([
        { id: '7', guid: 'g7', parentHabs: ['501'], habitats: habs },
        { id: '8', guid: 'g8', habitats: habs },
        { id: '9', guid: 'g9', species: 'Zebra', habitats: [hab(500, { ok: false })] },
    ]);
    const before = z.reports.length;
    assert.deepEqual(z.sent, [['ZBM_SendHello', '']], 'a page that starts asks for what came meanwhile');
    z.on.ZBM_SendArrived(1, '7,8,9');
    assert.deepEqual(z.sent[1], ['ZBM_SendAck', '1']);
    assert.ok(z.card(), 'the card shows at once');
    assert.equal(z.doc.body.children[0], z.card());
    await z.settle();
    assert.deepEqual(z.moves, [['7', 'g7', '501'], ['8', 'g8', '500']], 'with a parent, then with its species; the GUID from its facts');
    assert.ok(z.asked.every(a => a[0] === 'place'));
    // the first animal twice (for the zoo's mode, then for itself), the others once: a move zbm.moves.lua confirmed isn't
    // asked about again
    assert.deepEqual(z.asked.map(a => a[1]), ['7', '7', '8', '9']);
    assert.equal(z.reports.length, before + 2, 'the start and the summary in the log');
    const text = z.card().text();
    assert.match(text, /^Find a habitat 3 animals from storage Sent 2 Skipped 1 3 \/ 3 Sent 2 of 3 to a habitat · skipped 1\. 1 → Habitat 500 1 → Habitat 501 1 skipped: no habitat accepts Plains Zebra Zoo Breeding Master Close$/);
    assert.equal(z.card().one('ZBM_sendFill').style.width, '100%');
    assert.equal(z.refreshed(), 1, 'the herd is read again');
    z.press('Zoo Breeding Master');
    assert.equal(z.opened(), 1);
    z.press('Close');
    assert.equal(z.doc.body.children.length, 0);
    const nAsked = z.asked.length;
    z.on.ZBM_SendArrived(1, '7,8,9');
    await z.settle();
    assert.equal(z.moves.length, 2, 'the same hand-over again: nothing');
    assert.equal(z.asked.length, nAsked, 'not even asked about: no second run');
    assert.equal(z.doc.body.children.length, 0, 'and no card');
});

test('the zoo: another hand-over during a run is said in the log; an answer cut short is a skip', async () => {
    const habs = [hab(500)];
    let z;
    z = zoo([{ id: '7', guid: 'g7', habitats: habs }, { id: '8', guid: 'g8', habitats: habs, errors: ['habitats: no habitats today'] }], {
        onMove: todo => { if (todo.id === '7') z.on.ZBM_SendArrived(2, '20,21'); },
    });
    z.on.ZBM_SendArrived(1, '7,8');
    await z.settle();
    assert.deepEqual(z.sent.slice(-2), [['ZBM_SendAck', '1'], ['ZBM_SendAck', '2']]);
    assert.ok(z.reports.includes('warn Find a habitat: 2 more animals came during a run and stay at the trade centre'));
    assert.deepEqual(z.moves.map(m => m[0]), ['7'], 'no second run');
    assert.deepEqual(z.r.state().log.map(e => [e.id, e.ok, e.reason || '']), [['7', true, ''], ['8', false, 'the game\'s answer was incomplete']]);
});

test('the zoo: Stop while the zoo is paused ends the asks; "already there" counts as moved only when asked again', async () => {
    const paused = { moved: false, why: 'paused', again: true, paused: true };
    let z;
    z = zoo([{ id: '7', guid: 'g7', habitats: [hab(500)] }], {
        answers: { 7: Array.from({ length: 50 }, () => Object.assign({}, paused)) },
        onMove: () => { if (z.moves.length === 1) z.press('Stop'); },
    });
    z.on.ZBM_SendArrived(1, '7');
    await z.settle();
    assert.equal(z.moves.length, 1, 'no more asks once Stop is pressed');
    assert.deepEqual([z.r.state().stopped, z.r.state().log[0].reason], [true, 'refused: Stopped before the move']);
    const there = { moved: false, why: 'It is already there', again: false, paused: false };
    const once = zoo([{ id: '7', guid: 'g7', habitats: [hab(500)] }], { answers: { 7: [Object.assign({}, there)] } });
    once.on.ZBM_SendArrived(1, '7');
    await once.settle();
    assert.equal(once.r.state().log[0].ok, false, 'on the first ask it says nothing of this move');
    const again = zoo([{ id: '7', guid: 'g7', habitats: [hab(500)] }], { answers: { 7: [{ moved: false, why: 'busy', again: true }, Object.assign({}, there)] } });
    again.on.ZBM_SendArrived(1, '7');
    await again.settle();
    assert.equal(again.r.state().log[0].ok, true, 'asked again, the first ask made it');
});

test('the zoo: paused, the next move waits for it; Stop ends the run before the next animal', async () => {
    const habs = [hab(500)];
    let z, pausedText = '', stoppingText = '';
    z = zoo(['7', '8', '9'].map(id => ({ id, guid: `g${id}`, habitats: habs })), {
        answers: { 7: [{ moved: false, why: 'paused', again: true, paused: true }, { moved: false, why: 'busy', again: true }] },
        onMove: todo => {
            if (todo.id === '7' && z.moves.length === 2) pausedText = z.card().text();
            if (todo.id === '8') {
                z.press('Stop');
                stoppingText = z.card().text();
            }
        },
    });
    z.on.ZBM_SendArrived(4, '7,8,9');
    await z.settle();
    assert.deepEqual(z.moves.map(m => m[0]), ['7', '7', '7', '8'], 'asked again while paused, and when busy; nothing after Stop but the one in hand');
    assert.match(pausedText, /The zoo is paused: the next move waits for it/);
    assert.match(stoppingText, /Stopping after this animal… Stopping…$/);
    const s = z.r.state();
    assert.deepEqual([s.stopped, s.log.map(e => e.ok)], [true, [true, true]]);
    assert.match(z.card().text(), /Sent 2 of 3 to a habitat · 1 not tried \(stopped\)\./);
});
