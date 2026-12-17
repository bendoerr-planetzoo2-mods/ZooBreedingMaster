// The tooltips of the settings and the figures (spec 3.5): each setting that its name doesn't explain has one, each is of a
// setting, a choice or a figure there is, and what they say of the planner is so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./gameface-loader.mjs', import.meta.url);
const load = name => import(new URL(`../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/${name}`, import.meta.url));
const { CHOICE_TIPS, FIGURE_TIPS, MOVE_TIPS, PARTNER_TIP, SETTING_TIPS, THIN_TIP } = await load('tips.js');
const { ADVANCED, MORE, UP_FRONT, createSettings } = await load('settings.js');
const { drawMorePanel, drawSetting, drawSpeciesPanel } = await load('panel.js');
const { createUi } = await load('ui.js');
const { figuresOf } = await load('card.js');
const { Pedigree, buildKinModel, normalizeSnapshot } = await load('kincore.js');
const { PROGRAMME_DEFAULTS, PROGRAMME_STEPS } = await load('kinprogramme.js');
const { PROGRAMME_TUNING } = await load('kinprogtune.js');
const { AUTO_CULL, FILL_STEPS, cullPlan } = await load('kincull.js');
const { fakeDocument } = await import('./helpers/dom.mjs');

const ALL = UP_FRONT.concat(MORE, ADVANCED);
const lines = t => [].concat(t);

test('each setting says what it does, but Breeding goal, whose choices do; none is of a setting or a choice there isn\'t', () => {
    assert.deepEqual(ALL.filter(s => !SETTING_TIPS[s.key]).map(s => s.key), ['tune.goal']);
    assert.deepEqual(Object.keys(SETTING_TIPS).filter(k => k !== 'on' && !ALL.some(s => s.key === k)), []);
    for (const [key, tips] of Object.entries(CHOICE_TIPS)) {
        const s = ALL.find(x => x.key === key);
        assert.deepEqual(Object.keys(tips).filter(id => !s.choices.some(c => String(c.id) === id)), [], key);
    }
    for (const key of ['tune.goal', 'fill', 'step', 'kin', 'tune.kinRule']) assert.deepEqual(ALL.find(s => s.key === key).choices.filter(c => !CHOICE_TIPS[key][c.id]), [], `each choice of ${key}`);
    assert.deepEqual(Object.keys(FIGURE_TIPS), figuresOf({ before: null, after: null }).map(f => f[0]));
});

test('brief: at most two lines, none over 110 letters, no full stop at the end', () => {
    const all = [SETTING_TIPS, FIGURE_TIPS, MOVE_TIPS, { PARTNER_TIP, THIN_TIP }].concat(Object.values(CHOICE_TIPS)).flatMap(Object.values);
    assert.ok(all.length > 45);
    for (const t of all) {
        assert.ok(lines(t).length <= 2 && lines(t).every(l => l.length <= 110 && !l.endsWith('.')), lines(t).join(' / '));
    }
});

test('what they say of the planner is so', () => {
    for (const f of FILL_STEPS.slice(1)) assert.equal(CHOICE_TIPS.fill[f.id], `${Math.round(f.fill * 100)}% of the room`);
    assert.equal(FILL_STEPS[0].fill, 0);
    // Moves, from the fewest to any gain
    assert.deepEqual(PROGRAMME_STEPS.map(s => s.cost), [0.15, 0.08, 0.04, 0]);
    // Join a settled group as Moves: free at Best genetics, else Low
    const low = PROGRAMME_TUNING.find(t => t.key === 'outsiderCost').choices.find(c => c.id === 'low').value.outsiderCost;
    assert.deepEqual(PROGRAMME_STEPS.map(s => (s.outsider == null ? PROGRAMME_DEFAULTS.outsiderCost : s.outsider)), [low, low, low, 0]);
    // Close kin from: a family of four generations
    const an = (guid, par = []) => ({ id: guid, guid, name: guid, species: 'Lion', sex: 0, par });
    const ped = new Pedigree(normalizeSnapshot({ animals: [an('g1'), an('g2'), an('ma', ['g1', 'g2']), an('aunt', ['g1', 'g2']), an('x'), an('y'), an('z'), an('me', ['ma', 'x']), an('half', ['ma', 'y']), an('cousin', ['aunt', 'z']), an('w'), an('child', ['cousin', 'w'])] }));
    const least = id => { const r = ped.relation('me', id); return r.game ? 'always' : r.kinship; };
    assert.deepEqual(['ma', 'half', 'g1', 'aunt', 'cousin', 'child'].map(least), ['always', 'always', 1 / 8, 1 / 8, 1 / 16, 1 / 32]);
});

test('whom Thin out sends from a habitat with room to spare: the ones its tooltip names, and no others', () => {
    // five adults where 20 have room, all of it kept for adults
    const herd = (over = {}) => ['m', 'f', 'g', 'h', 'i'].map((id, i) => Object.assign({ id, guid: `g${id}`, name: id, species: 'Lion', sex: i ? 1 : 0, hab: '1', lt: 'habitat', age: 5,
        genes: { F: 'ABABABBABABA', I: 'ABABABBABABA', S: 'AAAAAAAAAAAA', L: 'AAAAAAAAAAAA' }, fert: { state: 'fertile' } }, over[id]));
    const ages = { maturity: 2, infertility: 12 };
    const sent = (animals, info) => cullPlan(buildKinModel(normalizeSnapshot({ animals, speciesFacts: { Lion: ages } })), 'Lion', Object.assign({ social: { max: 20 }, fertilityAges: ages }, info), { options: Object.assign({ fill: 1 }, AUTO_CULL) }).moves.map(m => m.id);
    const mixed = { mating: 'mixed' }, pack = { mating: 'monogamy', leaderMale: true, leaderFemale: true };
    assert.deepEqual(sent(herd(), mixed), []);
    assert.deepEqual(sent(herd({ i: { genes: { F: 'AAAAAAAAAAAA', I: 'ABABABBABABA', S: 'AAAAAAAAAAAA', L: 'AAAAAAAAAAAA' } } }), mixed), ['i'], '0% Fertility');
    assert.equal(sent(herd(), Object.assign({ sexMax: { male: 2, female: 3 } }, mixed)).length, 1, 'one female too many');
    assert.deepEqual(sent(herd(), pack), []);
    const old = { f: { age: 11.2, alpha: true }, i: { age: 11 } };
    assert.deepEqual(sent(herd(old), pack), ['i'], 'a pack member with a year of breeding left, not the leader');
    for (const t of [THIN_TIP, SETTING_TIPS.thin]) assert.equal(t[1], 'Even with room: 0% Fertility, too many of a sex, pack members soon too old to breed');
});

test('on the panel: on a setting\'s name, its switch, and each choice, in a list too; beside the panel', () => {
    const doc = fakeDocument(), ui = createUi({ document: doc, setTimeout: () => 0 }), host = ui.el('host');
    const settings = createSettings({}, 't'), keep = { get: () => 0, set() {} };
    const o = { settings, species: 'Lion', name: 'Lion', host, model: { animals: new Map() }, places: () => [], own: () => [], ownNames: [], animals: [], keep, on: true, next: 'Y71', run: { label: 'Run now' }, thin: { label: 'Thin out now' }, herd: {}, partners: 1, advanced: true };
    const tip = e => { e.fire('mouseenter'); return doc.body.one('ZBM_tip').children.map(c => c.text()); };
    const up = drawSpeciesPanel(ui, o), more = drawMorePanel(ui, o);
    const named = (pane, cls, words) => pane.all(cls).find(e => e.text() === words);
    assert.deepEqual(tip(named(up, 'ZBM_switch', 'Auto')), [SETTING_TIPS.on]);
    assert.deepEqual(tip(named(up, 'BEAST_label', 'Habitats')), SETTING_TIPS.habitats);
    assert.deepEqual(tip(named(up, 'BEAST_option', 'Push the ceiling')), CHOICE_TIPS['tune.goal'].ceiling);
    assert.deepEqual(tip(named(up, 'BEAST_option', 'Lean')), ['70% of the room']);
    assert.deepEqual(tip(named(up, 'ZBM_switch', 'Trade center breeders')), [SETTING_TIPS.trade]);
    assert.deepEqual(tip(named(up, 'BEAST_button', 'Thin out now')), THIN_TIP);
    assert.deepEqual(tip(named(up, 'ZBM_fact', 'No unrelated partner 1')), [PARTNER_TIP]);
    const row = more.all('ZBM_inline').find(r => r.text().startsWith('Close kin from'));
    assert.deepEqual(tip(row), [SETTING_TIPS.kin]);
    row.one('ZBM_drop').fire('click');
    assert.deepEqual(host.one('ZBM_list').all('ZBM_listRow').map(r => tip(r)[0]), ['Parents, young and siblings', 'Also grandparents, aunts and uncles', 'Also first cousins', 'Also a first cousin\'s young']);
    // a name cut for want of room comes first, whole
    const s = Object.assign({}, ADVANCED.find(x => x.key === 'kin'), { label: 'Close kin from this far apart in the family tree' });
    assert.deepEqual(tip(drawSetting(ui, s, Object.assign({ pane: up }, o))), [s.label, SETTING_TIPS.kin]);
});
