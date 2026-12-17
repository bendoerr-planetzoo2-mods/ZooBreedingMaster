// Zoo Breeding Master: stored animals in a plan (spec 8.4; release 1 plan Z9). With Plan with stored animals on, a species'
// stored breeders (zbm.facts.lua "stock") stand in the planner's herd as animals waiting at the trade centre, so it picks
// among them all alike. One it picks is fetched before the run's moves (runner.js). Pure (Node tests).
import { normalizeSnapshot } from './kincore.js';

// a stored animal's id in a plan: it has no entity id, as it has no body in the zoo
const ID = 'stored:';
export const isStored = id => String(id).startsWith(ID);

// The game doesn't say a stored animal's age, only its stage of life: 1 young adult, 2 adult, 3 elderly. Taken as this far
// through the years its species breeds
const STAGE = { 1: 0.25, 2: 0.5, 3: 0.85 };
function ageOf(maturity, facts) {
    const from = facts && facts.maturity, to = facts && facts.infertility;
    if (typeof from !== 'number' || typeof to !== 'number' || to >= 900) return undefined;      // 900: never too old
    return from + (to - from) * STAGE[maturity];
}

// a name as the game's text has it: "[STRING_LITERAL:Value=|Zeinab|]" is a player's own
const nameOf = s => String(s || '').replace(/^\[STRING_LITERAL:Value=\|(.*)\|\]$/, '$1');

// the herd with a species' stored breeders in it. snap: herd.js's, normalized; stock: { animals: [{ guid, name, sex, maturity,
// genes, par }], anc }. One whose body is in the zoo is in the herd already. -> a new snapshot, or the same one with none to add
export function withStock(snap, species, stock) {
    const here = new Set(snap.animals.map(a => a.guid).filter(Boolean));
    const raw = ((stock && stock.animals) || []).filter(a => a && a.guid && !here.has(String(a.guid))).map(a => ({
        id: ID + a.guid, guid: a.guid, name: nameOf(a.name), species, sex: a.sex, lt: 'trade', loc: 'Storage', hab: '',
        age: ageOf(a.maturity, (snap.speciesFacts || {})[species]), ageQ: a.maturity, par: a.par, genes: a.genes,
    }));
    if (!raw.length) return snap;
    const more = normalizeSnapshot({ animals: raw, anc: (stock && stock.anc) || {}, speciesFacts: snap.speciesFacts });
    for (const a of more.animals) a.stored = true;
    return Object.assign({}, snap, { animals: snap.animals.concat(more.animals), anc: Object.assign({}, more.anc, snap.anc) });
}
