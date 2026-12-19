// Zoo Breeding Master: the pane above a species' runs (spec 6.6), whatever its goal. How near the herd is to young with 100%
// in all four genes: how many of its Vitality and Longevity genes are full, and its best pairs' chance of such a young. And
// its young's expected average, with its highest and lowest pair. The planner's own measures (kinstrands.js, explain.js),
// on the herd as it is now. No game imports, so Node tests it.
import { breedingPairsIn, pairFigures } from './explain.js';
import { Sex, strandGood } from './kincore.js';
import { TRADE } from './kinboardcore.js';
import { bondedMate } from './kincull.js';
import { relatedBy } from './kinprogramme.js';
import { PERFECT_GENES, PERFECT_NAME, chanceText, pastBreeding, perfectWays } from './kinstrands.js';
import { placeName } from './run.js';
import { CEILING_TIPS, YOUNG_TIPS } from './tips.js';

export const TOP_PAIRS = 5;

// The pairs of a species that breed now: two that breed together sharing a habitat (explain.js breedingPairsIn).
// Close kin are no pair, as in the planner's perfectState: the next run parts them. Nor is an animal with any but its bonded
// mate while the two live together: the game pairs each with no one else (kinprogramme.js). -> [{ m, f, hab }], m the male
export function pairsOf(model, species, info = {}, kinRule = 'pedigree') {
    const list = [];
    for (const hab of model.groups.keys()) {
        if (!hab || hab === TRADE) continue;
        const group = model.groups.get(hab).get(species) || [], mate = x => bondedMate(x, group, info.mating === 'monogamy');
        for (const [a, b] of breedingPairsIn(model, hab, species, info)) {
            if ((mate(a) || b) !== b || (mate(b) || a) !== a) continue;
            if (relatedBy(model, a, b, kinRule)) continue;
            const [m, f] = b.sex === Sex.Male ? [b, a] : [a, b];
            list.push({ m, f, hab });
        }
    }
    return list;
}

// One species' figures. A gene is full with all six good letters; an animal has two of each, one from each parent, and shows
// 100% with both full. Counted: the animals in habitats that can still breed or will, the young too.
// The pairs are pairsOf's. model: with the species' own line for close kin (herd.js model(kinship)); kinRule: its Who
// counts as related
// -> { size, longevity: { share (0..1; null: no gene data), both, one, none }, pairs: how many breed now, able: how many of
// them have a chance, top: [{ names, place, chance }], the best TOP_PAIRS of those, out: per gene how many of the pairs
// can't have a young 100% in it (perfectWays: no combination of the parents' genes gives it), judged: how many pairs
// perfectWays knows the genes of, young: { mean, n, high, low }: the expected four-gene average of the pairs' young
// (explain.js pairFigures), its mean over the n pairs with genes (0..1, null with none) and the highest and lowest pair,
// { names, place, young } (ties by name; null with none) }
export function ceilingOf(model, species, info = {}, kinRule = 'pedigree') {
    const herd = Array.from(model.animals.values()).filter(a => a.species === species && !a.exhibit && a.alive !== false && a.hab && !pastBreeding(a, info));
    const full = key => {
        const n = [0, 0, 0];
        for (const a of herd) {
            const genes = strandGood(a.genes, key);
            if (genes) n[genes.filter(v => v === 6).length] += 1;
        }
        const all = n[0] + n[1] + n[2];
        return { share: all ? (n[1] + 2 * n[2]) / (2 * all) : null, both: n[2], one: n[1], none: n[0] };
    };
    const list = [], out = Object.fromEntries(PERFECT_GENES.map(g => [g, 0]));
    let judged = 0;
    for (const { m, f, hab } of pairsOf(model, species, info, kinRule)) {
        const ways = perfectWays(m, f);
        if (ways) judged += 1;
        for (const g of ways ? PERFECT_GENES : []) if (!ways[g]) out[g] += 1;
        list.push({ names: `${m.name} × ${f.name}`, place: placeName(model, hab), chance: ways ? PERFECT_GENES.reduce((p, g) => p * ways[g] / 4, 1) : 0, young: pairFigures(m, f).offspring });
    }
    const byName = (x, y) => (x.names < y.names ? -1 : x.names > y.names ? 1 : 0);
    const able = list.filter(p => p.chance > 0).sort((x, y) => y.chance - x.chance || byName(x, y)).map(({ names, place, chance }) => ({ names, place, chance }));
    const known = list.filter(p => p.young != null).sort((x, y) => y.young - x.young || byName(x, y)).map(({ names, place, young }) => ({ names, place, young }));
    const young = { mean: known.length ? known.reduce((sum, p) => sum + p.young, 0) / known.length : null, n: known.length, high: known[0] || null, low: known[known.length - 1] || null };
    return { size: full('S'), longevity: full('L'), pairs: list.length, able: able.length, top: able.slice(0, TOP_PAIRS), out, judged, young };
}

// how tall the pane is, with the gap under it (zbm.css): its three boxes side by side, the tallest counts; Expected young has
// three rows
const PANE_REM = 2 * 0.5555555556 + 0.5555555556, BOX_REM = 2 * 0.4444444444 + 1.6666666667, ROW_REM = 1.8888888889 + 0.2777777778;
export const ceilingRem = c => PANE_REM + BOX_REM + Math.max(3, c ? c.top.length || PERFECT_GENES.filter(g => c.out[g] > 0).length : 0) * ROW_REM;

// the pairs' box's one row when it has no pair's and no gene's to show. c: ceilingOf's, with no pair able
export const noneWhy = c => (c.pairs ? 'No genes known for its pairs' : 'No unrelated pairs share a habitat');

// The game's management look (its Overview and Education screens, as Trade Center Master's Market Insights draws them):
// boxes, each a heading over cream rows.
// the parts' widths (zbm.css .ZBM_box, .ZBM_genes, .ZBM_young, .ZBM_infoRow, .ZBM_infoPlace, .ZBM_infoValue): a box's padding
// is outside its width; a pair's names keep a gap before its habitat
const GENES_REM = 16, YOUNG_REM = 14, GAP_REM = 0.5555555556, BOX_PAD_REM = 0.4444444444, ROW_PAD_REM = 0.5555555556, PLACE_REM = 6.5, CHANCE_REM = 4.4;
const NAMES_GAP_REM = 0.5;
const GENE_ICON = Object.freeze({ size: 'img/icons/IconSize.svg', longevity: 'img/icons/IconLongevity.svg', fertility: 'img/icons/IconFertility.svg', immunity: 'img/icons/IconImmunity.svg' });
// the game's traffic light for a gene (Trade Center Master's deskrows.js geneLevel)
const level = v => (v < 0.33 ? 'bad' : v < 0.66 ? 'warn' : 'good');
const box = (ui, title, right, cls = '') => ui.add(ui.el(`ZBM_box${cls}`), ui.add(ui.el('ZBM_row ZBM_boxHead'), ui.el('BEAST_title ZBM_grow', title), right || null));
const row = (ui, cls, ...kids) => ui.add(ui.el(`ZBM_row ZBM_infoRow${cls ? ` ${cls}` : ''}`), ...kids);
const dim = (ui, words) => row(ui, 'ZBM_dim', ui.el('ZBM_infoLabel BEAST_soft', words));
// a gene's pill as the game's Compare Mates: a share as a bar and a whole percent, in the game's colours for a gene. v: 0..1
// or null; round: how it becomes a whole percent
function pill(ui, v, round) {
    const pct = v == null ? null : Math.min(100, Math.max(0, round(v * 100 + (round === Math.floor ? 1e-9 : 0))));
    const fill = ui.el('ZBM_pillFill');
    fill.style.width = `${pct == null ? 0 : pct}%`;
    return ui.add(ui.el(`ZBM_row ZBM_pill ZBM_pill_${v == null ? 'none' : level(pct / 100)}`), ui.add(ui.el('ZBM_pillTrack'), fill), ui.el('ZBM_pillValue BEAST_strong', v == null ? '–' : `${pct}%`));
}

// The pane, three boxes side by side. Full genes: a gene's row as the game's Compare Mates, its icon, its name and its pill,
// the share rounded down as the game shows genes. Expected young: the average over the pairs, the highest and the lowest
// pair, rounded as the run card's Average young, the pair's names on hover. Chance of a 100% young: a row a pair, its chance
// at the right; with none, a row a gene that rules them out. c: ceilingOf's, or null until the game has told the species'
// rules. widthRem: the pane's inside
export function drawCeiling(ui, c, widthRem) {
    const icon = g => ui.icon(GENE_ICON[g], 'ZBM_infoIcon');
    const genes = box(ui, 'Full genes', null, ' ZBM_genes');
    for (const [g, of] of [['size', c && c.size], ['longevity', c && c.longevity]]) {
        genes.appendChild(ui.addTip(row(ui, '', icon(g), ui.el('ZBM_infoLabel', PERFECT_NAME[g]), pill(ui, of ? of.share : null, Math.floor)), () => CEILING_TIPS.full(PERFECT_NAME[g], c ? of : null)));
    }
    const young = box(ui, 'Expected young', null, ' ZBM_young'), yc = c ? c.young : {};
    for (const [key, v, p] of [['Average', yc.mean, null], ['Highest', yc.high && yc.high.young, yc.high], ['Lowest', yc.low && yc.low.young, yc.low]]) {
        young.appendChild(ui.addTip(row(ui, '', ui.el('ZBM_infoLabel', key), pill(ui, v, Math.round)), () => YOUNG_TIPS[key](key === 'Average' ? c && c.young.n : p)));
    }
    const count = c ? ui.addTip(ui.el('BEAST_soft', `${c.able} of ${c.pairs} pair${c.pairs === 1 ? '' : 's'}`), CEILING_TIPS.pairs) : null;
    const pairs = box(ui, 'Chance of a 100% young', count);
    for (const p of c ? c.top : []) {
        const names = widthRem - GENES_REM - YOUNG_REM - 2 * GAP_REM - 6 * BOX_PAD_REM - 2 * ROW_PAD_REM - NAMES_GAP_REM - PLACE_REM - CHANCE_REM;
        pairs.appendChild(row(ui, '', ui.text('ZBM_infoLabel', p.names, names, { weight: 'bold' }), ui.text('ZBM_infoPlace BEAST_soft', p.place, PLACE_REM - 0.3), ui.el('ZBM_infoValue BEAST_strong', chanceText(p.chance))));
    }
    if (c && !c.able) {
        const out = PERFECT_GENES.filter(g => c.pairs && c.out[g] > 0).sort((x, y) => c.out[y] - c.out[x]);
        for (const g of out) {
            pairs.appendChild(ui.addTip(row(ui, '', icon(g), ui.el('ZBM_infoLabel', PERFECT_NAME[g]), ui.el('ZBM_infoValue', `rules out ${c.out[g]} of ${c.judged}`)), CEILING_TIPS.out));
        }
        if (!out.length) pairs.appendChild(dim(ui, noneWhy(c)));
    }
    if (!c) pairs.appendChild(dim(ui, '–'));
    return ui.add(ui.el('BEAST_pane ZBM_boxes'), genes, young, pairs);
}
