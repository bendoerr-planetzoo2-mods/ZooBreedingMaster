import test from 'node:test';
import assert from 'node:assert/strict';
import { createSendButton, createSendRun, OWN_SEND_MS, SEND_LABEL, TOOLTIP } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/storagesend.js';
import { fakeDocument } from './helpers/dom.mjs';
import { BEAST, runHooks } from './helpers/hooks.mjs';

const h = (nodeName, attributes, ...children) => ({ nodeName, attributes: attributes || {}, children: children.flat() });
const Button = function Button() {};
const ButtonTutorial = function ButtonTutorial() {};
const ROOT = 'AnimalStorageInfoPanel_root';

// the game's storage panel (AnimalStorageInfoPanel.js, build 27267441): the tags, two rows (Compare; Send to Zoo and Return),
// then Quick trade and Release; Cancel only while an animal is on its way
class Panel {
    constructor(state) { Object.assign(this, { state, redraws: 0, sends: 0 }); }
    enqueueForceUpdate() { this.redraws += 1; }
    onSelectSendToZoo = () => { this.sends += 1; if (this.onSend) this.onSend(); };
    onGetActionsContent = s => (s.isMovingAnAnimal ? [h(Button, { label: '[AnimalExchange_TradeMoveCancelButton]' })] : [
        h('div', { className: 'AnimalStorageInfoPanel_actionButtonsRow' }, h(Button, { label: '[AnimalExchange_CompareAnimals]' })),
        h('div', { className: 'AnimalStorageInfoPanel_actionButtonsRow' }, h(ButtonTutorial, { label: SEND_LABEL, disabled: s.sendToZooAllowed == false }), h(Button, { icon: 'img/icons/IconReturnToHabitat.svg' })),
        h(Button, { label: '[AnimalExchange_TradeQuickTrade]' }), h(Button, { label: '[AnimalExchange_TradeReleaseToWild]' })]);
    render() {
        return h('HUBSubMenuInfoPanel', { rootClassName: ROOT }, h('InnerPanel', null),
            h('FDiv', { rootClassName: 'AnimalStorageInfoPanel_actionButtonsContainer' }, h('InnerPanel', { rootClassName: 'AnimalStorageInfoPanel_storageTagsContainer' }), this.onGetActionsContent(this.state)));
    }
}
const actionsOf = drawn => drawn.children[1].children;
const isOurs = v => !!v && !!v.attributes && v.attributes.className === 'ZBM_sendRow';

function hub(over = {}) {
    const on = {}, sent = [];
    let now = 1e6;
    const engine = { on: (n, fn) => { on[n] = fn; }, trigger: (n, ...v) => sent.push([n, ...v]) };
    const b = createSendButton(Object.assign({ engine, h, Button, stringLiteral: s => `lit:${s}`, franchise: () => false, now: () => now }, over));
    return { b, on, sent, later: ms => { now += ms; } };
}

function ours(t, p) {
    const drawn = p.render();
    assert.notEqual(t.b.change(drawn, p), false);
    return actionsOf(drawn).find(isOurs) || null;
}

test('Animal Storage: the button goes right under Send to Zoo', () => {
    const t = hub();
    const p = new Panel({ selectedAnimalIDs: ['animal_1', 'animal_2', 'animal_3'], sendToZooAllowed: true, isMovingAnAnimal: false });
    const drawn = p.render(), plain = p.render();
    t.b.change(drawn, p);
    assert.deepEqual(actionsOf(drawn).map(isOurs), [false, false, false, true, false, false]);
    assert.deepEqual(actionsOf(drawn).filter(v => !isOurs(v)), actionsOf(plain), 'the rest untouched');
    const row = ours(t, p), button = row.children[0];
    assert.equal(button.nodeName, Button, 'the game\'s own Button');
    assert.deepEqual([button.attributes.label, button.attributes.icon, button.attributes.modifiers, button.attributes.disabled, button.attributes.tooltip],
        ['lit:Find a habitat (3)', 'img/icons/IconHabitatPin.svg', 'stretch', false, `lit:${TOOLTIP}`]);
    assert.equal(row.children.length, 1, 'no note');
});

test('Animal Storage: a panel drawn without its actions isn\'t the one this was written for', () => {
    const p = new Panel({ selectedAnimalIDs: ['animal_1'], sendToZooAllowed: true });
    assert.equal(hub().b.change(h('HUBSubMenuInfoPanel', { rootClassName: ROOT }), p), false);
});

test('Animal Storage, through BEAST: one button after every update, also beside a mod that replaces the panel\'s actions itself', { skip: BEAST.skip }, async () => {
    const { update, reports } = await runHooks([hub().b, { id: 'other', root: ROOT, sees: c => !!c.onGetActionsContent, order: -1, change: drawn => { drawn.children[1].attributes.rootClassName += ' other'; actionsOf(drawn).push('BEAST mod'); } }]);
    class Decorator { render() { return h(Panel, { rootClassName: ROOT }); } }
    class Wrapped extends Panel { render() { return super.render(); } }    // BEAST's wrapper stays on the class
    const p = new Wrapped({ selectedAnimalIDs: ['animal_1'], sendToZooAllowed: true });
    const decorator = new Decorator();
    for (let i = 0; i < 5; i++) {
        update(decorator, ROOT);
        update(p, ROOT);
        const theirs = p.onGetActionsContent;
        if (i < 2) p.onGetActionsContent = s => [...theirs(s), 'own wrapper'];
        const actions = actionsOf(p.render());
        assert.equal(actions.filter(isOurs).length, 1, `update ${i}`);
        assert.equal(actions.filter(v => v === 'BEAST mod').length, 1);
    }
    assert.equal(p.redraws, 1);
    assert.deepEqual(decorator.render(), h(Panel, { rootClassName: ROOT }));
    assert.deepEqual(reports, []);
});

test('Animal Storage: PZ2QoL\'s refusals', () => {
    const t = hub({ franchise: () => true });
    const p = new Panel({ selectedAnimalIDs: [], sendToZooAllowed: false, isMovingAnAnimal: false });
    let row = ours(t, p);
    assert.equal(row.children[0].attributes.label, 'lit:Find a habitat');
    assert.equal(row.children[0].attributes.disabled, true);
    assert.match(row.children[0].attributes.tooltip, /^lit:Select the animals first/);
    assert.equal(row.children.length, 1, 'nothing selected: no note');
    p.state.selectedAnimalIDs = ['animal_1'];
    row = ours(t, p);
    assert.equal(row.children[0].attributes.label, 'lit:Find a habitat');
    assert.equal(row.children[0].attributes.tooltip, 'lit:The game can\'t send this selection to the zoo right now.');
    assert.equal(row.children[1].children[0], 'The game can\'t send this selection to the zoo right now.', 'the note under it');
    p.state.sendToZooAllowed = true;
    assert.equal(ours(t, p).children[0].attributes.disabled, false, 'a Franchise zoo: the press is the yes, as PZ2QoL');
    p.state.isMovingAnAnimal = true;
    assert.equal(ours(t, p), null, 'on its way: the game shows Cancel, and no button');
});

test('Animal Storage: one press arms Lua for the selection, then presses the game\'s own Send to Zoo', () => {
    const t = hub();
    const ids = Array.from({ length: 70 }, (_, i) => `animal_${i}`);
    const p = new Panel({ selectedAnimalIDs: ids, sendToZooAllowed: true, isMovingAnAnimal: false });
    const button = ours(t, p).children[0];
    assert.equal(button.attributes.label, 'lit:Find a habitat (70)', 'select all');
    p.onSend = () => t.sent.push(['the game\'s Send to Zoo']);
    button.attributes.onSelect();
    assert.deepEqual(t.sent, [['ZBM_SendArm', '70'], ['the game\'s Send to Zoo']], 'the count first, so Lua knows the animals before the game sends them');
    t.sent.pop();
    assert.equal(p.sends, 1, 'the panel\'s own Send to Zoo, once');
    t.on.AnimalStorage_SendToZoo(ids);
    assert.equal(t.sent.length, 1);
    t.later(OWN_SEND_MS + 1);
    t.on.AnimalStorage_SendToZoo(ids);
    t.on.AnimalStorage_ReturnToZoo(ids);
    assert.deepEqual(t.sent.slice(1), [['ZBM_SendDisarm', ''], ['ZBM_SendDisarm', '']]);
});

const hab = (id, extra = {}) => Object.assign({ id: String(id), name: `Habitat ${id}`, ok: true, reach: true, total: 5, same: 0, crowded: false }, extra);
const facts = (extra = {}) => Object.assign({ id: '7', guid: 'g7', name: 'Kesi', species: 'Lion', alive: true, lt: 'trade', moving: false, assigned: '', busy: false, mode: 'franchise', parentHabs: [], habitats: [] }, extra);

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
