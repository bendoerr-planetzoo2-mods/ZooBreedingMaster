// ZBM's stylesheet (css/mods/zbm.css) writes nothing the game's UI engine doesn't support or the game never writes, and
// every class the page's code gives an element is styled there (or is BEAST's); the card's columns fit its width.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const UI = new URL('../pack/ZooBreedingMaster/UI/UIGameface/', import.meta.url);
const css = readFileSync(new URL('css/mods/zbm.css', UI), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const declarations = css.split(/[;{}]/).map(d => d.trim()).filter(d => d.includes(':'));
const js = readdirSync(new URL('js/mods/zbm/', UI)).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL(`js/mods/zbm/${f}`, UI), 'utf8')).join('\n');

test('no var() fallback, no variable inside a shorthand, no selector the game never writes', () => {
    assert.deepEqual(declarations.filter(d => /var\(\s*--[\w-]+\s*,/.test(d)), []);
    const shorthand = /^(border|border-color|border-(top|right|bottom|left)|background|font|margin|padding|outline)\s*:/;
    assert.deepEqual(declarations.filter(d => shorthand.test(d) && d.includes('var(')), []);
    assert.deepEqual(css.match(/:(not|last-child|first-child|nth-child|before|after)\b/g), null);
    assert.deepEqual(declarations.filter(d => /^box-shadow/.test(d) && d.replace(/var\([^)]*\)/g, '').replace(/\([^)]*\)/g, '').includes(',')), [], 'one shadow each');
    assert.deepEqual(declarations.filter(d => /^(text-overflow|display: grid|gap)/.test(d)), []);
});

test('every ZBM class the page uses has a style, and every style a use', () => {
    const styled = new Set(css.match(/\.ZBM_\w+/g).map(c => c.slice(1)));
    const used = new Set((js.match(/ZBM_[A-Za-z]\w*/g) || []).filter(c => !/^ZBM_(Zoo|Ask|Answer|ZooAsk|StoreReset|Move|Moved|Fetch|Fetched|Visit|VisitEnd|VisitHello|VisitOver|VisitRows|SendArm|SendDisarm|SendArrived|SendAck|SendHello)$/.test(c)));
    // classes put together from a part: `ZBM_mark_${kind}` and the like
    const parts = ['ZBM_mark_', 'ZBM_chip_', 'ZBM_c_', 'ZBM_h_', 'ZBM_pill_'];
    const built = { ZBM_mark_: ['done', 'none', 'run', 'next'], ZBM_chip_: ['plan', 'old', 'run'], ZBM_c_: ['state', 'sex', 'animal', 'from', 'to', 'why', 'average', 'best'], ZBM_h_: ['open', 'date', 'kind', 'state', 'figure', 'best', 'count'], ZBM_pill_: ['good', 'warn', 'bad', 'none'] };
    for (const c of ['up', 'down', 'good', 'warn']) used.add(`ZBM_${c}`);     // the trend arrow's (card.js change)
    for (const p of parts) for (const x of built[p]) used.add(p + x);
    const plain = new Set(['ZBM_mark_done', 'ZBM_pill_none']);      // the mark as it is
    assert.deepEqual([...used].filter(c => !parts.includes(c) && !styled.has(c) && !plain.has(c)).sort(), []);
    assert.deepEqual([...styled].filter(c => !used.has(c)).sort(), []);
});

const rem = (cls, name) => {
    const m = css.match(new RegExp(`(?:^|\\})\\s*\\.${cls}\\s*\\{([^}]*)\\}`, 'm'));
    const v = m && m[1].match(new RegExp(`(?:^|;)\\s*${name}:\\s*([\\d.]+)rem`));
    return v ? Number(v[1]) : null;
};

test('the moves\' and the earlier runs\' columns leave room for the one that takes the rest', () => {
    // the middle at 98rem: less the page's padding, the sides and their gaps, the pane's and the well's padding, the row's edge and padding
    const room = 98 - 2 * rem('ZBM_main', 'padding') - rem('ZBM_left', 'width') - rem('ZBM_right', 'width') - 2 * 0.5555555556 - 2 * 0.5555555556 - 0.2777777778 - 0.8888888889 - 2 * 0.1111111111 - 2 * 0.2777777778;
    const sum = list => list.reduce((n, c) => n + rem(c, 'width'), 0);
    const why = room - sum(['ZBM_c_state', 'ZBM_c_sex', 'ZBM_c_animal', 'ZBM_c_from', 'ZBM_c_to', 'ZBM_c_average', 'ZBM_c_best']);
    const state = room - sum(['ZBM_h_open', 'ZBM_h_date', 'ZBM_h_kind']) - rem('ZBM_h_figure', 'width') - rem('ZBM_h_best', 'width') - 2 * rem('ZBM_h_count', 'width');
    assert.ok(why > 13, `Why: ${why.toFixed(1)}rem`);
    assert.ok(state > 11, `an earlier run's state: ${state.toFixed(1)}rem`);
});
