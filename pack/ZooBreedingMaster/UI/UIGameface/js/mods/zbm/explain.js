// Zoo Breeding Master: why each move of a run, and its best pair's young
// (spec 5.3, 5.4; release 1 plan Z2, Z4). Pure (Node tests).
//
// Why is the planner's own reason. Where it is only "breeding programme" or
// "from the trade centre into a breeding group", ZBM names the best mate in
// the animal's new group and how many more there are, found with the
// planner's functions on the planned layout ("To breed with Hondo or 2
// others"). A mate that is still too young is named with the age it breeds
// from; a pack's new leader gets that age too, whichever of the two it is.
// An animal with no mate where it goes makes room where it was, when others
// of the run come there. why.js words all this for the card.
// Explaining never changes a plan: it reads the models and the moves and
// returns new objects.
import { Sex, predictOffspring } from './kincore.js';
import { TRADE } from './kinboardcore.js';
import { AUTO_LIMITS, projectGrownUp } from './kinautocore.js';
import { isBreeder, packLeaderOf, relatedBy } from './kinprogramme.js';
import { perfectChance } from './kinstrands.js';

// The planner's reasons that name no mate (kinprogramme.js)
export const GENERIC_REASONS = Object.freeze(['breeding programme', 'from the trade centre into a breeding group']);
const LEADS = /to lead a pack \(only the leaders breed\)$/;

const GENES = Object.freeze(['fertility', 'immunity', 'size', 'longevity']);

// A pair's figures (0..1), null where the genes are unknown:
//   offspring  the expected average of the four genes in its young
//   top        the best average its young can have (each gene at its most:
//              the genes pass on apart, so one young can have all four)
//   chance     the chance of a young 100% in all four (perfectChance)
export function pairFigures(a, b) {
    const pred = predictOffspring(a && a.genes, b && b.genes);
    const mean = f => {
        const vals = pred ? GENES.map(k => pred[k] && pred[k][f]).filter(v => typeof v === 'number') : [];
        return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    };
    return { offspring: mean('mean'), top: mean('max'), chance: perfectChance(a, b) };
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
// the best young possible, then the best average young.
// -> { mate, offspring, top, chance } | null
export function bestPair(animal, mates) {
    let best = null;
    const n = v => (v == null ? -1 : v);
    const better = (x, y) => n(x.chance) - n(y.chance) || n(x.top) - n(y.top) || n(x.offspring) - n(y.offspring);
    for (const mate of mates) {
        const f = Object.assign({ mate }, pairFigures(animal, mate));
        if (!best || better(f, best) > 0) best = f;
    }
    return best;
}

const nameOf = a => a.name || String(a.id);

// The age an animal breeds from when it is still under it, else null: the plan counts one as a breeder half a year early
// (spec 5.4, 7.7), and then it makes no pair to name
export function tooYoungUntil(a, info = {}) {
    const from = info && info.fertilityAges ? info.fertilityAges.maturity : null;
    return a && typeof from === 'number' && typeof a.age === 'number' && a.age < from ? from : null;
}
const youngText = from => `too young until ${Number(from.toFixed(1))} years`;
const fromText = from => `from ${Number(from.toFixed(1))} years old`;

// "To breed with Hondo", "To breed with Hondo or 2 others"
export function mateText(mate, more = 0) {
    return `To breed with ${nameOf(mate)}${more > 0 ? ` or ${more} other${more === 1 ? '' : 's'}` : ''}`;
}

// Why each move, and its best pair's figures (spec 5.3, 5.4).
// args: { after (the model with the plan's moves made, kinboardcore.js
// simulatePlan), info (the species' info), kinRule ('pedigree' | 'genes'),
// moves ([{ id, to, reason }]), homeOf(id) -> { id, name } of the habitat an
// animal leaves, or null }.
// -> [{ id, why, offspring, top, chance (the best pair's, pairFigures;
// null: no pair or no genes), mates (the names, the best's first) }], in
// the moves' order. The moves are not changed.
export function explainMoves({ after, info = {}, kinRule = 'pedigree', moves = [], homeOf = () => null }) {
    const grown = new Map();        // species -> the planned herd with the ones about to breed grown up, as the planner sees it
    const grownOf = sp => {
        if (!grown.has(sp)) grown.set(sp, projectGrownUp(after, sp, info, AUTO_LIMITS.growUpYears));
        return grown.get(sp);
    };
    return moves.map(m => {
        const a = after && after.animals.get(String(m.id));
        const reason = m.reason || 'breeding programme';
        const none = { id: String(m.id), why: reason, offspring: null, top: null, chance: null, mates: [] };
        if (!a || m.to === TRADE) return none;
        const generic = GENERIC_REASONS.includes(reason);
        let mates = matesIn(after, a, m.to, info, kinRule), young = '';
        if (!mates.length) {
            if (!generic && !LEADS.test(reason)) return none;
            const from = tooYoungUntil(a, info);
            if (from != null && generic) return Object.assign(none, { why: youngText(from) });
            mates = matesIn(grownOf(a.species), a, m.to, info, kinRule);
            if (!mates.length) {
                if (!generic) return none;
                const home = homeOf(a.id);
                return home && moves.some(x => String(x.to) === home.id) ? Object.assign(none, { why: `makes room in ${home.name}` }) : none;
            }
            young = `, ${fromText(info.fertilityAges.maturity)}`;
        }
        const best = bestPair(a, mates);
        return {
            id: String(m.id),
            why: (generic ? mateText(best.mate, mates.length - 1) : reason) + young,
            offspring: best.offspring,
            top: best.top,
            chance: best.chance,
            mates: [best.mate].concat(mates.filter(x => x !== best.mate)).map(nameOf),
        };
    });
}
