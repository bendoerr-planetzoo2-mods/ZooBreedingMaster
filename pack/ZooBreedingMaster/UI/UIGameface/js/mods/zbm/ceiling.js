// Zoo Breeding Master: how near a herd is to young with 100% in all four genes, for a species whose goal is Push the ceiling
// (spec 6.6): how many of its Vitality and Longevity genes are full, and its best pairs' chance of such a young. The
// planner's own measures (kinstrands.js), on the herd as it is now. No game imports, so Node tests it.
import { breedingPairsIn } from './explain.js';
import { Sex, strandGood } from './kincore.js';
import { TRADE } from './kinboardcore.js';
import { bondedMate } from './kincull.js';
import { relatedBy } from './kinprogramme.js';
import { PERFECT_GENES, PERFECT_NAME, chanceText, pastBreeding, perfectWays } from './kinstrands.js';
import { placeName } from './run.js';
import { CEILING_TIPS } from './tips.js';

export const TOP_PAIRS = 5;

// One species' figures. A gene is full with all six good letters; an animal has two of each, one from each parent, and shows
// 100% with both full. Counted: the animals in habitats that can still breed or will, the young too.
// Close kin are no pair here, as in the planner's perfectState: the next run parts them. Nor is an animal with any but its
// bonded mate while the two live together: the game pairs each with no one else (kinprogramme.js). model: with the species' own line for
// them (herd.js model(kinship)); kinRule: its Who counts as related
// -> { size, longevity: { share (0..1; null: no gene data), both, one, none }, pairs: how many breed now, able: how many of
// them have a chance, top: [{ names, place, chance }], the best TOP_PAIRS of those, out: per gene how many of the pairs
// can't have a young 100% in it (perfectWays: no combination of the parents' genes gives it) }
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
    for (const hab of model.groups.keys()) {
        if (!hab || hab === TRADE) continue;
        const group = model.groups.get(hab).get(species) || [], mate = x => bondedMate(x, group, info.mating === 'monogamy');
        for (const [a, b] of breedingPairsIn(model, hab, species, info)) {
            if ((mate(a) || b) !== b || (mate(b) || a) !== a) continue;
            if (relatedBy(model, a, b, kinRule)) continue;
            const [m, f] = b.sex === Sex.Male ? [b, a] : [a, b];
            const ways = perfectWays(m, f);
            for (const g of ways ? PERFECT_GENES : []) if (!ways[g]) out[g] += 1;
            list.push({ names: `${m.name} × ${f.name}`, place: placeName(model, hab), chance: ways ? PERFECT_GENES.reduce((p, g) => p * ways[g] / 4, 1) : 0 });
        }
    }
    const able = list.filter(p => p.chance > 0).sort((x, y) => y.chance - x.chance || (x.names < y.names ? -1 : 1));
    return { size: full('S'), longevity: full('L'), pairs: list.length, able: able.length, top: able.slice(0, TOP_PAIRS), out };
}

// how tall the pane is, with the gap under it (zbm.css): its two boxes side by side, the taller one counts
const PANE_REM = 2 * 0.5555555556 + 0.5555555556, BOX_REM = 2 * 0.4444444444 + 1.6666666667, ROW_REM = 1.8888888889 + 0.2777777778;
export const ceilingRem = c => PANE_REM + BOX_REM + Math.max(2, c ? c.top.length || PERFECT_GENES.filter(g => c.out[g] > 0).length || 1 : 1) * ROW_REM;

// the box's one row when it has no pair's and no gene's to show. c: ceilingOf's, with no pair able
export const noneWhy = c => (c.pairs ? 'No genes known for its pairs' : 'No unrelated pairs share a habitat');

// The game's management look (its Overview and Education screens, as Trade Center Master's Market Insights draws them): two
// boxes, each a heading over cream rows. Full genes: a gene's row as the game's Compare Mates, its icon, its name and the
// pill in the game's colours for a gene. Chance of a 100% young: a row a pair, its chance at the right; with none, a row a
// gene that rules them out. c: ceilingOf's, or null until the game has told the species' rules
// the boxes' widths (zbm.css .ZBM_box, .ZBM_infoRow, .ZBM_infoPlace, .ZBM_infoValue)
const GENES_REM = 19, GAP_REM = 0.5555555556, BOX_PAD_REM = 0.4444444444, ROW_PAD_REM = 0.5555555556, PLACE_REM = 8, CHANCE_REM = 4.4;
const GENE_ICON = Object.freeze({ size: 'img/icons/IconSize.svg', longevity: 'img/icons/IconLongevity.svg', fertility: 'img/icons/IconFertility.svg', immunity: 'img/icons/IconImmunity.svg' });
// the game's traffic light for a gene (Trade Center Master's deskrows.js geneLevel)
const level = v => (v < 0.33 ? 'bad' : v < 0.66 ? 'warn' : 'good');
// widthRem: the pane's inside
export function drawCeiling(ui, c, widthRem) {
    const box = (title, right, cls = '') => ui.add(ui.el(`ZBM_box${cls}`), ui.add(ui.el('ZBM_row ZBM_boxHead'), ui.el('BEAST_title ZBM_grow', title), right || null));
    const row = (cls, ...kids) => ui.add(ui.el(`ZBM_row ZBM_infoRow${cls ? ` ${cls}` : ''}`), ...kids);
    const icon = g => ui.icon(GENE_ICON[g], 'ZBM_infoIcon');
    const genes = box('Full genes', null, ' ZBM_genes');
    for (const [g, of] of [['size', c && c.size], ['longevity', c && c.longevity]]) {
        const known = !!of && of.share != null, pct = known ? Math.floor(of.share * 100 + 1e-9) : null;
        const fill = ui.el('ZBM_pillFill');
        fill.style.width = `${known ? pct : 0}%`;
        const pill = ui.add(ui.el(`ZBM_row ZBM_pill ZBM_pill_${known ? level(of.share) : 'none'}`), ui.add(ui.el('ZBM_pillTrack'), fill), ui.el('ZBM_pillValue BEAST_strong', known ? `${pct}%` : '–'));
        genes.appendChild(ui.addTip(row('', icon(g), ui.el('ZBM_infoLabel', PERFECT_NAME[g]), pill), () => CEILING_TIPS.full(PERFECT_NAME[g], c ? of : null)));
    }
    const count = c ? ui.el('BEAST_soft', `${c.able} of ${c.pairs} pair${c.pairs === 1 ? '' : 's'}`) : null;
    const pairs = box('Chance of a 100% young', count ? ui.addTip(count, CEILING_TIPS.pairs) : null);
    for (const p of c ? c.top : []) {
        const names = widthRem - GENES_REM - GAP_REM - 2 * BOX_PAD_REM - 2 * ROW_PAD_REM - PLACE_REM - CHANCE_REM;
        pairs.appendChild(row('', ui.text('ZBM_infoLabel', p.names, names, { weight: 'bold' }), ui.text('ZBM_infoPlace BEAST_soft', p.place, PLACE_REM - 0.3), ui.el('ZBM_infoValue BEAST_strong', chanceText(p.chance))));
    }
    if (c && !c.able) {
        const out = PERFECT_GENES.filter(g => c.pairs && c.out[g] > 0).sort((x, y) => c.out[y] - c.out[x]);
        for (const g of out) {
            pairs.appendChild(ui.addTip(row('', icon(g), ui.el('ZBM_infoLabel', PERFECT_NAME[g]), ui.el('ZBM_infoValue', `rules out ${c.out[g]} of ${c.pairs}`)), CEILING_TIPS.out));
        }
        if (!out.length) pairs.appendChild(row('ZBM_dim', ui.el('ZBM_infoLabel BEAST_soft', noneWhy(c))));
    }
    if (!c) pairs.appendChild(row('ZBM_dim', ui.el('ZBM_infoLabel BEAST_soft', '–')));
    return ui.add(ui.el('BEAST_pane ZBM_ceiling'), genes, pairs);
}
