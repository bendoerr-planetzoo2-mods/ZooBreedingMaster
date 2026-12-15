// Zoo Breeding Master: why each move of a run, and its pair's chance of a
// 100% young (spec 5.3, 5.4; release 1 plan Z2). Pure (Node tests).
//
// Why is the planner's own reason. Where it is only "breeding programme" or
// "from the trade centre into a breeding group", ZBM names the mate or
// mates in the animal's new group and the best pair's figures, computed
// with the planner's functions on the planned layout ("Pairs with Hondo:
// offspring genes 76%, 100% young 1 in 12"). Explaining never changes a
// plan: it reads the models and the moves and returns new objects.
import { Sex, predictOffspring } from './kincore.js';
import { TRADE } from './kinboardcore.js';
import { isBreeder, packLeaderOf, relatedBy } from './kinprogramme.js';
import { chanceText, perfectChance } from './kinstrands.js';

// The planner's reasons that name no mate (kinprogramme.js)
export const GENERIC_REASONS = Object.freeze(['breeding programme', 'from the trade centre into a breeding group']);

// At most this many mates are named; the rest are counted
const NAMED_MATES = 3;

// A pair's figures: the expected average of the four genes in its young
// (0..1, predictOffspring) and the chance of a young 100% in all four
// (0..1, perfectChance). null where the genes are unknown.
export function pairFigures(a, b) {
    const pred = predictOffspring(a && a.genes, b && b.genes);
    let offspring = null;
    if (pred) {
        const vals = ['fertility', 'immunity', 'size', 'longevity'].map(k => pred[k] && pred[k].mean).filter(v => typeof v === 'number');
        if (vals.length) offspring = vals.reduce((s, v) => s + v, 0) / vals.length;
    }
    return { offspring, chance: perfectChance(a, b) };
}

const compatible = (a, b) => a.sex === Sex.Unisex || b.sex === Sex.Unisex ? a.sex === b.sex : a.sex !== b.sex;

// The pairs that breed in habitat hab of a model, for one species: two
// breeders (isBreeder) of sexes that breed together. Where only leaders
// breed (info.leaderMale, info.leaderFemale; the game's mating rules, 37 of
// its 86 species) that sex breeds only as its leader. The leader is found
// in the whole grown group, as the planner finds it (packLeaderOf: the one
// leading now, else the eldest), and then must be a breeder: a leader that
// can't breed, or none, leaves its sex no breeder there (kinprogramme.js
// breedingPairs). The run card's figures (run.js herdFigures) and the mates
// named in Why (matesIn) both count these pairs. joining: an animal counted
// in the group though the model has it elsewhere. -> [[a, b]]
export function breedingPairsIn(model, hab, species, info = {}, joining = null) {
    if (!model || hab == null || hab === TRADE) return [];
    const bySpecies = model.groups.get(String(hab));
    let group = (bySpecies && bySpecies.get(species)) || [];
    if (joining && !group.some(a => a.id === joining.id)) group = group.concat([joining]);
    const leader = new Map();
    if (info.leaderMale === true) leader.set(Sex.Male, packLeaderOf(group, Sex.Male));
    if (info.leaderFemale === true) leader.set(Sex.Female, packLeaderOf(group, Sex.Female));
    const list = group.filter(a => isBreeder(a, info) && (!leader.has(a.sex) || leader.get(a.sex) === a));
    const out = [];
    for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) if (compatible(list[i], list[j])) out.push([list[i], list[j]]);
    }
    return out;
}

// The animal's mates in habitat hab of a model: the animals it makes a
// breeding pair with there (breedingPairsIn), not related at or above the
// close-kin line (relatedBy with the species' kin rule). An animal that
// doesn't breed there, as a non-leader where only leaders breed, has
// none. -> [animal]
export function matesIn(model, animal, hab, info = {}, kinRule = 'pedigree') {
    if (!model || !animal || hab == null || hab === TRADE) return [];
    const mates = [];
    for (const [a, b] of breedingPairsIn(model, hab, animal.species, info, animal)) {
        const [self, mate] = a.id === animal.id ? [a, b] : b.id === animal.id ? [b, a] : [null, null];
        if (self && !relatedBy(model, self, mate, kinRule)) mates.push(mate);
    }
    return mates;
}

// The best of an animal's pairs: the highest chance of a 100% young, then
// the best expected young. -> { mate, offspring, chance } | null
export function bestPair(animal, mates) {
    let best = null;
    for (const m of mates) {
        const f = pairFigures(animal, m);
        const key = [f.chance == null ? -1 : f.chance, f.offspring == null ? -1 : f.offspring];
        if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && key[1] > best.key[1])) best = { mate: m, offspring: f.offspring, chance: f.chance, key };
    }
    return best && { mate: best.mate, offspring: best.offspring, chance: best.chance };
}

// as the planner rounds a score (kincore.js offspringScore)
const percentText = v => (v == null ? '' : `${Math.round(v * 100)}%`);

// "Hondo", "Hondo and Zuri", "Hondo, Zuri and Kito", "Hondo, Zuri, Kito and 2 more"
export function namesText(names) {
    const shown = names.slice(0, NAMED_MATES);
    const more = names.length - shown.length;
    if (more > 0) return `${shown.join(', ')} and ${more} more`;
    if (shown.length <= 1) return shown.join('');
    return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

// "Pairs with Hondo: offspring genes 76%, 100% young 1 in 12"; with more than
// one mate the figures are the best pair's ("best offspring genes ...").
export function pairsText(mates, best) {
    const parts = [];
    const lead = mates.length > 1 ? 'best ' : '';
    if (best.offspring != null) parts.push(`${lead}offspring genes ${percentText(best.offspring)}`);
    if (best.chance != null) parts.push(best.chance > 0 ? `100% young ${chanceText(best.chance)}` : 'no 100% young');
    const names = namesText(mates.map(m => m.name || String(m.id)));
    return parts.length ? `Pairs with ${names}: ${parts.join(', ')}` : `Pairs with ${names}`;
}

// Why each move, and its pair's chance (spec 5.3, 5.4).
// args: { after (the model with the plan's moves made, kinboardcore.js
// simulatePlan), info (the species' info), kinRule ('pedigree' | 'genes'),
// moves ([{ id, to, reason }]) }.
// -> [{ id, why, chance (the best new pair's, 0..1; null: no pair or no
// genes), mates ([id]) }], in the moves' order. The moves are not changed.
export function explainMoves({ after, info = {}, kinRule = 'pedigree', moves = [] }) {
    return moves.map(m => {
        const a = after && after.animals.get(String(m.id));
        const reason = m.reason || 'breeding programme';
        if (!a || m.to === TRADE) return { id: String(m.id), why: reason, chance: null, mates: [] };
        const mates = matesIn(after, a, m.to, info, kinRule);
        const best = mates.length ? bestPair(a, mates) : null;
        const generic = GENERIC_REASONS.includes(reason);
        return {
            id: String(m.id),
            why: generic && best ? pairsText(mates, best) : reason,
            chance: best ? best.chance : null,
            mates: mates.map(x => String(x.id)),
        };
    });
}
