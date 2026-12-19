// The main page (release 1 plan Z4; spec 3, 5, 6): what stands where on the timeline, the words for a run's state, the
// card, a species' earlier runs, the panel; and the whole page on a seeded zoo: a species chosen, its settings changed and
// saved, a run planned, shown and discarded. On a stand-in DOM (helpers/dom.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./gameface-loader.mjs', import.meta.url);
const load = name => import(new URL(`../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/${name}`, import.meta.url));
const { timelineOf, drawTimeline, shortSeasons } = await load('timeline.js');
const { stateOf, movedOf, runKey } = await load('words.js');
const { cardRows, drawCard, drawHistory, figuresOf, trendOf } = await load('card.js');
const { groupsOf } = await load('specieslist.js');
const { createUi, thumbOf, RECHECK_MS } = await load('ui.js');
const { fitTextEm, gameSpelling, textEm } = await load('text.js');
const { install, seasonNames } = await load('park.js');
const { DATE_MS, PRESS_MS, PROGRESS_MS, SAVE_MS } = await load('page.js');
const { SETTLE_MS, TICK_MS } = await load('auto.js');
const { AGAIN_MS } = await load('runner.js');
const { breedingPairsIn } = await load('explain.js');
const { ceilingOf, ceilingRem } = await load('ceiling.js');
const { buildKinModel, normalizeSnapshot } = await load('kincore.js');
const { STORED_PREF, setPref } = await load('globals.js');
const { makeZoo } = await import('./helpers/zoogen.mjs');
const { fakeDocument, node } = await import('./helpers/dom.mjs');

const clone = v => JSON.parse(JSON.stringify(v));
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const FIG = (offspring, top, kinPairs, pairs, chance = 0) => ({ offspring, top, chance, kinPairs, pairs });
const move = (name, state, over = {}) => Object.assign({ id: name, name, sex: 1, from: 'H1', to: 'H2', why: 'With Hondo', offspring: 0.76, top: 0.9, chance: 0, state }, over);
const runAt = (species, at, over = {}) => Object.assign({ v: 1, species, kind: 'auto', at, start: 1000, end: 61000, ended: 'done', before: FIG(0.7, 0.9, 3, 10), after: FIG(0.74, 0.9, 0, 11), moves: [move('Zuri', 'moved')], held: [], notes: [] }, over);
const ui = () => createUi({ document: fakeDocument(), setTimeout: () => 0 });
// Font Size 76%: 18 px a rem, 13.7 px an em
const probeBox = e => (e.classList.contains('ZBM_probeRem') ? { width: 180 } : e.classList.contains('ZBM_probeEm') ? { width: 137 } : null);

test('the timeline: the past year and the year ahead by season, each mark in its place, scrolled back a season at a time', () => {
    const now = 71 * 12 + 1.5;
    const runs = [runAt('Lion', 70 * 12 + 1.5), runAt('Lion', now - 3, { moves: [], ended: 'nothing' }), runAt('Lion', now - 0.1, { ended: null, end: null, moves: [move('a', 'moved'), move('b', 'planned')] }),
        runAt('Lion', 60 * 12), runAt('Lion', now - 1, { kind: 'manual' }), runAt('Lion', now - 2, { kind: 'thin', moves: [move('a', 'moved'), move('b', 'moved'), move('c', 'moved')] }), runAt('Zebra', now - 1), { bare: 1, species: 'Lion', kind: 'now', at: 70 * 12 + 4, ended: 'done', moved: 7 }];
    const lanes = [{ species: 'Lion', name: 'Lion', next: now - 5, wait: { from: now - 1, to: now + 2, why: 'mourning' } }];
    const t = timelineOf({ runs, lanes, now, seasons: SEASONS });
    assert.deepEqual(t.axis.map(a => a.text), ['Y70 Spring', 'Summer', 'Autumn', 'Winter', 'Y71 Spring', 'Summer', 'Autumn', 'Winter']);
    assert.deepEqual(t.lanes[0].marks.map(m => [m.kind, m.count]), [['next', 0], ['done', 1], ['none', 0], ['run', 2], ['done', 3], ['done', 7]], 'Manual runs and other species are not on the lane, Thin out\'s are; the next one first, so the numbers are drawn over it');
    assert.ok(Math.abs(t.now - 13.5 / 24) < 1e-9);
    assert.equal(t.lanes[0].marks[0].at, t.now, 'a run that is due is next now, never in the past');
    assert.ok(Math.abs(t.lanes[0].marks[1].at - 1.5 / 24) < 1e-9);
    assert.deepEqual([t.earlier, t.later], [true, false]);
    assert.equal(t.lanes[0].wait.why, 'mourning');
    const back = timelineOf({ runs, lanes, now, back: 41, seasons: SEASONS });
    assert.deepEqual(back.axis.slice(0, 2).map(a => a.text), ['Winter', 'Y60 Spring'], 'the year at each spring only: a season\'s name with it is cut');
    assert.deepEqual([back.now, back.earlier, back.later], [null, false, true]);
    assert.deepEqual(back.lanes[0].marks.map(m => m.kind), ['done']);
    // drawn: a click on a mark picks its run, on a name its species; a next mark does nothing
    const picked = [], u = ui();
    const pane = drawTimeline(u, t, { picked: runKey(runs[0]), pick: r => picked.push(r), pickSpecies: s => picked.push(s), shift: n => picked.push(n), keep: { get: () => 0, set() {} }, widthRem: 57 });
    const marks = pane.one('ZBM_track').all('ZBM_mark');
    assert.ok(marks[1].classList.contains('ZBM_picked') && !marks[2].classList.contains('ZBM_picked'));
    marks[1].fire('click');
    assert.equal(marks[0].fire('click'), 0);
    pane.one('ZBM_laneName').fire('click');
    pane.all('BEAST_round').forEach(b => b.fire('click'));
    assert.deepEqual(picked, [runs[0], 'Lion', 1], 'Earlier scrolls; Later, at the end, does nothing');
    assert.match(drawTimeline(u, timelineOf({ runs: [], lanes: [], now, seasons: SEASONS }), { keep: { get: () => 0, set() {} }, widthRem: 57 }).text(), /No species on Auto/);
});

test('a run\'s state in words, whatever is left of it', () => {
    const say = (r, now = 1000 + 4 * 60000) => stateOf(r, now).text;
    assert.equal(say(runAt('Lion', 1)), '1 moved · took 1 min');
    assert.equal(say(runAt('Lion', 1, { moves: [move('a', 'moved'), move('b', 'failed'), move('c', 'skipped')] })), '1 of 3 moved · took 1 min');
    assert.equal(say(runAt('Lion', 1, { ended: null, end: null, moves: [move('a', 'planned'), move('b', 'planned')] })), 'Planned, nothing moved yet · 2 moves');
    assert.equal(say(runAt('Lion', 1, { ended: null, end: null, moves: [] })), 'Planned, nothing to move');
    assert.equal(say(runAt('Lion', 1, { ended: null, end: null, moves: [move('a', 'moved'), move('b', 'planned')] })), '1 of 2 · 4 min so far');
    assert.equal(say(runAt('Lion', 1, { ended: 'stopped', moves: [move('a', 'moved'), move('b', 'stopped')] })), 'stopped, 1 of 2 moved');
    assert.equal(say({ species: 'Lion', kind: 'auto', at: 1, ended: 'nothing', why: 'x' }), 'nothing to move');
    assert.equal(say({ bare: 1, species: 'Lion', kind: 'auto', at: 1, ended: 'done', moved: 7 }), '7 moved');
    assert.equal(say({ bare: 1, species: 'Lion', kind: 'auto', at: 1, ended: 'stopped', moved: 3 }), 'stopped, 3 moved');
    assert.deepEqual(movedOf({ counts: { moved: 5, failed: 1, stopped: 2, skipped: 1, held: 3 } }), { moved: 5, of: 9 });
});

test('the arrow between two figures: the way it went, good or worse', () => {
    assert.deepEqual(trendOf('76%', '78%', 'up'), { way: 'up', tone: 'good' });
    assert.deepEqual(trendOf('76%', '74%', 'up'), { way: 'down', tone: 'warn' });
    assert.deepEqual(trendOf('3', '0', 'down'), { way: 'down', tone: 'good' });
    for (const [a, b, good] of [['3', '3', 'down'], ['26', '17', null], ['–', '76%', 'up']]) assert.deepEqual(trendOf(a, b, good), { way: '', tone: '' });
    const f = figuresOf(runAt('Lion', 1, { after: FIG(0.8, 1, 0, 9, 1 / 16) }));
    assert.deepEqual(f.map(x => [x[2], x[3], x[5]]), [['70%', '80%', ''], ['90%', '100%', '1 in 16'], ['3', '0', ''], ['10', '9', '']]);
});

const CARD = { seasons: SEASONS, now: 61000, keep: { get: () => 0, set() {} }, widthRem: 60 };
test('the card: every move with its reason and its best pair, held animals last; the move being made marked', () => {
    const u = ui();
    const run = runAt('Lion', 71 * 12 + 1, { ended: null, end: null, moves: [move('Zuri', 'moved', { top: 1, chance: 1 / 12 }), move('Kito', 'planned', { sex: 0, why: 'breeding programme', offspring: null, top: null, chance: null }),
        move('Ama', 'planned', { why: 'to lead a pack (only the leaders breed)' })], held: [{ name: 'Nia', sex: 1, at: 'H3', why: 'young: stays until grown up' }] });
    const card = drawCard(u, run, Object.assign({}, CARD, { name: 'African Lion', fill: true }));
    const rows = card.all('ZBM_move').map(r => r.children.map(c => c.text()));
    assert.deepEqual(rows, [['', '', 'Zuri', 'H1', 'H2', 'With Hondo', '76%', '1 in 12'], ['', '', 'Kito', 'H1', 'H2', 'Breeding program', '–', '–'],
        ['', '', 'Ama', 'H1', 'H2', 'To lead a pack', '76%', '90%'], ['', '', 'Nia', 'H3', 'stays', 'Stays until grown up', '', '']]);
    // each row's whole reason on hover, the held ones' too
    const doc = fakeDocument(), tips = createUi({ document: doc, setTimeout: () => 0 });
    const tip = e => { e.fire('mouseenter'); return doc.body.one('ZBM_tip').children.map(c => c.text()); };
    const why = drawCard(tips, run, CARD).all('ZBM_c_why').slice(1).map(c => c.children[0]);
    assert.deepEqual(tip(why[2]), ['Only a pack\'s leaders breed, and she is to lead the one in H2']);
    assert.deepEqual(tip(why[3]), ['The plan has no place for her in a group, but the young are never sent to the trade center']);
    assert.equal(why[0].listenersOf('mouseenter').length, 0, 'nothing more to say');
    const cut = drawCard(tips, run, Object.assign({}, CARD, { widthRem: 48 })).all('ZBM_c_why')[1].children[0];
    assert.deepEqual([cut.text(), tip(cut)], ['With H…', ['With Hondo']], 'cut: the whole text');
    assert.deepEqual(card.all('ZBM_move').map(r => r.classList.contains('ZBM_now')), [false, true, false, false]);
    assert.match(card.one('ZBM_cardHead').text(), /^African Lion Y71 Spring · Auto 1 of 3/);
    assert.equal(drawCard(u, runAt('Lion', 1, { ended: null, moves: [move('a', 'planned')] }), CARD).all('ZBM_now').length, 0, 'a plan has no move being made');
    // what is left of an older run
    const summary = drawCard(u, { species: 'Lion', kind: 'auto', at: 5, ended: 'done', before: FIG(0.7, 0.9, 3, 10), after: FIG(0.7, 0.9, 3, 10), counts: { moved: 4, failed: 0, stopped: 0, skipped: 0, held: 0 } }, CARD);
    assert.ok(summary.one('ZBM_figures') && !summary.one('ZBM_tableHead'));
    const quiet = drawCard(u, { species: 'Lion', kind: 'auto', at: 5, ended: 'nothing', why: 'Zuri: it left there lately' }, CARD);
    assert.match(quiet.text(), /nothing to move .*Zuri: it left there lately/);
});

test('earlier runs as rows: one with a card opens, a quiet one and a bare one don\'t', () => {
    const u = ui(), picked = [];
    const runs = [runAt('Lion', 12 * 70 + 10), { species: 'Lion', kind: 'auto', at: 12 * 70 + 7, ended: 'nothing', why: 'x' }, { bare: 1, species: 'Lion', kind: 'now', at: 12 * 60, ended: 'done', moved: 7 }];
    const pane = drawHistory(u, runs, Object.assign({}, CARD, { pick: r => picked.push(r) }));
    const rows = pane.all('ZBM_tableRow');
    assert.deepEqual(rows.map(r => r.text()), ['Y70 Winter Auto 1 moved · 1 min 70% 74% 90% 90% 3 0 10 11', 'Y70 Autumn Auto nothing to move', 'Y60 Spring Run now 7 moved']);
    rows.forEach(r => r.fire('click'));
    assert.deepEqual(picked, [runs[0]]);
    assert.ok(cardRows(46, 1) > cardRows(46, 6) && cardRows(46, 6) === cardRows(46, 60) && cardRows(10, 60) === 5);
});

test('the species in their groups, A to Z, the search over their names', () => {
    const rows = [['B', 'manual'], ['C', 'auto'], ['A', 'auto'], ['D', 'running']].map(([name, group]) => ({ species: name, name, group }));
    assert.deepEqual(groupsOf(rows).map(g => [g.title, g.rows.map(r => r.name).join('')]), [['Moving animals', 'D'], ['On Auto', 'AC'], ['Manual', 'B']]);
    assert.deepEqual(groupsOf(rows, ' b ').map(g => g.title), ['Manual']);
    assert.deepEqual(groupsOf(rows, 'zz'), []);
});

test('a text is cut to its room with "…", at the player\'s Font Size; the scrollbar shows only when needed', () => {
    const name = 'Common Hippopotamus';
    assert.equal(fitTextEm(name, textEm(name)), name);
    const cut = fitTextEm(name, 6);
    assert.ok(cut.endsWith('…') && textEm(cut) <= 6, cut);
    const doc = fakeDocument(probeBox);
    const u = createUi({ document: doc, setTimeout: () => 0 });
    const host = doc.createElement('div');
    const at100 = u.fit(name, 8, 'bold');
    assert.equal(u.measure(host), 1, 'boxes just made read 0: Font Size 100% until they are laid out');
    doc.layOut(host);
    assert.ok(Math.abs(u.measure(host) - 1.314) < 0.001);
    assert.equal(host.children.length, 2, 'the same two boxes');
    assert.ok(u.fit(name, 8, 'bold').length > at100.length, 'smaller text, more of it');
    assert.equal(u.remPx(), 18);
    assert.equal(thumbOf(100, 100, 0).show, false);
    assert.deepEqual(thumbOf(100, 1000, 900), { show: true, size: 0.2, at: 0.8 });
});

test('every text is drawn in the game\'s spelling, tooltips too, and cut after it; a name keeps its own', () => {
    const doc = fakeDocument(), u = createUi({ document: doc, setTimeout: () => 0 });
    const full = 'No place in a breeding programme: the trade centre is full, as is the Centre for Programmes';
    assert.equal(u.el('', full).text(), 'No place in a breeding program: the trade center is full, as is the Centre for Programmes');
    assert.equal(u.text('', 'Trade centre', 40).text(), 'Trade center');
    assert.match(u.text('', full, 20).text(), /^No place in a breeding program: .*…$/);
    u.addTip(node('div'), 'In the trade centre').fire('mouseenter');
    assert.equal(doc.body.one('ZBM_tip').text(), 'In the trade center');
    assert.equal(gameSpelling('Trade centre, Breeding programme'), 'Trade center, Breeding program');
    assert.equal(gameSpelling('Trade Centre Overflow, Programme 2'), 'Trade Centre Overflow, Programme 2', 'names the player typed');
});

test('the search: Enter and Esc take the caret out and keep the text, as the game\'s search fields', () => {
    const sets = [], keys = [];
    let words = '';
    const field = ui().search('Species Search', () => words, t => { words = t; sets.push(t); });
    const input = field.one('ZBM_searchInput');
    const key = (k, keyCode) => input.fire('keydown', { key: k, keyCode, stopPropagation: () => keys.push(k) });
    input.fire('focus');
    assert.ok(field.classList.contains('ZBM_focused'));
    input.value = 'leo';
    key('o', 79);
    assert.deepEqual([input.blurs, keys], [0, []], 'other keys are the field\'s');
    key('Escape', 27);
    assert.deepEqual([input.blurs, input.value, keys], [1, 'leo', ['Escape']]);
    assert.ok(!field.classList.contains('ZBM_focused'));
    key(undefined, 13);
    assert.deepEqual([input.blurs, sets], [2, ['leo']], 'Enter searches at once');
});

test('a tooltip: a line for each sentence, under what the mouse is over, over it low on the page, never past the right edge', () => {
    let at = { left: 500, top: 300, width: 100, height: 20 };
    const doc = fakeDocument(e => probeBox(e) || (e.classList.contains('target') ? at : null));
    doc.body.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1920, bottom: 1080, width: 1920, height: 1080 });
    const u = createUi({ document: doc, setTimeout: () => 0 }), root = doc.createElement('div');
    const target = u.add(root, u.el('target'), u.el('target')).children;
    u.measure(root);
    doc.layOut({ children: [root] });
    u.measure(root);
    const long = 'A sentence about the trade centre that goes on for much longer than one line of a tooltip can hold';
    u.addTip(target[0], [long, 'Short']);
    u.addTip(target[1], () => 'Short');
    const place = e => { e.fire('mouseenter'); const { left, top, bottom } = doc.body.one('ZBM_tip').style; return [left, top, bottom]; };
    assert.deepEqual(place(target[0]), ['500px', '324px', 'auto']);
    assert.deepEqual(doc.body.one('ZBM_tip').children.map(c => c.text()), [long.replace('centre', 'center'), 'Short']);
    at = { left: 1800, top: 900, width: 100, height: 20 };
    assert.deepEqual(place(target[0]), [`${1920 - 28 * 18}px`, 'auto', '184px'], 'as wide as a tooltip gets');
    const [left] = place(target[1]);
    assert.deepEqual([doc.body.all('ZBM_tip').length, doc.body.one('ZBM_tip').children.length, left], [1, 1, '1800px'], 'one tooltip, its lines new each time');
});

test('a tooltip beside a pane: left of it, level with what the mouse is over; gone once that was drawn anew and the mouse has left', () => {
    let at = { left: 1500, top: 300, width: 100, height: 20 };
    const doc = fakeDocument(e => (e.classList.contains('pane') ? { left: 1400, top: 0, width: 500, height: 1080 } : e.classList.contains('BEAST_option') ? at : null));
    doc.body.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1920, bottom: 1080, width: 1920, height: 1080 });
    const u = createUi({ document: doc, setTimeout: () => 0 }), pane = u.el('pane'), picked = [];
    const draw = () => { u.clear(pane); u.add(pane, u.toggle([{ id: 'a', label: 'A', tip: 'What A does' }, { id: 'b', label: 'B' }], 'a', id => picked.push(id), pane)); doc.layOut(doc.body); return pane.all('BEAST_option'); };
    u.add(doc.body, pane);
    let [a, b] = draw();
    a.fire('mouseenter');
    const tip = doc.body.one('ZBM_tip'), on = () => tip.classList.contains('ZBM_tipOn');
    const place = () => ['left', 'right', 'top', 'bottom'].map(k => tip.style[k]);
    assert.deepEqual([tip.text(), place()], ['What A does', ['auto', '524px', '300px', 'auto']]);
    at = { left: 1500, top: 900, width: 100, height: 20 };
    a.fire('mouseenter');
    assert.deepEqual(place(), ['auto', '524px', 'auto', '160px'], 'low on the page it grows upwards');
    assert.equal(b.listenersOf('mouseenter').length, 0, 'a choice that speaks for itself has none');
    b.fire('click');
    assert.deepEqual(picked, ['b']);
    // a new herd draws the panel anew under a mouse that rests: it stays. The mouse on the new one, then elsewhere
    a.fire('mouseenter');
    doc.body.fire('mousemove');
    [a, b] = draw();
    assert.equal(on(), true);
    doc.body.fire('mousemove');
    assert.equal(on(), false);
    a.fire('mouseenter');
    doc.body.fire('mousemove');
    assert.equal(on(), true);
});

test('a list opens under its pill, over it with no room below, its size known before the game lays it out', () => {
    let pillTop = 300;
    const doc = fakeDocument(e => probeBox(e) || (e.classList.contains('ZBM_drop') ? { left: 1500, top: pillTop, width: 180, height: 30 } : e.classList.contains('host') ? { left: 80, top: 60, width: 1700, height: 800 } : null));
    const u = createUi({ document: doc, setTimeout: () => 0 });
    const body = doc.createElement('div'), host = doc.createElement('div');
    host.className = 'host';
    body.appendChild(host);
    const pill = u.dropdown({ host, value: 'Any', widthRem: 10, rows: [{ id: 1, label: 'a' }, { id: 2, label: 'b' }], pick() {} });
    host.appendChild(pill);
    u.measure(host);
    doc.layOut(body);
    u.measure(host);
    const at = () => { pill.fire('click'); const { left, top } = host.one('ZBM_list').style; u.closeList(); return [left, top]; };
    // 10 rem of 18 px wide, its right edge on the pill's; 2 rows: 4.333 rem high
    assert.deepEqual(at(), ['1420px', '272px']);
    pillTop = 790;
    assert.deepEqual(at(), ['1420px', '650px']);
});

test('the axis has the seasons without the words all four share', () => {
    const africa = ['Dry Season 1', 'Wet Season 1', 'Wet Season 2', 'Dry Season 2'];
    assert.deepEqual(shortSeasons(africa), ['Dry 1', 'Wet 1', 'Wet 2', 'Dry 2']);
    assert.deepEqual(timelineOf({ runs: [], lanes: [], now: 852.5, seasons: africa }).axis.slice(0, 5).map(a => a.text), ['Y70 Dry 1', 'Wet 1', 'Wet 2', 'Dry 2', 'Y71 Dry 1']);
    for (const names of [SEASONS, ['Season', 'Season 1', 'Season 2', 'Season 3'], ['Cool', 'Cool', 'Cool', 'Cool']]) assert.deepEqual(shortSeasons(names), names, names.join());
});

test('the seasons as the place has them; ours when the game\'s list isn\'t four', () => {
    const t = s => ({ '[season_dry1]': 'Dry Season 1', '[season_wet1]': 'Wet Season 1' }[s] || s);
    assert.deepEqual(seasonNames([{ name: '[season_dry1]' }, { name: '[season_wet1]' }, { name: '[nope]' }, { name: 'Cool' }], t), ['Dry Season 1', 'Wet Season 1', 'Autumn', 'Cool']);
    assert.deepEqual(seasonNames([], t), SEASONS);
});

// ----- the whole page on a seeded zoo
function open(over = {}) {
    const z = makeZoo(1);
    const doc = fakeDocument(over.boxOf);
    const timers = new Map();
    let id = 0, now = 1e12;
    const on = {}, shows = [], hides = [], reports = [], asked = [];
    const disk = { slot: over.slot || {} };
    const subs = new Set(), moves = [];     // who watches the herd; the moves asked of the game, answered by p.moved()
    const fetches = [], storage = over.storage || {};     // the visits to Animal Storage asked for; stored adults by species
    let shown = false, refreshed = 0;
    const engine = { on: (n, fn) => { on[n] = fn; }, trigger: (n, v) => {
        if (n === 'ZBM_Move') moves.push(v.split('\t'));
        if (n === 'ZBM_Fetch') fetches.push(v.split('\t'));
        if (n !== 'ZBM_Ask') return;
        const [i, kind, sp] = v.split('\t');
        asked.push(kind);
        const answer = kind === 'zoo' ? Object.assign({ mode: 'franchise', year: 71, month: 2, monthProp: 0.5, tcMax: 150, tcCount: 10 }, over.zoo) : kind === 'stock' ? (over.stock || {})[sp] || { animals: [], anc: {} } : kind === 'stored' ? { stored: Object.fromEntries(sp.split(',').map(s => [s, storage[s] || []])) }
            : { destinations: z.dest, info: z.info[sp] };
        queueMicrotask(() => on.ZBM_Answer(i, 1, 1, JSON.stringify(answer)));
    } };
    const page = { body: doc.createElement('div'), onShow: f => shows.push(f), onHide: f => hides.push(f), isShown: () => shown, show() { shown = true; shows.forEach(f => f()); }, hide(why = 'mod') { shown = false; hides.forEach(f => f(why)); } };
    let button = null;
    const store = { refuse: null, get: () => clone(disk.slot), set: s => (store.refuse ? Promise.reject(new Error(store.refuse)) : (disk.slot = clone(s), Promise.resolve())), onReady: fn => fn(disk.slot) };
    const mod = install({ engine, document: doc, store, page, settings: null, subscribe: (f, fn) => { subs.add(fn); return () => subs.delete(fn); }, refresh: () => { refreshed += 1; }, pause: () => 1.5, addButton: b => { button = b; },
        loc: over.loc || { exists: () => false, translate: s => s }, seasons: () => [], now: () => (now += 5), setTimeout: (fn, ms) => { id += 1; timers.set(id, [fn, ms]); return id; }, clearTimeout: i => timers.delete(i),
        report: (...a) => reports.push(a.join(' ')) });
    const tick = ms => { for (const [i, [fn, at]] of [...timers]) if (at === ms) { timers.delete(i); fn(); } };
    let seq = 0;
    return { z, doc, mod, page, moves, fetches, storage, refreshed: () => refreshed, later: ms => { now += ms; },
        // the game's answer to the last move asked, and the herd after it
        async moved(ok = true, why = '') { on.ZBM_Moved(moves[moves.length - 1][0], ok, why); await settle(); },
        body: page.body, on, timers: ms => [...timers.values()].filter(t => t[1] === ms).length, disk, store, reports, asked, tick, button: () => button, snapshot: () => { seq += 1; const s = Object.assign(clone(z.snap), { seq }); for (const fn of [...subs]) fn({ seq, snapshot: s }); }, subscribed: () => subs.size > 0,
        press: words => { const e = [...page.body.all('BEAST_button'), ...page.body.all('BEAST_option'), ...page.body.all('ZBM_switch'), ...page.body.all('ZBM_foldHead')].find(x => x.text() === words); assert.ok(e, `no ${words}`); return e.fire('click'); } };
}
const settle = () => new Promise(r => setTimeout(r, 5));

test('the page: its button opens it, it reads the zoo, a species is chosen, its settings saved, a run planned and discarded', async () => {
    const p = open();
    assert.equal(p.button().isOn(), false);
    p.button().onClick();
    assert.equal(p.button().isOn(), true);
    assert.match(p.body.text(), /Reading the zoo…/);
    p.on.ZBM_Zoo({ key: 'f_hub_1' });
    p.snapshot();
    await settle();
    const list = p.body.one('ZBM_speciesWell');
    assert.deepEqual([list.all('ZBM_sp').length, list.all('ZBM_group').map(g => g.text())], [p.z.species.length + 1, ['Manual']]);
    assert.match(p.body.one('ZBM_right').text(), /All species .*In storage Adults \d+ Species \d+/);
    const sp = p.z.species[0];
    p.mod.main.choose(sp);
    const right = () => p.body.one('ZBM_right').text();
    assert.match(right(), /Auto Run program Habitats Habitat \d.* Breeding goal/);
    assert.equal(p.body.all('ZBM_timeline').length, 0, 'a Manual species has no lane');
    p.press('Auto');
    assert.match(right(), /Auto Next run Y71 Spring Run now/);
    assert.equal(p.body.all('ZBM_timeline').length, 1);
    p.press('1 year');
    p.press('More settings');
    p.press('Advanced');
    assert.match(right(), /More settings .*Close kin from 1\/16/);
    p.tick(SAVE_MS);
    await settle();
    const saved = JSON.parse(p.disk.slot.zoos.f_hub_1.text);
    assert.deepEqual([saved.auto.sp[sp].on, saved.auto.sp[sp].every], [true, 12]);
    // another page of the same zoo has it
    const again = open({ slot: p.disk.slot });
    again.button().onClick();
    again.on.ZBM_Zoo({ key: 'f_hub_1' });
    again.snapshot();
    await settle();
    assert.equal(again.mod.settings().get(sp, 'every'), 12);
    assert.deepEqual(again.body.one('ZBM_speciesWell').all('ZBM_group').map(g => g.text()), ['On Auto', 'Manual']);
    // a plan, with Auto off again
    p.mod.main.choose(sp);
    p.press('Auto');
    const going = p.mod.main.plan(sp);
    assert.match(p.body.one('ZBM_middle').text(), /Planning… 0% Stop/);
    const { run } = await going;
    assert.match(p.body.one('ZBM_middle').text(), run.moves.length ? /Planned, nothing moved yet · \d+ move.* Discard Move now/ : /nothing to move/);
    p.press('Discard');
    assert.equal(p.mod.main.state().plans.size, 0);
    assert.match(p.body.one('ZBM_middle').text(), /No runs yet/);
    assert.deepEqual(p.reports.filter(r => /error|fail/.test(r)), []);
});

test('the page: habitats set aside in an earlier load are put under today\'s ids, once', async () => {
    const z = makeZoo(1);
    const hab = z.snap.habitats[0];
    const guids = z.snap.animals.filter(a => a.hab === hab.id).map(a => a.guid).slice(0, 8);
    const data = { habitats: { 777: { species: [z.species[0]], name: hab.name, guids, seen: 'before' } } };
    const p = open({ slot: { zoos: { k: { saved: 1, text: JSON.stringify(data) } } } });
    p.button().onClick();
    p.on.ZBM_Zoo({ key: 'k' });
    p.snapshot();
    await settle();
    assert.deepEqual(Object.keys(p.mod.zoo.data().habitats), [hab.id]);
});

test('the page: new data while the search is typed in leaves the search field; hidden, it reads nothing; a refused save says so', async () => {
    const p = open();
    p.button().onClick();
    p.on.ZBM_Zoo({ key: 'k' });
    p.snapshot();
    await settle();
    const field = p.body.one('ZBM_search');
    p.snapshot();
    p.mod.main.choose(p.z.species[0]);
    assert.equal(p.body.one('ZBM_search'), field);
    p.store.refuse = 'over budget';
    p.press('1 month');
    p.tick(SAVE_MS);
    await settle();
    assert.match(p.body.one('ZBM_right').text(), /Not saved/);
    assert.ok(p.reports.some(r => /error not saved: over budget/.test(r)));
    p.button().onClick();
    assert.equal(p.subscribed(), false);
    p.page.show();
    assert.equal(p.subscribed(), true);
    p.page.hide('world');
    assert.equal(p.mod.main.state().plans.size, 0);
});

// the page opened on a zoo whose key and herd are there
async function opened(over) {
    const p = open(over);
    p.button().onClick();
    p.on.ZBM_Zoo({ key: 'k' });
    p.snapshot();
    await settle();
    return p;
}

test('the page: opened before the game has laid it out, it takes the Font Size and its room once they are there, and draws again', async () => {
    const boxOf = e => probeBox(e) || (e.classList.contains('ZBM_main') ? { left: 80, top: 60, width: 98 * 18, height: 50 * 18 } : null);
    const p = await opened({ boxOf, loc: { exists: () => true, translate: () => 'African Leopard' } });
    const names = () => p.body.one('ZBM_speciesWell').all('ZBM_spName').map(n => n.text());
    assert.match(names()[1], /^African L.*…$/, 'Font Size 100% until it can be measured');
    p.tick(RECHECK_MS[0]);
    assert.match(names()[1], /…$/, 'not laid out yet');
    p.doc.layOut(p.body);
    p.tick(RECHECK_MS[1]);
    assert.equal(names()[1], 'African Leopard');
    const drawn = p.body.one('ZBM_speciesWell').one('ZBM_sp');
    p.tick(RECHECK_MS[2]);
    assert.equal(p.body.one('ZBM_speciesWell').one('ZBM_sp'), drawn, 'the same figures: not drawn again');
    p.button().onClick();
    p.button().onClick();
    assert.equal(names()[1], 'African Leopard', 'kept for the next time it opens');
});

test('the page: a species\' habitats first on its panel, the ones it lives in ticked, before any plan', async () => {
    const p = await opened();
    const sp = p.z.species[0];
    p.z.dest.habitats.push({ id: '77', name: 'Lonely Pen' });
    p.mod.main.choose(sp);
    await settle();
    assert.equal(p.mod.main.state().plans.size, 0);
    const first = () => p.body.one('ZBM_right').all('ZBM_setting')[0];
    const own = p.z.snap.habitats.filter(h => p.z.snap.animals.some(a => a.species === sp && a.hab === h.id)).map(h => h.name).sort();
    assert.equal(first().text(), `Habitats ${own.join(', ')}`);
    first().one('ZBM_drop').fire('click');
    const rows = () => p.body.one('ZBM_list').all('ZBM_listRow');
    const ticked = () => rows().filter(r => r.classList.contains('ZBM_on')).map(r => r.text()).sort();
    assert.deepEqual(rows().map(r => r.text()).sort(), p.z.dest.habitats.map(h => h.name).sort());
    assert.deepEqual(ticked(), own);
    assert.deepEqual(rows().slice(0, own.length).map(r => r.text()), own, 'its own come first');
    assert.equal(p.asked.filter(k => k === 'species').length, 1);
    // one unticked: the others stay, and the panel says so
    rows()[0].fire('click');
    assert.deepEqual(ticked(), own.slice(1));
    assert.equal(first().text(), `Habitats ${own.slice(1).join(', ')}`);
    p.press('More settings');
    assert.ok(!/Habitats/.test(p.body.one('ZBM_right').text()));
    // an empty one, which the herd lists by name only
    p.z.snap.habs.push({ id: '77', name: 'Lonely Pen', hid: 'h77' });
    p.snapshot();
    p.mod.settings().toggleHabitat(sp, p.mod.herd.model(), '77');
    p.mod.main.choose(null);
    p.mod.main.choose(sp);
    assert.equal(first().text(), `Habitats ${own.slice(1).concat('Lonely Pen').join(', ')}`);
    // renamed in the game: with the next herd the list and the panel have the new name, and it is saved
    const saved = () => JSON.stringify(p.disk.slot).includes('Den');
    await settle();
    assert.equal(saved(), false);
    for (const h of p.z.snap.habs) if (h.id === '77') h.name = 'Den';
    p.snapshot();
    assert.equal(first().text(), `Habitats Den, ${own.slice(1).join(', ')}`);
    first().one('ZBM_drop').fire('click');
    assert.deepEqual(rows().map(r => r.text()).filter(t => !/^Habitat/.test(t)), ['Den'], 'though the game told the old one when the species was chosen');
    assert.ok(Object.values(p.mod.zoo.data().habitats).some(e => e.name === 'Den'));
    await settle();
    assert.equal(saved(), true);
});

test('the page: how much of the storage is used, above the panel of each view, with the game\'s answer every ten seconds', async () => {
    const zoo = { tcMax: undefined };
    const p = await opened({ zoo });
    const room = () => p.body.one('ZBM_room'), full = () => room().classList.contains('ZBM_roomFull');
    assert.equal(room().text(), 'Storage –', 'not told yet');
    Object.assign(zoo, { tcMax: 250, tcCount: 219 });
    p.tick(DATE_MS);
    await settle();
    assert.deepEqual([room().text(), room().one('ZBM_roomFill').style.width, full()], ['Storage 219/250', '87.6%', false]);
    assert.ok(p.body.one('ZBM_right').children[0] === room() && /^All species/.test(p.body.one('ZBM_rightPanel').text()));
    p.mod.main.choose(p.z.species[0]);
    await settle();
    // it changes without the panel's buttons being drawn again
    const button = p.body.one('ZBM_rightPanel').all('BEAST_button')[0];
    zoo.tcCount = 251;
    p.tick(DATE_MS);
    await settle();
    assert.deepEqual([room().text(), room().one('ZBM_roomFill').style.width, full()], ['Storage 251/250', '100.0%', true]);
    assert.equal(p.body.one('ZBM_rightPanel').all('BEAST_button')[0], button);
    const tip = () => { room().fire('mouseenter'); return p.body.one('ZBM_tip') || p.doc.body.one('ZBM_tip'); };
    assert.match(tip().text(), /^Animals in storage, from all your zoos\. When it is full, no run can send one away$/);
    // exactly full is full
    zoo.tcCount = 250;
    p.tick(DATE_MS);
    await settle();
    assert.deepEqual([room().text(), full()], ['Storage 250/250', true]);
    // the count isn't told once: the last one stays
    zoo.tcCount = undefined;
    p.tick(DATE_MS);
    await settle();
    assert.equal(room().text(), 'Storage 250/250');
    Object.assign(zoo, { mode: 'sandbox', tcCount: 3 });
    p.tick(DATE_MS);
    await settle();
    assert.deepEqual([room().text(), full()], ['Trade center 3/250', false]);
    assert.match(tip().text(), /^Animals at the trade center\./);
    // the trade center is removed
    Object.assign(zoo, { tcMax: 0, tcCount: 0 });
    p.tick(DATE_MS);
    await settle();
    assert.deepEqual([room().text(), room().one('ZBM_roomFill').style.width, full()], ['Trade center –', '0%', false]);
});

test('the page: a species\' own habitats come first in the list, the others it could go to below', async () => {
    const p = await opened();
    // the lions live in 1 and 3, and could go to 2
    p.z.dest.bySpecies.Lion[2] = { ok: true };
    p.mod.main.choose('Lion');
    await settle();
    p.body.one('ZBM_right').all('ZBM_setting')[0].one('ZBM_drop').fire('click');
    assert.deepEqual(p.body.one('ZBM_list').all('ZBM_listRow').map(r => [r.text(), r.classList.contains('ZBM_on')]), [['Habitat 1', true], ['Habitat 3', true], ['Habitat 2', false]]);
});

test('a habitat a run empties stays on its species\' list, through the whole page, and after a quit in the middle of the run', async () => {
    const z = makeZoo(1), alone = z.snap.animals.find(a => a.species === 'Wolf' && a.hab && !a.juv);
    z.snap.habs.push({ id: '77', name: 'Lonely Pen', hid: 'h77' });
    Object.assign(alone, { hab: '77', loc: 'Lonely Pen' });
    const start = async slot => {
        const p = open(slot ? { slot } : {});
        p.z.snap.habs = clone(z.snap.habs);
        p.z.snap.animals = clone(z.snap.animals);
        p.button().onClick();
        p.on.ZBM_Zoo({ key: 'f_hub_1' });
        p.snapshot();
        await settle();
        return p;
    };
    const where = p => p.mod.settings().placesOf('Wolf', p.mod.herd.model()).ids.includes('77');
    const p = await start();
    assert.equal(where(p), true, 'it lives there');
    const id = String(alone.id), run = { species: 'Wolf', kind: 'manual', at: 853, start: 1, end: null, ended: null, held: [], notes: [], moves: ['Trade centre', 'Habitat 1'].map((to, i) => ({ id: i ? 'x' : id, guid: i ? 'gx' : alone.guid, name: i ? 'X' : alone.name, from: i ? 'Habitat 2' : 'Lonely Pen', to, why: '', state: 'planned' })) };
    p.mod.runner.start({ run, todo: [{ id, guid: alone.guid, to: 'trade' }, { id: 'x', guid: 'gx', to: '1' }], check: () => null });
    await settle();
    const cut = clone(p.disk.slot);             // what a quit in the middle leaves: the save of the run's start
    await p.moved();
    p.snapshot();                               // a reading begun before the move: still there
    Object.assign(alone, { hab: '', lt: 'trade', loc: 'Trade Centre' });
    p.z.snap.animals = clone(z.snap.animals);
    p.snapshot();
    assert.equal(where(p), true, 'the run emptied it');
    const back = await start(cut);
    assert.equal(where(back), true, 'told by the run\'s record');
    // a zebra comes to live there and leaves again
    const zebra = p.z.snap.animals.find(a => a.species === 'Zebra' && a.hab), home = zebra.hab;
    for (const hab of ['77', home]) {
        zebra.hab = hab;
        p.snapshot();
        assert.equal(where(p), false);
    }
    await settle();
    assert.equal(JSON.parse(p.disk.slot.zoos.f_hub_1.text).emptied['77'], undefined, 'and saved');
});

test('the page: a species\' pane, how near the herd is to a 100% young and its young\'s expected average, whatever its goal, once the game has told its rules', async () => {
    const p = await opened();
    const sp = p.z.species[0], pane = () => p.body.one('ZBM_middle').one('ZBM_boxes');
    assert.equal(pane(), null, 'not with All species');
    p.mod.main.choose(sp);
    assert.match(pane().text(), /^Full genes Vitality – Longevity – Expected young Average – Highest – Lowest – Chance of a 100% young –$/);
    await settle();
    const known = pane().text();
    assert.match(known, /^Full genes Vitality \d+% Longevity \d+% Expected young Average \S+ Highest \S+ Lowest \S+ Chance of a 100% young \d+ of \d+ pairs? /);
    p.press('Average young');
    assert.equal(pane().text(), known, 'the same with either goal');
});

test('the page: a long run\'s rows leave room for that pane over them', async () => {
    const z = makeZoo(1), sp = z.species[0], at = 71 * 12 + 1.5, moves = Array.from({ length: 40 }, (_, i) => move(`M${i}`, 'moved'));
    const runs = [1, 2, 3].map(i => runAt(sp, at - i, { start: i })).concat(runAt(sp, at, { start: 9, moves }));
    // a tall page, so the rows aren't held at their least
    const boxOf = e => probeBox(e) || (e.classList.contains('ZBM_main') ? { left: 80, top: 60, width: 98 * 18, height: 90 * 18 } : null);
    const p = await opened({ boxOf, slot: { zoos: { k: { saved: 1, text: JSON.stringify({ runs }) } } } });
    p.mod.settings().set(sp, 'on', false);
    p.mod.main.choose(sp);
    await settle();
    const rows = () => parseFloat(p.body.one('ZBM_short').style.height);
    const under = rows(), pane = ceilingRem(ceilingOf(p.mod.herd.model(), sp, p.z.info[sp]));
    // with none of the species left in the zoo, no pane
    p.z.snap.animals = p.z.snap.animals.filter(a => a.species !== sp);
    p.snapshot();
    await settle();
    p.mod.main.choose(sp);
    await settle();
    assert.equal(p.body.one('ZBM_middle').one('ZBM_boxes'), null);
    const gap = rows() - under;
    assert.ok(gap > pane - 2.1 && gap < pane + 2.1, `${gap.toFixed(1)}rem more without a pane of ${pane.toFixed(1)}`);
});

test('the page: which pairs are close kin there goes by the species\' own settings', async () => {
    const p = open(), model = buildKinModel(normalizeSnapshot(p.z.snap));
    const [un, niece] = Array.from(model.groups.keys()).flatMap(h => breedingPairsIn(model, h, 'Wolf', p.z.info.Wolf))[0], sister = p.z.snap.animals.find(a => a.species === 'Wolf' && a.guid !== un.guid && a.guid !== niece.guid);
    const edit = (a, over) => Object.assign(p.z.snap.animals.find(x => x.guid === a.guid), over);
    const genes = Object.assign({}, un.genes, { F: 'ABABABBABABA', I: 'ABABABBABABA' });
    for (const a of p.z.snap.animals) a.par = [];
    edit(un, { par: ['gA', 'gB'], genes });
    edit(sister, { par: ['gA', 'gB'] });
    edit(niece, { par: [sister.guid, 'gC'], genes });
    p.button().onClick();
    p.on.ZBM_Zoo({ key: 'k' });
    p.snapshot();
    await settle();
    p.mod.main.choose('Wolf');
    await settle();
    const pairs = (key, value) => { p.mod.settings().set('Wolf', key, value); p.mod.main.draw(); return Number(p.body.one('ZBM_boxes').all('ZBM_boxHead')[2].text().match(/of (\d+) pairs?$/)[1]); };
    const all = pairs('kin', 0.25);         // an uncle and his niece are 1/8
    assert.ok(all > 0);
    assert.deepEqual([pairs('kin', 1 / 16), pairs('tune.kinRule', 'genes')], [all - 1, all]);
});

test('a habitat unticked on the page while a run goes on: nobody else is moved there', async () => {
    const p = await opened();
    const lions = p.z.snap.animals.filter(a => a.species === 'Lion' && a.hab === '1').slice(0, 2);
    assert.equal(lions.length, 2);
    const run = { species: 'Lion', kind: 'manual', at: 853, start: 1, end: null, ended: null, held: [], notes: [], moves: lions.map(a => ({ id: String(a.id), guid: a.guid, name: a.name, from: 'Habitat 1', to: 'Habitat 3', why: '', state: 'planned' })) };
    p.mod.runner.start({ run, todo: lions.map(a => ({ id: String(a.id), guid: a.guid, to: '3' })), check: () => null });
    p.mod.main.choose('Lion');
    await settle();
    p.body.one('ZBM_right').all('ZBM_setting')[0].one('ZBM_drop').fire('click');
    p.body.one('ZBM_list').all('ZBM_listRow').find(r => r.text() === 'Habitat 3').fire('click');
    await p.moved();
    p.tick(1500);
    await settle();
    assert.deepEqual([p.moves.length, run.ended, run.moves.map(m => m.note || m.state)], [1, 'done', ['moved', 'You unticked that habitat']]);
});

test('the page: a list that is open when the panel is drawn anew keeps its tooltips beside the panel', async () => {
    // a box no longer on the page reads 0, as in a browser
    const here = e => { while (e && !e.isBody) e = e.parentNode; return !!e; };
    const p = await opened({ boxOf: e => (!here(e) ? null : e.classList.contains('ZBM_rightPanel') || e.classList.contains('ZBM_panel') ? { left: 1400, top: 100, width: 400, height: 900 } : null) });
    p.body.isBody = true;
    p.doc.body.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1920, bottom: 1080, width: 1920, height: 1080 });
    p.mod.main.choose(p.z.species[0]);
    await settle();
    p.press('More settings');
    p.body.one('ZBM_right').all('ZBM_inline').find(r => r.text().startsWith('Make-up')).one('ZBM_drop').fire('click');
    const right = () => { p.doc.layOut({ children: [p.body] }); p.body.one('ZBM_list').all('ZBM_listRow')[0].fire('mouseenter'); return p.doc.body.one('ZBM_tip').style.right; };
    assert.equal(right(), '524px');
    p.snapshot();
    await settle();
    assert.equal(right(), '524px', 'after a new herd');
});

test('a species that lives in no habitat: the card asks to pick one, on Auto too, and a pick sets Auto going at once', async () => {
    const p = open({ slot: { zoos: { f_hub_1: { saved: 1, text: JSON.stringify({ auto: { v: 2, sp: { Wolf: { on: true, every: 3 } } } }) } } } });
    for (const a of p.z.snap.animals) if (a.species === 'Wolf') Object.assign(a, { hab: '', lt: 'trade' });
    p.on.ZBM_Zoo({ key: 'f_hub_1' });
    await settle();
    p.later(SETTLE_MS);
    p.tick(TICK_MS);
    await settle();
    await seen(p);
    p.button().onClick();
    await seen(p);
    p.mod.main.choose('Wolf');
    await settle();
    const nowhere = /It lives in no habitat yet: pick one under Habitats/;
    assert.match(middle(p), nowhere);
    assert.ok(!/No runs yet/.test(middle(p)));
    const set = p.body.one('ZBM_right').all('ZBM_setting')[0];
    assert.equal(set.text(), 'Habitats None: pick one');
    assert.deepEqual([runsOf(p).length, !!p.mod.planner.job()], [0, false]);
    set.one('ZBM_drop').fire('click');
    p.body.one('ZBM_list').all('ZBM_listRow')[0].fire('click');
    await seen(p);
    assert.ok(!nowhere.test(middle(p)));
    assert.equal(runsOf(p).length, 1, 'planned now, not after ten minutes');
});

test('the page: a tick keeps the habitat one is on its way to; one it lives in can be unticked though it doesn\'t suit it', async () => {
    const p = await opened();
    p.z.snap.habs.push({ id: '77', name: 'Lonely Pen', hid: 'h77' });
    p.z.dest.habitats.push({ id: '77', name: 'Lonely Pen' });
    p.z.dest.bySpecies.Lion[3] = { ok: false, reason: 'the water is saltwater' };
    p.snapshot();
    const lion = p.z.snap.animals.find(a => a.species === 'Lion' && a.hab === '1');
    p.mod.runner.sent = () => [{ id: String(lion.id), to: '77' }];
    p.mod.main.choose('Lion');
    await settle();
    const set = () => p.body.one('ZBM_right').all('ZBM_setting')[0].text();
    assert.equal(set(), 'Habitats Habitat 1, Habitat 3, Lonely Pen');
    p.body.one('ZBM_right').all('ZBM_setting')[0].one('ZBM_drop').fire('click');
    p.body.one('ZBM_list').all('ZBM_listRow').find(r => r.text() === 'Habitat 3').fire('click');
    assert.equal(set(), 'Habitats Habitat 1, Lonely Pen');
});

test('the page: two runs at one park date (the game paused) are told apart', async () => {
    const z = makeZoo(1);
    const at = 71 * 12 + 1.5, sp = z.species[0];
    const runs = [runAt(sp, at, { kind: 'manual', start: 1000, moves: [move('First', 'moved')] }), runAt(sp, at, { kind: 'manual', start: 2000, moves: [move('Second', 'moved')] })];
    const p = await opened({ slot: { zoos: { k: { saved: 1, text: JSON.stringify({ runs }) } } } });
    p.mod.main.choose(sp);
    const card = () => p.body.one('ZBM_card').all('ZBM_move').map(r => r.text()).join();
    assert.match(card(), /Second/);
    p.body.one('ZBM_middle').all('ZBM_tableRow').at(-1).fire('click');
    assert.match(card(), /First/);
});

test('the page: closed and opened again quickly, one round of date asks goes on; a plan\'s progress goes on too', async () => {
    const p = await opened();
    for (let i = 0; i < 6; i++) p.button().onClick();       // shut, open, three times
    await settle();
    assert.equal(p.timers(DATE_MS), 1);
    const before = p.asked.filter(k => k === 'zoo').length;
    p.tick(DATE_MS);
    await settle();
    assert.equal(p.asked.filter(k => k === 'zoo').length, before + 1);
    const sp = p.z.species[0];
    p.mod.main.choose(sp);
    const going = p.mod.main.plan(sp);
    p.button().onClick();
    assert.equal(p.timers(PROGRESS_MS), 0);
    p.button().onClick();
    p.mod.planner.job().progress = 0.5;
    p.tick(PROGRESS_MS);
    assert.match(p.body.one('ZBM_middle').text(), /Planning… 50%/);
    assert.equal(p.timers(PROGRESS_MS), 1);
    await going;
});

test('the page: several changes at once are saved once', async () => {
    const p = await opened();
    p.mod.main.choose(p.z.species[0]);
    for (const words of ['1 month', '6 months', '1 year']) p.press(words);
    assert.equal(p.timers(SAVE_MS), 1);
    p.tick(SAVE_MS);
    await settle();
    assert.equal(JSON.parse(p.disk.slot.zoos.k.text).auto.sp[p.z.species[0]].every, 12);
});

test('the page: the zoo closing drops the plan being made', async () => {
    const p = await opened();
    const sp = p.z.species[0];
    p.mod.main.choose(sp);
    const going = p.mod.main.plan(sp);
    p.page.hide('world');
    assert.deepEqual(await going, { why: 'stopped' });
    p.page.show();
    assert.equal(p.mod.main.state().plans.size, 0);
    assert.doesNotMatch(p.body.one('ZBM_middle').text(), /Planned|Planning/);
});

test('the page: new data never takes a button from under a press; it is drawn when the button is let go, or after a second', async () => {
    const p = await opened();
    p.mod.main.choose(p.z.species[0]);
    await settle();
    const main = p.body.one('ZBM_main'), button = () => p.body.one('ZBM_right').all('BEAST_button').find(b => b.text() === 'Run program');
    const first = button();
    main.fire('mousedown');
    p.snapshot();
    p.tick(DATE_MS);
    await settle();
    assert.equal(button(), first, 'held back while the button is down');
    main.fire('mouseup');
    assert.equal(button(), first, 'the click comes after the release');
    p.tick(0);
    assert.notEqual(button(), first, 'then drawn');
    assert.equal(p.timers(PRESS_MS), 0);
    // let go outside the page: no mouseup comes
    const second = button();
    main.fire('mousedown');
    p.snapshot();
    assert.equal(button(), second);
    p.tick(PRESS_MS);
    assert.notEqual(button(), second);
    // an answer about the species draws nothing while its facts aren't on screen
    const third = button();
    p.mod.main.choose(p.z.species[1]);
    const fresh = button();
    assert.notEqual(fresh, third);
    await settle();
    assert.equal(button(), fresh);
});

// opened on a zoo with its data there; a plan made for the first species (from `from` on) that has moves enough
async function planned(p, least = 2, from = 0) {
    for (const sp of p.z.species.slice(from)) {
        p.mod.main.choose(sp);
        const r = await p.mod.main.plan(sp);
        if (r.run && r.todo.filter(t => !t.wait).length >= least) return Object.assign(r, { sp });
        if (r.run) p.mod.main.state().plans.has(sp) && p.press('Discard');
    }
    assert.fail('no plan with moves');
}
async function ready(over) {
    const p = open(over);
    p.button().onClick();
    p.on.ZBM_Zoo({ key: 'f_hub_1' });
    p.snapshot();
    await settle();
    return p;
}
const middle = p => p.body.one('ZBM_middle').text();
const PAUSE_MS = 1500;

test('Move now: the moves are asked of the game one by one, the card follows them, Stop ends the run, the record is kept', async () => {
    const p = await ready();
    const { sp, run, todo } = await planned(p, 2);
    const n = run.moves.length;
    p.press('Move now');
    assert.deepEqual([p.moves.length, p.moves[0].slice(1)], [1, [todo[0].id, todo[0].guid, todo[0].to]]);
    assert.match(middle(p), new RegExp(`Manual 0 of ${n} · under a minute so far Stop`));
    assert.equal(p.body.one('ZBM_middle').all('ZBM_now').length, 1);
    assert.deepEqual(p.body.one('ZBM_speciesWell').all('ZBM_group').map(g => g.text()), ['Moving animals', 'Manual']);
    assert.equal(p.press('Run program'), 0, 'not while its animals are moved');
    await p.moved(false, 'No keeper can reach that habitat');
    assert.match(middle(p), /No keeper can reach/);
    p.tick(PAUSE_MS);
    assert.equal(p.moves.length, 2);
    // the page shut meanwhile: the run goes on
    p.page.hide();
    await p.moved();
    p.button().onClick();
    await settle();
    assert.match(middle(p), new RegExp(`1 of ${n}`));
    if (!run.ended) p.press('Stop');
    assert.match(middle(p), n > 2 ? new RegExp(`stopped, 1 of ${n} moved`) : /1 moved/);
    assert.ok(p.body.one('ZBM_middle').all('ZBM_move').length >= n, 'the card stays open: Stop is in its head, which folds it');
    const stored = JSON.parse(p.disk.slot.zoos.f_hub_1.text).runs;
    assert.deepEqual([stored.length, stored[0].species, stored[0].ended], [1, sp, n > 2 ? 'stopped' : 'done']);
    // back after a restart, on its card
    const again = await ready({ slot: p.disk.slot });
    again.mod.main.choose(sp);
    assert.match(middle(again), n > 2 ? new RegExp(`stopped, 1 of ${n} moved`) : /1 moved/);
});

test('Bring from storage: one visit for a species or for all, the counts after it, no second one meanwhile', async () => {
    const p = open({ storage: { Wolf: ['w1', 'w2'], Lion: ['l1'] } });
    await settle();
    p.on.ZBM_Zoo({ key: 'f_hub_1' });
    p.page.show();
    p.snapshot();
    await settle();
    const button = words => p.body.all('BEAST_button').find(b => b.text() === words);
    const off = words => button(words).classList.contains('BEAST_disabled');
    assert.match(p.body.one('ZBM_right').text(), /In storage Adults 3 Species 2 Bring all from storage/);
    p.press('Bring all from storage');
    assert.deepEqual(p.fetches, [['f1', '0', 'Lion:l1,Wolf:w1,Wolf:w2']], 'the player\'s own: while the zoo is paused too');
    assert.equal(off('Bring all from storage'), true, 'one visit at a time');
    p.storage.Lion = [];
    p.storage.Wolf = ['w2'];
    const { leave, hist } = p.mod.settings().ledger;
    Object.assign(leave, { l1: 1, w2: 1 });
    Object.assign(hist, { l1: [['Habitat 1', '', 71]], w2: [['Habitat 1', '', 71]] });
    const before = p.refreshed();
    p.on.ZBM_Fetched('f1', 'l1=900,w1=901', '');
    await settle();
    assert.ok(p.refreshed() > before, 'the herd is read again');
    assert.deepEqual([leave, Object.keys(hist)], [{ w2: 1 }, ['w2']], 'Auto had sent it away, within the year: the player brought it, so Auto may use it again');
    assert.match(p.body.one('ZBM_right').text(), /In storage Adults 1 Species 1 Bring all from storage/);
    assert.equal(off('Bring all from storage'), false);
    assert.match(p.body.one('ZBM_right').text(), /2 of 3 came$/);
    assert.ok(p.reports.some(r => /from storage: 2 of 3 in/.test(r)));
    // one species; another has none, and no button
    p.mod.main.choose('Wolf');
    p.press('Bring 1 from storage');
    assert.deepEqual(p.fetches[1], ['f2', '0', 'Wolf:w2']);
    p.on.ZBM_Fetched('f2', '', 'Animal Storage didn\'t open');
    await settle();
    assert.equal(off('Bring 1 from storage'), false, 'it can be tried again');
    assert.match(p.body.one('ZBM_right').text(), /Animal Storage didn't open$/, 'and why, where it was pressed');
    assert.ok(p.reports.some(r => /warn from storage: 0 of 1 in .*: Animal Storage didn't open/.test(r)));
    p.mod.main.choose('Lion');
    assert.ok(!p.body.all('BEAST_button').some(b => /^Bring/.test(b.text())));
    assert.ok(!/didn't open/.test(p.body.one('ZBM_right').text()));
});

// a zoo with four very good wolves in storage, and a Manual plan that picked some (mine)
async function plannedWithStored() {
    setPref(STORED_PREF, true);
    const genes = { F: 'ABCDEFGHIJAB', I: 'CDEFGHIJABCD', S: 'A'.repeat(12), L: 'A'.repeat(12) };
    const p = open({ storage: { Wolf: ['u0', 'u1', 'u2', 'u3'] }, stock: { Wolf: { animals: [0, 1, 0, 1].map((sex, i) => ({ guid: `u${i}`, name: `Stored${i}`, sex, maturity: 2, genes, par: [] })), anc: {} } } });
    await settle();
    p.on.ZBM_Zoo({ key: 'f_hub_1' });
    p.page.show();
    p.snapshot();
    await settle();
    p.mod.main.choose('Wolf');
    const r = await p.mod.main.plan('Wolf');
    setPref(STORED_PREF, false);
    const mine = r.todo.filter(t => t.id.startsWith('stored:'));
    assert.ok(mine.length);
    return { p, r, mine };
}

test('Plan with stored animals: the visit fails, so nothing moves and the card says why', async () => {
    const { p, r, mine } = await plannedWithStored();
    assert.ok(r.todo.length > mine.length, 'others were to move too');
    p.press('Move now');
    p.on.ZBM_Fetched(p.fetches[0][0], '', 'This zoo has no trade centre');
    await settle();
    p.tick(1500);
    await settle();
    assert.deepEqual([p.moves.length, p.fetches.length, p.mod.runner.going().length], [0, 1, 0]);
    assert.match(p.body.one('ZBM_middle').text(), new RegExp(`refused, 0 of ${r.todo.length} moved`));
    assert.match(p.body.one('ZBM_middle').text(), /Storage Habitat \d This zoo has no trade/, 'on the row of each');
    // a species on Auto says that storage is left out now, until a visit works: here the player's own
    setPref(STORED_PREF, true);
    const line = /Auto leaves storage out$/;
    assert.ok(!line.test(p.body.one('ZBM_right').text()), 'it is on Manual');
    p.mod.settings().set('Wolf', 'on', true);
    p.mod.main.choose('Lion');
    assert.ok(!line.test(p.body.one('ZBM_right').text()));
    p.mod.main.choose('Wolf');
    assert.match(p.body.one('ZBM_right').text(), line);
    assert.ok((await p.mod.planner.plan('Wolf', 'auto')).todo.every(t => !t.id.startsWith('stored:')));
    p.press('Bring 4 from storage');
    p.storage.Wolf = ['u1', 'u2', 'u3'];
    p.on.ZBM_Fetched(p.fetches[1][0], 'u0=900', '');
    await settle();
    assert.equal(p.mod.planner.shut(), null);
    p.mod.main.choose('Lion');
    p.mod.main.choose('Wolf');
    assert.ok(!line.test(p.body.one('ZBM_right').text()));
    setPref(STORED_PREF, false);
});

test('Plan with stored animals: one of them isn\'t there any more, so Auto\'s next plan leaves it out', async () => {
    const { p, mine } = await plannedWithStored();
    const [gone, ...rest] = mine.map(t => t.guid);
    p.press('Move now');
    p.on.ZBM_Fetched(p.fetches[0][0], rest.map((g, i) => `${g}=${900 + i}`).join(','), rest.length ? '' : 'No longer in storage');
    await settle();
    setPref(STORED_PREF, true);
    const has = async kind => (await p.mod.planner.plan('Wolf', kind)).todo.some(t => t.guid === gone);
    assert.deepEqual([await has('auto'), await has('manual')], [false, true]);
    setPref(STORED_PREF, false);
});

test('Plan with stored animals: a Manual plan names Storage, Move now fetches first, and the moves go on', async () => {
    const { p, r, mine } = await plannedWithStored();
    const row = p.body.all('ZBM_tableRow').find(x => /^Stored/.test(x.text()));
    assert.match(row.text(), /Stored\d Storage Habitat \d/);
    assert.match(p.body.one('ZBM_middle').text(), /ages for stored animals/);
    p.press('Move now');
    assert.deepEqual([p.moves.length, p.fetches.length, p.fetches[0][1]], [0, 1, '1'], 'a run\'s visit: not while the zoo is paused');
    assert.deepEqual(p.fetches[0][2].split(',').sort(), mine.map(t => `Wolf:${t.guid}`).sort());
    const here = mine.map((t, i) => [t.guid, String(900 + i)]);
    p.mod.planner.noVisit('Animal Storage didn\'t open');
    assert.match(p.body.one('ZBM_right').text(), /In storage 4/);
    p.storage.Wolf = p.storage.Wolf.filter(g => !here.some(([guid]) => guid === g));
    p.on.ZBM_Fetched(p.fetches[0][0], here.map(x => x.join('=')).join(','), '');
    await settle();
    assert.match(p.body.one('ZBM_right').text(), new RegExp(`In storage ${4 - here.length}`), 'the count is asked anew');
    setPref(STORED_PREF, true);
    assert.equal(p.mod.planner.shut(), null, 'a visit works again, so Auto may plan with storage');
    setPref(STORED_PREF, false);
    for (const [guid, id] of here) p.z.snap.animals.push(Object.assign(clone(p.z.snap.animals.find(a => a.species === 'Wolf')), { id, key: `animal_${id}`, guid, name: guid, hab: '', lt: 'trade', par: [], mates: [] }));
    p.snapshot();
    await settle();
    p.tick(1500);
    await settle();
    for (let i = 0; i < r.todo.length + 2; i++) {
        if (p.moves.length) await p.moved();
        p.tick(1500);
        await settle();
    }
    for (const [guid, id] of here) assert.ok(p.moves.some(m => m[1] === id && m[2] === guid), `${guid} moved by its entity id`);
    assert.equal(p.disk.slot.zoos.f_hub_1.text.includes('stored:'), false, 'nothing of the plan\'s own ids is kept');
});

test('a plan out of date: the card says what changed, and Plan again takes the place of Move now', async () => {
    const p = await ready();
    const { sp, todo } = await planned(p, 1);
    const a = p.z.snap.animals.find(x => String(x.id) === todo[0].id);
    const name = p.mod.herd.model().animals.get(todo[0].id).name;
    a.preg = true;
    p.snapshot();
    await settle();
    assert.match(middle(p), new RegExp(`Out of date Discard Plan again ${name} is pregnant`));
    assert.equal(p.moves.length, 0);
    a.preg = false;
    p.snapshot();
    await settle();
    assert.match(middle(p), /Planned, nothing moved yet .*Move now/, 'and fits again when it is as it was');
    p.press('Average young');
    assert.match(middle(p), /Out of date Discard Plan again Its settings have changed/);
    p.press('Plan again');
    assert.match(middle(p), /Planning…/);
    while (p.mod.planner.job()) await settle();
    await settle();
    assert.doesNotMatch(middle(p), /Out of date/);
    assert.ok(p.mod.main.state().plans.has(sp));
});

test('which settings a plan depends on: what it aims at and where it may go, not when Auto runs', async () => {
    const p = await ready();
    const s = p.mod.settings(), model = p.mod.herd.model(), sp = p.z.species[0];
    const print = () => s.planPrint(sp, model);
    const changes = { on: true, every: 12, step: 0, trade: false, thin: false, fill: 'core', ratio: '1:*', kin: 0.25, 'tune.goal': 'average' };
    const counted = Object.keys(changes).filter(k => {
        const was = [print(), s.get(sp, k)];
        s.set(sp, k, changes[k]);
        assert.notEqual(s.get(sp, k), was[1], `${k} changed`);
        return print() !== was[0];
    });
    assert.deepEqual(counted, ['step', 'trade', 'thin', 'fill', 'ratio', 'kin', 'tune.goal']);
    let was = print();
    s.toggleHabitat(sp, model, p.z.snap.habitats[0].id);
    assert.notEqual(print(), was);
    was = print();
    s.togglePin(model, p.z.snap.animals.find(a => a.species === sp).id);
    assert.notEqual(print(), was);
});

test('a second species\' Move now waits for the first; Discard takes it back', async () => {
    const p = await ready();
    const one = await planned(p, 1);
    p.press('Move now');
    const two = await planned(p, 1, p.z.species.indexOf(one.sp) + 1);
    p.press('Move now');
    assert.match(middle(p), new RegExp(`Waits for ${one.sp} to finish Discard`));
    assert.equal(p.body.one('ZBM_middle').all('BEAST_button').some(b => b.text() === 'Move now'), false);
    assert.equal(p.moves.length, 1);
    p.press('Discard');
    assert.equal(p.mod.main.state().plans.has(two.sp), false);
    assert.equal(p.mod.runner.ahead(two.run), null);
});

test('a run a quit left open is ended as the zoo opens again, and saved', async () => {
    const p = await ready();
    const { sp } = await planned(p, 1);
    p.press('Move now');
    await settle();
    const left = clone(p.disk.slot);
    assert.equal(JSON.parse(left.zoos.f_hub_1.text).runs[0].ended, null);
    const again = await ready({ slot: left });
    again.mod.main.choose(sp);
    assert.match(middle(again), /stopped, 0 of \d+ moved/);
    again.tick(SAVE_MS);
    await settle();
    assert.equal(JSON.parse(again.disk.slot.zoos.f_hub_1.text).runs[0].ended, 'stopped');
});

test('the zoo closes mid-run: the run is ended as stopped', async () => {
    const p = await ready();
    await planned(p, 1);
    p.press('Move now');
    p.page.hide('world');
    await settle();
    assert.equal(JSON.parse(p.disk.slot.zoos.f_hub_1.text).runs[0].ended, 'stopped');
});

// ----- Auto (Z6), with the real planner
// the zoo a minute after it loaded, its data there, the page not opened; `on`: the species on Auto
async function autoZoo(on, over = {}) {
    const data = Object.assign({ auto: { v: 2, sp: Object.fromEntries(on.map(sp => [sp, { on: true, every: 3 }])) } }, over.data);
    const p = open({ slot: over.slot || { zoos: { f_hub_1: { saved: 1, text: JSON.stringify(data) } } } });
    p.on.ZBM_Zoo({ key: 'f_hub_1' });
    await settle();
    p.later(SETTLE_MS);
    p.tick(TICK_MS);
    await settle();
    return p;
}
const runsOf = p => p.mod.zoo.data().runs || [];
async function idle(p) {
    for (let i = 0; i < 200 && p.mod.planner.job(); i++) await settle();
    await settle();
}
// the herd read twice, so every move made shows; then what Auto does next is planned
async function seen(p) {
    p.snapshot();
    await settle();
    p.snapshot();
    await settle();
    await idle(p);
}
// the moves of the run going on (at most so many), each made by the game, its animal put where it was sent
async function play(p, most = 60) {
    for (let n = 0; n < most; n++) {
        const m = p.moves[p.moves.length - 1];
        if (!m || m.done) return;
        m.done = true;
        const a = p.z.snap.animals.find(x => String(x.id) === m[1]);
        a.hab = m[3] === 'trade' ? '' : m[3];
        a.lt = m[3] === 'trade' ? 'trade' : 'habitat';
        await p.moved();
        p.tick(PAUSE_MS);
        await settle();
    }
}

test('Auto: with the page never opened, every species\' run is planned, moved and kept, one after another', async () => {
    const z = makeZoo(1);
    const p = await autoZoo(z.species);
    assert.equal(p.page.isShown(), false);
    for (let n = 0; n < 60 && runsOf(p).filter(r => r.ended).length < z.species.length; n++) {
        await seen(p);
        await play(p);
        p.later(TICK_MS);
        p.tick(TICK_MS);
        await settle();
    }
    const runs = runsOf(p);
    assert.deepEqual([runs.length, runs.every(r => r.kind === 'auto' && r.ended)], [z.species.length, true]);
    const made = runs.filter(r => r.moves).flatMap(r => r.moves.filter(m => m.state === 'moved'));
    assert.ok(made.length > 2, `${made.length} moves`);
    const { ledger } = p.mod.settings();
    assert.ok(z.species.every(sp => ledger.sp[sp].next === 853.5 + 3 || ledger.sp[sp].next === 71 * 12 + 1.5 + 3), JSON.stringify(ledger.sp));
    // what it moved stays put for a year: no next plan of Auto moves it, whatever it would gain
    assert.deepEqual(new Set(Object.keys(ledger.hist)), new Set(made.map(m => m.guid)));
    assert.deepEqual(p.reports.filter(r => /error|fail|warn/.test(r)), []);
    const kept = JSON.parse(p.disk.slot.zoos.f_hub_1.text);
    assert.deepEqual([kept.runs.length, Object.keys(kept.auto.hist).length], [runs.length, made.length]);
    // opened afterwards: every run on the timeline, the card of one that moved animals
    p.button().onClick();
    await seen(p);
    const marks = p.body.one('ZBM_lanes').all('ZBM_mark').map(m => m.text());
    assert.equal(marks.filter(Boolean).reduce((n, t) => n + Number(t), 0), made.length);
    assert.match(middle(p), /Auto \d+ moved/);
});

test('Run now: no plan to look over, its moves are asked of the game at once; the card and the panel follow', async () => {
    const z = makeZoo(1);
    const p = await ready();
    const { sp } = await planned(p, 2);
    p.press('Auto');
    assert.equal(p.mod.main.state().plans.has(sp), false, 'turning Auto on drops the plan to look over');
    await settle();
    const right = () => p.body.one('ZBM_right').text();
    p.press('Run now');
    assert.equal(p.press('Run now'), 0, 'pressed once');
    assert.match(right(), /Next run Now/);
    p.snapshot();
    await settle();
    assert.match(middle(p), /Run now Planning… \d+% Stop/);
    assert.equal(p.body.one('ZBM_speciesWell').all('ZBM_spStatus').some(s => s.text() === 'planning'), true);
    p.mod.main.choose(null);
    assert.match(right(), new RegExp(`Running ${sp} planning`));
    p.mod.main.choose(sp);
    await idle(p);
    assert.equal(p.moves.length, 1);
    assert.match(middle(p), /Run now 0 of \d+ · under a minute so far Stop/);
    assert.match(right(), /Next run Y71 Summer/);
    p.press('Auto');
    await p.moved();
    assert.match(middle(p), /stopped, 1 of \d+ moved/, 'turned off: the run ends after the move in hand');
    assert.ok(z.species.includes(sp));
});

test('a run Auto was making when the zoo closed is ended as it comes back, with the page never opened, and made anew', async () => {
    const p = await autoZoo([makeZoo(1).species[0]]);
    const sp = p.z.species[0];
    p.snapshot();
    await idle(p);
    const open = runsOf(p)[0];
    assert.ok(open && !open.ended, 'a run goes on');
    // the game ends at once: what was saved as the run began
    const back = await autoZoo([], { slot: clone(p.disk.slot) });
    await seen(back);
    const runs = runsOf(back);
    assert.deepEqual([runs[0].ended, runs[0].start, runs.length, runs[1].species, back.moves.length], ['stopped', open.start, 2, sp, 1]);
    // closed properly, the same
    p.page.hide('world');
    await settle();
    assert.deepEqual([JSON.parse(p.disk.slot.zoos.f_hub_1.text).runs[0].ended, p.mod.settings().of(sp).next], ['stopped', 0]);
});

test('a quit after two moves: those animals keep their year\'s hold, so the run made anew leaves them where they are', async () => {
    const z = makeZoo(1);
    let moved = 0;
    for (const sp of z.species) {
        const p = await autoZoo([sp]);
        p.snapshot();
        await idle(p);
        const run = runsOf(p)[0];
        if (run.ended || run.moves.length < 3) continue;
        await play(p, 2);
        const gone = run.moves.filter(m => m.state === 'moved');
        assert.equal(gone.length, 2);
        assert.deepEqual(Object.keys(p.mod.settings().ledger.hist).sort(), gone.map(m => m.guid).sort());
        // the game ends at once: what was saved as the run began, and the animals where they are
        const back = await autoZoo([], { slot: clone(p.disk.slot) });
        back.z.snap.animals = clone(p.z.snap.animals);
        await seen(back);
        const [was, anew] = runsOf(back);
        assert.deepEqual([was.ended, was.moves.filter(m => m.state === 'moved').map(m => m.guid), anew.species], ['stopped', gone.map(m => m.guid), sp]);
        const { hist, leave } = back.mod.settings().ledger;
        assert.deepEqual(Object.keys(hist).sort(), gone.map(m => m.guid).sort(), 'held, though the quit lost what was noted');
        assert.deepEqual(Object.keys(leave).sort(), gone.filter(m => m.to === 'Trade centre').map(m => m.guid).sort());
        assert.deepEqual((anew.moves || []).filter(m => hist[m.guid]).map(m => m.name), [], `${sp}: none moved again`);
        moved += 1;
    }
    assert.ok(moved > 0, 'a run of three moves or more');
});

test('All species: opened on Auto\'s last run that moved animals; the breeding season it waits for, on its lane and in the panel', async () => {
    const z = makeZoo(1);
    const [a, b] = z.species;
    const quiet = { v: 1, species: b, kind: 'auto', at: 852, start: 5, end: 6, ended: 'nothing', why: 'its group breeds', until: 858 };
    const p = await autoZoo([], { data: { auto: { v: 2, sp: { [a]: { on: true, every: 3, next: 856 }, [b]: { on: true, every: 3, next: 855 } } }, runs: [runAt(a, 851), quiet] } });
    p.button().onClick();
    await seen(p);
    assert.match(middle(p), new RegExp(`${a} Y70 Winter · Auto 1 moved`));
    const right = p.body.one('ZBM_right').text();
    assert.match(right, new RegExp(`Next ${b} Y71 Summer ${a} Y71 Summer Waiting ${b} breeding season`));
    assert.equal(p.body.one('ZBM_lanes').all('ZBM_wait').length, 1);
});

test('a move on its way holds its habitat in the next species\' plan, through the whole page', async () => {
    const p = await ready();
    const { todo } = await planned(p, 1);
    p.press('Move now');
    await p.moved();
    const [sent] = p.mod.runner.sent();
    assert.deepEqual([sent.id, sent.to], [todo[0].id, todo[0].to]);
    let asked = 0;
    const real = p.mod.runner.sent;
    p.mod.runner.sent = () => { asked += 1; return real(); };
    await p.mod.planner.plan(p.z.species[2], 'auto');
    assert.equal(asked, 3, 'where it may go, told to the game and to the planner, and who is there');
});

test('Thin out now on a Manual species: its plan to look over, then its moves; Plan again thins out again', async () => {
    const p = await ready();
    p.mod.main.choose('Wolf');
    await settle();
    p.press('Thin out now');
    await settle();
    assert.match(middle(p), /Y71 Spring Thin out Planned, nothing moved yet · 4 moves Discard Move now/);
    assert.equal(p.moves.length, 0);
    const disabled = words => p.body.all('BEAST_button').find(b => b.text() === words).classList.contains('BEAST_disabled');
    assert.deepEqual([disabled('Thin out now'), disabled('Run program')], [true, true], 'one plan a species');
    const a = p.z.snap.animals.find(x => String(x.id) === p.mod.main.state().plans.get('Wolf').todo[0].id);
    a.preg = true;
    p.snapshot();
    await settle();
    p.press('Plan again');
    await settle();
    assert.match(middle(p), /Thin out Planned, nothing moved yet · \d+ moves?/);
    assert.equal(p.mod.main.state().plans.get('Wolf').run.kind, 'thin');
    p.press('Move now');
    await settle();
    await play(p);
    const [run] = p.mod.zoo.data().runs;
    assert.deepEqual([run.kind, run.ended, run.moves.every(m => m.state === 'moved' && m.to === 'Trade centre')], ['thin', 'done', true]);
    assert.match(middle(p), /Thin out \d+ moved/);
    p.mod.main.choose(null);
    assert.match(middle(p), /No species on Auto No runs yet$/, 'All species is about Auto');
    // nobody to send away: the card says why
    p.mod.main.choose('Lion');
    await settle();
    p.press('Thin out now');
    await settle();
    assert.match(middle(p), /Thin out Planned, nothing to move Discard Move now .*No habitat has more adults than the room kept for them/);
    assert.equal(disabled('Move now'), true);
});

test('Thin out now on an Auto species: at once, on its lane, and its next run stays where it was', async () => {
    const p = await autoZoo(['Wolf'], { data: { auto: { v: 2, sp: { Wolf: { on: true, every: 12, next: 860 } } } } });
    p.button().onClick();
    await seen(p);
    p.mod.main.choose('Wolf');
    const next = () => p.body.one('ZBM_right').text().match(/Next run (Y\d+ \w+)/)[1];
    assert.deepEqual([next(), p.moves.length], ['Y71 Autumn', 0]);
    p.press('Thin out now');
    await settle();
    await seen(p);
    assert.ok(p.moves.length > 0, 'nothing to look over');
    assert.equal(next(), 'Y71 Autumn', 'while it goes on too');
    await play(p);
    const [run] = runsOf(p);
    assert.deepEqual([run.kind, run.ended, p.mod.settings().of('Wolf').next], ['thin', 'done', 860]);
    assert.deepEqual(p.body.one('ZBM_lanes').all('ZBM_mark').map(m => m.text()).filter(Boolean), [String(run.moves.length)]);
    p.mod.main.choose(null);
    assert.match(middle(p), /Wolf Y71 Spring · Thin out \d+ moved/, 'All species opens on it');
});

test('Thin out now leaves what is told of the schedule: the next run, while it waits its turn too, and the breeding season\'s wait', async () => {
    const waits = { v: 1, species: 'Wolf', kind: 'auto', at: 852, start: 5, end: 6, ended: 'nothing', why: 'its group breeds', until: 858 };
    const p = await autoZoo([], { data: { auto: { v: 2, sp: { Wolf: { on: true, every: 12, next: 860 } } }, runs: [waits] } });
    p.button().onClick();
    const a = p.z.snap.animals.find(x => x.species === 'Wolf' && x.juv);
    a.moving = true;
    await seen(p);
    p.mod.main.choose('Wolf');
    p.press('Thin out now');
    await settle();
    await seen(p);
    const right = () => p.body.one('ZBM_right').text();
    const told = async () => {
        p.mod.main.choose(null);
        assert.match(right(), /Next Wolf Y71 Autumn/);
        assert.match(right(), /Waiting Wolf /);
        assert.equal(p.body.one('ZBM_lanes').all('ZBM_wait').length, 1);
        p.mod.main.choose('Wolf');
        assert.match(right(), /Next run Y71 Autumn/);
    };
    assert.deepEqual([p.mod.auto.stateOf('Wolf'), p.moves.length], [{ held: p.mod.herd.model().animals.get(String(a.id)).name }, 0]);
    await told();
    a.moving = false;
    await seen(p);
    assert.ok(p.moves.length > 0);
    await told();
    await play(p);
    assert.deepEqual(runsOf(p).map(r => [r.kind, r.ended]), [['auto', 'nothing'], ['thin', 'done']]);
    await told();
    assert.equal(p.mod.auto.thins('Wolf'), false);
    // Run now is the schedule's
    p.press('Run now');
    await settle();
    assert.match(right(), /Next run Now/);
});

test('Auto turned on while a Manual plan is being made: the plan is dropped, even one kept with the best so far', async () => {
    const p = await ready();
    const sp = p.z.species[0];
    p.mod.main.choose(sp);
    const { run, todo } = await p.mod.planner.plan(sp, 'manual');
    let give;
    const stopped = [];
    p.mod.planner.plan = () => new Promise(r => { give = r; });
    p.mod.planner.job = () => (give ? { species: sp, kind: 'manual', progress: 0 } : null);
    p.mod.planner.stop = () => stopped.push(sp);
    const going = p.mod.main.plan(sp);
    p.press('Auto');
    assert.deepEqual(stopped, [sp]);
    give({ run, todo });
    give = null;
    await going;
    assert.equal(p.mod.main.state().plans.size, 0);
});

test('the zoo is paused: the run\'s card says so in both views, and goes on when it runs again', async () => {
    const p = await ready();
    const { sp, run } = await planned(p, 2);
    p.press('Move now');
    await p.moved(false, 'paused');
    const told = new RegExp(`0 of ${run.moves.length} · the zoo is paused Stop`);
    assert.match(middle(p), told);
    p.mod.main.choose(null);
    assert.match(middle(p), told);
    p.tick(AGAIN_MS);
    await p.moved();
    assert.match(middle(p), new RegExp(`1 of ${run.moves.length} · under a minute so far Stop`));
    assert.deepEqual([p.moves.length, run.species], [2, sp]);
});
