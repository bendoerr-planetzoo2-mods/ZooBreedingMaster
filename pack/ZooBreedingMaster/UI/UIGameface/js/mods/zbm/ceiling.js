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

// how tall the pane is, with the gap under it (zbm.css)
const PAD_REM = 1.1111111111 + 0.5555555556, FIGURE_REM = 3.1, HEAD_REM = 1.5, PAIR_REM = 1.45;
// how wide a full gene's figure, a chance and a habitat are
const FULL_REM = 8, CHANCE_REM = 5, PLACE_REM = 9;
export const ceilingRem = c => PAD_REM + Math.max(FIGURE_REM, HEAD_REM + (c ? c.top.length : 0) * PAIR_REM);
// (the line that says why none can have one fits beside the two figures, as one pair's row does)

// why no pair can have a 100% young: the genes that rule them out, the most first. c: ceilingOf's, with no pair able
export function noneWhy(c) {
    if (!c.pairs) return 'No unrelated pairs share a habitat';
    const genes = PERFECT_GENES.filter(g => c.out[g] > 0).sort((x, y) => c.out[y] - c.out[x]);
    if (!genes.length) return 'None can yet: no genes known';
    return `None can yet. ${genes.map((g, i) => `${PERFECT_NAME[g]}${i ? '' : ' rules out'} ${c.out[g]} of ${c.pairs}`).join(', ')}`;
}

// c: ceilingOf's, or null until the game has told the species' rules. widthRem: the pane's inside
export function drawCeiling(ui, c, widthRem) {
    const figure = (label, of) => ui.addTip(ui.add(ui.el('ZBM_figure ZBM_full'), ui.el('ZBM_figureName BEAST_soft', label),
        ui.el('ZBM_fullValue BEAST_strong', c && of.share != null ? `${Math.floor(of.share * 100 + 1e-9)}%` : '–')), () => CEILING_TIPS.full(label, c ? of : null));
    const pairs = ui.el('ZBM_pairs');
    ui.add(pairs, ui.addTip(ui.add(ui.el('ZBM_row ZBM_pairsHead'), ui.el('BEAST_soft', 'Chance of a 100% young'), ui.el('ZBM_grow'),
        ui.el('BEAST_soft', c ? `${c.able} of ${c.pairs} unrelated pair${c.pairs === 1 ? '' : 's'} can have one` : '–')), CEILING_TIPS.pairs));
    if (c && !c.able) {
        // cut to its room, the whole of it first in the tooltip
        const why = noneWhy(c), shown = ui.fit(why, widthRem - 2 * FULL_REM - 0.4);
        const tip = (shown === why ? [] : [why]).concat(c.pairs ? CEILING_TIPS.out : []);
        pairs.appendChild(ui.addTip(ui.el('ZBM_row ZBM_pair BEAST_soft', shown), tip.length ? tip : null));
    }
    // a pair's row: its chance, the two, and where they live
    const names = widthRem - 2 * FULL_REM - CHANCE_REM - PLACE_REM;
    for (const p of c ? c.top : []) {
        ui.add(pairs, ui.add(ui.el('ZBM_row ZBM_pair'), ui.el('ZBM_pairChance BEAST_strong', chanceText(p.chance)),
            ui.text('ZBM_pairNames', p.names, names - 0.4), ui.text('ZBM_pairPlace BEAST_soft', p.place, PLACE_REM - 0.2)));
    }
    return ui.add(ui.el('BEAST_pane ZBM_ceiling'), figure('Full Vitality', c && c.size), figure('Full Longevity', c && c.longevity), pairs);
}
