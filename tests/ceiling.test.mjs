// The pane above a species' runs (spec 6.6): how many of a herd's Vitality and Longevity genes are full, its young's expected
// average with the highest and lowest pair, the breeding pairs with a chance of a 100% young; and an earlier run's best
// young as "1 in N". On a small herd with genes written out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./gameface-loader.mjs', import.meta.url);
const load = name => import(new URL(`../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/${name}`, import.meta.url));
const { TOP_PAIRS, ceilingOf, ceilingRem, drawCeiling, noneWhy } = await load('ceiling.js');
const { pairFigures } = await load('explain.js');
const { bestOf, drawHistory } = await load('card.js');
const { buildKinModel, normalizeSnapshot } = await load('kincore.js');
const { createUi } = await load('ui.js');
const { fakeDocument } = await import('./helpers/dom.mjs');

// a gene of two strands: full ones are all good letters (A, B). Fertility and Immunity are 100% where the two differ at
// every place, so X with Y is
const FULL = 'AAAAAA', FAIR = 'AAAAAC', X = 'ABABAB', Y = 'BABABA';
const genes = (s, l, f = [X, Y], i = f) => ({ S: s.join(''), L: l.join(''), F: f.join(''), I: i.join('') });
const BEST = genes([FULL, FULL], [FULL, FULL]);
const an = (id, sex, hab, g, over = {}) => Object.assign({ id, guid: `g${id}`, name: id.toUpperCase(), species: 'Lion', sex, hab, loc: { 1: 'Den', 2: 'Plain', 3: 'Rock' }[hab] || 'Trade Centre', lt: hab ? 'habitat' : 'trade', age: 5, genes: g, fert: { state: 'fertile' } }, over);
const INFO = { mating: 'mixed', fertilityAges: { maturity: 2, infertility: 12 } };
const modelOf = animals => buildKinModel(normalizeSnapshot({ animals }));

test('full genes: both, one or none of each animal\'s two; young ones count, not those past breeding, away or of another species', () => {
    const herd = [an('a', 0, '1', BEST), an('b', 1, '1', genes([FULL, FAIR], [FAIR, FAIR])), an('c', 1, '1', genes([FAIR, FAIR], [FAIR, FAIR]), { age: 1, juv: true, fert: { state: 'juvenile' } }), an('n', 1, '1', undefined)];
    const out = [an('old', 0, '1', BEST, { age: 14, fert: { state: 'old' } }), an('sent', 1, '', BEST), an('z', 1, '1', BEST, { species: 'Zebra' })];
    const c = ceilingOf(modelOf(herd.concat(out)), 'Lion', INFO);
    assert.deepEqual([c.size, c.longevity], [{ share: 0.5, both: 1, one: 1, none: 1 }, { share: 1 / 3, both: 1, one: 0, none: 2 }]);
    const none = ceilingOf(modelOf([an('n', 1, '1', undefined)]), 'Lion', INFO);
    assert.deepEqual([none.size.share, none.pairs, none.able, none.top], [null, 0, 0, []]);
});

test('the pairs: those sharing a habitat, the best chance first, at most five; the male first', () => {
    const half = genes([FULL, FAIR], [FULL, FULL]), poor = genes([FAIR, FAIR], [FULL, FULL]);
    // (the likelier pair is neither the first by name nor by habitat)
    const c = ceilingOf(modelOf([an('f1', 1, '1', half), an('m1', 0, '1', BEST), an('f2', 1, '2', BEST), an('m2', 0, '2', BEST), an('f3', 1, '3', poor), an('m3', 0, '3', BEST)]), 'Lion', INFO);
    // Fertility and Immunity: 2 of 4 each; the half one passes its full Vitality gene on every other time
    assert.deepEqual([c.pairs, c.able, c.top], [3, 2, [{ names: 'M2 × F2', place: 'Plain', chance: 1 / 4 }, { names: 'M1 × F1', place: 'Den', chance: 1 / 8 }]]);
    const many = ceilingOf(modelOf([an('m', 0, '1', BEST)].concat(Array.from({ length: 8 }, (_, i) => an(`f${i}`, 1, '1', BEST)))), 'Lion', INFO);
    assert.deepEqual([many.pairs, many.able, many.top.length], [8, 8, TOP_PAIRS]);
    // where only the leaders breed the others are no pair (the game's rules)
    const pack = ceilingOf(modelOf([an('m', 0, '1', BEST), an('f', 1, '1', BEST, { age: 8 }), an('g', 1, '1', BEST)]), 'Lion', Object.assign({}, INFO, { leaderMale: true, leaderFemale: true }));
    assert.deepEqual([pack.pairs, pack.top[0].names], [1, 'M × F']);
});

test('close kin are no pair, by the species\' own line and rule for them', () => {
    const family = [an('pa', 0, '1', BEST), an('ma', 1, '1', BEST), an('kid', 1, '1', BEST, { par: ['gpa', 'gma'] })];
    const names = c => c.top.map(p => p.names);
    const c = ceilingOf(modelOf(family), 'Lion', INFO);
    assert.deepEqual([c.pairs, c.able, names(c)], [1, 1, ['PA × MA']], 'not a father with his daughter');
    // the line decides for the others: an uncle and his niece are 1/8
    const uncle = [an('gp', 0, '2', BEST), an('gm', 1, '3', BEST), an('un', 0, '1', BEST, { par: ['ggp', 'ggm'] }), an('sis', 1, '2', BEST, { par: ['ggp', 'ggm'] }), an('x', 0, '3', BEST), an('niece', 1, '1', BEST, { par: ['gsis', 'gx'] })];
    const at = (line, rule) => { const m = buildKinModel(normalizeSnapshot({ animals: uncle }), { closeKinship: line }); return names(ceilingOf(m, 'Lion', INFO, rule)).includes('UN × NIECE'); };
    assert.deepEqual([at(1 / 16), at(1 / 8), at(1 / 4), at(1 / 16, 'genes')], [false, false, true, true]);
});

test('bonded mates living together pair only with each other; apart, or in a species without bonds, with the others too', () => {
    const poor = genes([FAIR, FAIR], [FAIR, FAIR]), MONO = Object.assign({}, INFO, { mating: 'monogamy' });
    // the two best animals, each with a poor mate
    const couples = (over = {}) => [an('m1', 0, '1', BEST, { mates: ['f1'] }), an('f1', 1, '1', poor, { mates: ['m1'] }), an('m2', 0, '1', poor, { mates: ['f2'] }), an('f2', 1, '1', BEST, { mates: ['m2'] })].map(a => Object.assign(a, over[a.id]));
    const of = (animals, info) => { const c = ceilingOf(modelOf(animals), 'Lion', info); return [c.pairs, c.able, c.top.map(p => p.names)]; };
    assert.deepEqual(of(couples(), MONO), [2, 0, []]);
    assert.deepEqual(of(couples(), INFO), [4, 1, ['M1 × F2']]);
    assert.deepEqual(of(couples({ f1: { hab: '2', loc: 'Plain' }, m2: { hab: '3', loc: 'Rock' } }), MONO), [1, 1, ['M1 × F2']], 'their mates live elsewhere');
    // a couple and a single male, whichever the herd has first
    const couple = [an('m', 0, '1', BEST, { mates: ['f'] }), an('f', 1, '1', BEST, { mates: ['m'] })], single = an('s', 0, '1', BEST);
    for (const herd of [couple.concat(single), [single].concat(couple)]) assert.deepEqual(of(herd, MONO), [1, 1, ['M × F']]);
});

test('no pair can have a 100% young: which genes rule them out, the most first', () => {
    // two strands alike in Fertility: no young of the pair has two that differ at all six places
    const same = [X, X], full = [FULL, FULL];
    const c = ceilingOf(modelOf([an('m1', 0, '1', genes(full, full, same, [X, Y])), an('f1', 1, '1', genes(full, full, same, [X, Y])),
        an('m2', 0, '2', genes(full, full, same, same)), an('f2', 1, '2', genes(full, full, same, same))]), 'Lion', INFO);
    assert.deepEqual([c.pairs, c.able, c.out], [2, 0, { size: 0, longevity: 0, fertility: 2, immunity: 1 }]);
    // on the pane: a row a gene that rules them out, the most first, with what that means on hover
    const doc = fakeDocument(), ui = createUi({ document: doc, setTimeout: () => 0 });
    const rows = cc => drawCeiling(ui, cc, 57).all('ZBM_box')[2].all('ZBM_infoRow');
    const tip = e => { e.fire('mouseenter'); return doc.body.one('ZBM_tip').children.map(x => x.text()); };
    assert.deepEqual(rows(c).map(r => r.text()), ['Fertility rules out 2 of 2', 'Immunity rules out 1 of 2']);
    assert.deepEqual(rows(Object.assign({}, c, { out: { size: 0, longevity: 1, fertility: 1, immunity: 2 } })).map(r => r.text()),
        ['Immunity rules out 2 of 2', 'Longevity rules out 1 of 2', 'Fertility rules out 1 of 2'], 'the most first');
    assert.equal(rows(c)[0].all('BEAST_icon').length, 1, 'with the gene\'s icon');
    assert.match(tip(rows(c)[0])[0], /^Ruled out: none of the pair's young can be 100% in that gene/);
    // nothing to show of the pairs
    assert.deepEqual(rows(Object.assign({}, c, { pairs: 0 })).map(r => r.text()), ['No unrelated pairs share a habitat']);
    assert.deepEqual(rows(Object.assign({}, c, { out: { size: 0, longevity: 0, fertility: 0, immunity: 0 } })).map(r => r.text()), ['No genes known for its pairs']);
});

test('pairs without genes: not in the average nor among those a gene rules out; a gene with one way of four doesn\'t rule a pair out', () => {
    const doc = fakeDocument(), ui = createUi({ document: doc, setTimeout: () => 0 });
    const tip = e => { e.fire('mouseenter'); return doc.body.one('ZBM_tip').children.map(x => x.text()); };
    const same = [X, X], full = [FULL, FULL];
    const c = ceilingOf(modelOf([an('m1', 0, '1', genes(full, full, same, same)), an('f1', 1, '1', genes(full, full, same, same)),
        an('m2', 0, '2', undefined), an('f2', 1, '2', undefined), an('m3', 0, '3', undefined), an('f3', 1, '3', undefined)]), 'Lion', INFO);
    assert.deepEqual([c.pairs, c.judged, c.young.n], [3, 1, 1]);
    const pane = drawCeiling(ui, c, 57), [, young, pairs] = pane.all('ZBM_box');
    assert.deepEqual(pairs.all('ZBM_infoRow').map(r => r.text()), ['Fertility rules out 1 of 1', 'Immunity rules out 1 of 1']);
    assert.deepEqual(tip(pairs.all('ZBM_infoRow')[0]).slice(0, 2), ['Ruled out: none of the pair\'s young can be 100% in that gene', 'Counted among the pairs with genes known']);
    assert.equal(tip(young.all('ZBM_infoRow')[0])[0], 'Expected four-gene average in the young, over 1 pair with genes known');
    // each parent passes its full Vitality gene half the time: one way in four to a young with both, so a chance
    const half = genes([FULL, FAIR], [FULL, FULL]);
    const one = ceilingOf(modelOf([an('m', 0, '1', half), an('f', 1, '1', half)]), 'Lion', INFO);
    assert.deepEqual([one.able, one.out.size, one.top[0].chance], [1, 0, 1 / 4 * 1 / 2 * 1 / 2]);
});

test('the pane: three boxes in the game\'s management look; full genes and expected young as gene pills, the pairs as rows with their chance; dashes till the rules are known', () => {
    const doc = fakeDocument(), ui = createUi({ document: doc, setTimeout: () => 0 });
    const tip = e => { e.fire('mouseenter'); return doc.body.one('ZBM_tip').children.map(x => x.text()); };
    const c = { size: { share: 0.719, both: 5, one: 2, none: 1 }, longevity: { share: 0.4, both: 1, one: 4, none: 3 }, pairs: 3, able: 2, out: { size: 0, longevity: 0, fertility: 1, immunity: 0 }, judged: 3,
        top: [{ names: 'M1 × F1', place: 'Den', chance: 1 / 4 }, { names: 'M2 × F2', place: 'Plain', chance: 1 / 8 }],
        young: { mean: 0.815, n: 3, high: { names: 'M1 × F1', place: 'Den', young: 0.92 }, low: { names: 'M2 × F2', place: 'Plain', young: 0.3 } } };
    const pane = drawCeiling(ui, c, 57), [genes, young, pairs] = pane.all('ZBM_box');
    assert.deepEqual(pane.children, [genes, young, pairs], 'side by side');
    assert.deepEqual([genes.one('BEAST_title').text(), young.one('BEAST_title').text(), pairs.one('ZBM_boxHead').text()], ['Full genes', 'Expected young', 'Chance of a 100% young 2 of 3 pairs']);
    assert.deepEqual(genes.all('ZBM_infoRow').map(r => r.text()), ['Vitality 71%', 'Longevity 40%'], 'rounded down, as the game shows genes');
    assert.deepEqual(young.all('ZBM_infoRow').map(r => r.text()), ['Average 82%', 'Highest 92%', 'Lowest 30%'], 'rounded, as the run card\'s Average young');
    assert.deepEqual(pane.all('ZBM_pill').map(p => p.className.split(' ').at(-1)), ['ZBM_pill_good', 'ZBM_pill_warn', 'ZBM_pill_good', 'ZBM_pill_good', 'ZBM_pill_bad'], 'in the game\'s colours for a gene');
    assert.deepEqual(pane.all('ZBM_pillFill').map(f => f.style.width), ['71%', '40%', '82%', '92%', '30%']);
    assert.match(tip(genes.all('ZBM_infoRow')[0]).join(' '), /Vitality genes that are full.* Both full \(100%\): 5 · one: 2 · none: 1$/);
    assert.deepEqual(young.all('ZBM_infoRow').map(tip), [['Expected four-gene average in the young, over 3 pairs with genes known', 'Pairs that share a habitat, not close kin; bonded mates only with each other'],
        ['M1 × F1, Den', 'The pair with the highest expected four-gene average in its young'], ['M2 × F2, Plain', 'The pair with the lowest expected four-gene average in its young']]);
    assert.deepEqual(pairs.all('ZBM_infoRow').map(r => r.text()), ['M1 × F1 Den 1 in 4', 'M2 × F2 Plain 1 in 8']);
    assert.deepEqual(tip(pairs.one('ZBM_boxHead').children[1]), ['100% in all four genes, the likeliest pairs first', 'Pairs that share a habitat, not close kin; bonded mates only with each other']);
    // before the game has told the species' rules
    const none = drawCeiling(ui, null, 57);
    const edge = drawCeiling(ui, Object.assign({}, c, { young: Object.assign({}, c.young, { mean: 0.6596 }) }), 57).all('ZBM_box')[1].all('ZBM_pill')[0];
    assert.deepEqual([edge.text(), edge.className.split(' ').at(-1)], ['66%', 'ZBM_pill_good'], 'its colour from the percent it shows');
    assert.deepEqual(none.all('ZBM_infoRow').map(r => r.text()), ['Vitality –', 'Longevity –', 'Average –', 'Highest –', 'Lowest –', '–']);
    assert.deepEqual(tip(none.all('ZBM_infoRow')[3]), ['The pair with the highest expected four-gene average in its young']);
    const more = n => Object.assign({}, c, { top: Array.from({ length: n }, () => c.top[0]) });
    assert.ok(ceilingRem(more(5)) > ceilingRem(more(4)) && ceilingRem(more(4)) > ceilingRem(c) && ceilingRem(c) === ceilingRem(more(3)) && ceilingRem(c) === ceilingRem(null), 'its height from its rows, at least Expected young\'s three');
    assert.ok(ceilingRem(Object.assign({}, c, { able: 0, top: [], out: { size: 1, longevity: 1, fertility: 1, immunity: 1 } })) === ceilingRem(more(4)), 'or the genes that rule the pairs out');
});

test('expected young: the young\'s expected four-gene average over the same pairs, the highest and the lowest pair', () => {
    const poor = genes([FAIR, FAIR], [FAIR, FAIR]);
    const model = modelOf([an('m1', 0, '1', BEST), an('f1', 1, '1', BEST), an('m2', 0, '2', poor), an('f2', 1, '2', poor), an('m3', 0, '3', BEST), an('f3', 1, '3', poor),
        an('kid', 1, '1', BEST, { par: ['gm1', 'gf1'], age: 3 })]);
    const by = id => Array.from(model.animals.values()).find(x => x.id === id), young = (m, f) => pairFigures(by(m), by(f)).offspring;
    const c = ceilingOf(model, 'Lion', INFO);
    // (the father with his daughter is close kin: no pair)
    assert.deepEqual([c.pairs, c.young.high, c.young.low], [3, { names: 'M1 × F1', place: 'Den', young: young('m1', 'f1') }, { names: 'M2 × F2', place: 'Plain', young: young('m2', 'f2') }]);
    assert.ok(young('m1', 'f1') > young('m3', 'f3') && young('m3', 'f3') > young('m2', 'f2'));
    assert.ok(Math.abs(c.young.mean - (young('m1', 'f1') + young('m2', 'f2') + young('m3', 'f3')) / 3) < 1e-12);
    const one = ceilingOf(modelOf([an('m', 0, '1', BEST), an('f', 1, '1', poor)]), 'Lion', INFO).young;
    assert.deepEqual([one.high.names, one.low.names], ['M × F', 'M × F'], 'one pair: the highest and the lowest');
    const none = ceilingOf(modelOf([an('m', 0, '1', undefined), an('f', 1, '1', undefined)]), 'Lion', INFO);
    assert.deepEqual([none.pairs, none.judged, none.young], [1, 0, { mean: null, n: 0, high: null, low: null }]);
    const part = ceilingOf(modelOf([an('m', 0, '1', BEST), an('f', 1, '1', poor), an('m2', 0, '2', undefined), an('f2', 1, '2', undefined)]), 'Lion', INFO);
    assert.deepEqual([part.pairs, part.young.n, part.young.mean], [2, 1, part.young.high.young], 'the average over the pairs with genes');
    const tied = ceilingOf(modelOf([an('m2', 0, '2', BEST), an('f2', 1, '2', BEST), an('m1', 0, '1', BEST), an('f1', 1, '1', BEST)]), 'Lion', INFO).young;
    assert.deepEqual([tied.high.names, tied.low.names], ['M1 × F1', 'M2 × F2'], 'a tie: the first by name is the highest');
});

test('an earlier run\'s best young: its "1 in N" once it is 100%; the likelier way is up', () => {
    const f = (top, chance = 0) => ({ offspring: 0.8, top, chance, kinPairs: 0, pairs: 5 });
    const best = (before, after) => bestOf({ before, after });
    const up = { way: 'up', tone: 'good' }, down = { way: 'down', tone: 'warn' }, flat = { way: '', tone: '' };
    assert.deepEqual(best(f(1, 1 / 64), f(1, 1 / 16)), ['1 in 64', '1 in 16', up]);
    assert.deepEqual(best(f(1, 1 / 16), f(1, 1 / 64)), ['1 in 16', '1 in 64', down]);
    assert.deepEqual(best(f(0.94), f(1, 1 / 256)), ['94%', '1 in 256', up]);
    assert.deepEqual(best(f(1, 1 / 64), f(0.98)), ['1 in 64', '98%', down]);
    assert.deepEqual(best(f(1, 1 / 64), f(1, 1 / 64)), ['1 in 64', '1 in 64', flat]);
    assert.deepEqual(best(null, f(0.9)), ['–', '90%', flat]);
    const ui = createUi({ document: fakeDocument(), setTimeout: () => 0 });
    const run = { species: 'Lion', kind: 'auto', at: 852, start: 1, end: 2, ended: 'done', before: f(1, 1 / 64), after: f(1, 1 / 16), moves: [{ state: 'moved' }], held: [] };
    const cell = drawHistory(ui, [run], { seasons: ['Spring', 'Summer', 'Autumn', 'Winter'], now: 3, keep: { get: () => 0, set() {} }, pick() {} }).one('ZBM_tableRow').one('ZBM_h_best');
    assert.deepEqual([cell.text(), !!cell.one('ZBM_up')], ['1 in 64 1 in 16', true]);
});
