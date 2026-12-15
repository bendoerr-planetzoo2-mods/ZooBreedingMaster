// A zoo from a Helix roster (Helix `scripts/pz.sh roster`: data.json), for
// the replay on the owner's herds (release 1 plan Z3). Pure. The roster is
// the owner's save data: never committed; the replay reads it from a path.
//
// roster: { animals: [{ id (GUID), sp (display name), name, sex 'M'|'F',
//   age, status (the zoo's name, 'Ancestor only', ...), hab (habitat name),
//   mo, fa, st: { V|L|F|I: [strand A, strand B] } }] }
// species: Helix `app/data/species.json` .species (Zoopedia, keyed by the
//   game's species id: adult, sterile, groupMin, groupMax, maxMales,
//   maxFemales, interbirth, mating).
// mating: the game's mating rules (animals.fdb Social_MatingRules, exported
//   by tools/mating_rules.py; the game's data, never committed), keyed by the
//   game's species id: OnlyLeaderMaleCanMate, OnlyLeaderFemaleCanMate,
//   MourningSeasons, ... Read as PZ2QoL reads it in the game (pz2qol.kin.lua):
//   leaderMale, leaderFemale only when set, mourningSeasons.
// The game-side facts the roster lacks are filled plainly: no contraception,
// room from the group size, a species may move between its own habitats, no
// pair bonds (every animal has no mates and no bond, so no plan weighs
// splitting a bonded pair or the mourning after it; the parity test's bonded
// zoos cover bonds). Both planners get the same zoo, so parity holds
// whatever they are.
import { Sex } from '../../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kincore.js';

const MATING = { Polygynous: 'polygyny', Monogamous: 'monogamy', Polyandrous: 'polyandry', Promiscuous: 'mixed' };
const DEFAULT_FACTS = { adult: 3, sterile: null, groupMin: 2, groupMax: 10, maxMales: 1, maxFemales: 9, interbirth: 1, mating: 'Polygynous' };

const words = s => new Set(String(s).replace(/'/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').split(/[\s_]+/).filter(Boolean).map(w => w.toLowerCase()));

// The game's species id for a display name: the id whose words hold all of
// the name's, with the fewest others ("Gemsbok" -> Oryx_Gemsbok). null: none.
export function speciesIdFor(display, species) {
    const want = words(display);
    let best = null, extra = Infinity;
    for (const id of Object.keys(species || {})) {
        const have = words(id);
        if (![...want].every(w => have.has(w))) continue;
        const e = have.size - want.size;
        if (e < extra) {
            best = id;
            extra = e;
        }
    }
    return best;
}

// One species' mating rules as PZ2QoL's Lua passes them to the planner
// (Kin._SpeciesDb, SpeciesInfo): only leaders breed (kinprogramme.js
// groupRule), the seasons a monogamous animal mourns its mate (packMourn).
const yes = v => v === true || v === 1 || v === '1' || v === 'true';
export function matingFacts(rule) {
    const out = {};
    if (yes(rule.OnlyLeaderMaleCanMate)) out.leaderMale = true;
    if (yes(rule.OnlyLeaderFemaleCanMate)) out.leaderFemale = true;
    const n = rule.MourningSeasons == null ? NaN : Number(rule.MourningSeasons);
    if (n >= 0) out.mourningSeasons = n;
    return out;
}

export function rosterZoos(roster) {
    const out = new Set();
    for (const a of roster.animals || []) if (a.status && a.status !== 'Ancestor only' && a.status !== 'Market offer' && a.hab) out.add(a.status);
    return [...out].sort();
}

// -> { snap, species: [display name], info: { sp: speciesInfo }, dest,
//      unknown: [display names with no Zoopedia facts],
//      noRules: [display names with no mating rules] }
// A species with no Zoopedia facts is found in the mating rules by the same
// words.
export function zooFromRoster(roster, zoo, species = {}, mating = {}) {
    const all = roster.animals || [];
    const live = all.filter(a => a.status === zoo);
    const habNames = [...new Set(live.map(a => a.hab).filter(Boolean))].sort();
    const habId = new Map(habNames.map((n, i) => [n, String(i + 1)]));
    const names = [...new Set(live.map(a => a.sp))].sort();
    const facts = {}, rules = {}, unknown = [], noRules = [];
    for (const sp of names) {
        const id = speciesIdFor(sp, species);
        if (!id) unknown.push(sp);
        facts[sp] = Object.assign({}, DEFAULT_FACTS, id ? species[id] : {});
        const rid = id || speciesIdFor(sp, mating);
        const rule = rid && mating ? mating[rid] : null;
        if (!rule) noRules.push(sp);
        rules[sp] = rule ? matingFacts(rule) : {};
    }
    const genes = st => (st ? { S: st.V.join(''), L: st.L.join(''), F: st.F.join(''), I: st.I.join('') } : null);
    const animals = live.map(a => {
        const f = facts[a.sp];
        const hab = a.hab ? habId.get(a.hab) : '';
        return {
            id: a.id, key: 'animal_' + a.id, guid: a.id, name: a.name, species: a.sp, sex: a.sex === 'F' ? Sex.Female : Sex.Male,
            juv: a.age < f.adult, contra: false, infertile: f.sterile != null && a.age >= f.sterile, preg: false, alive: true,
            hab, loc: a.hab || 'Trade Centre', lt: hab ? 'habitat' : 'trade', moving: false, age: a.age,
            par: [a.mo, a.fa].filter(Boolean), mates: [], alpha: false, genes: genes(a.st), bond: null,
        };
    });
    const anc = {};
    for (const a of all) if (a.status !== zoo) anc[a.id] = [a.mo, a.fa].filter(Boolean);
    const habitats = habNames.map(n => ({ id: habId.get(n), name: n, kind: 'habitat' }));
    const snap = {
        v: 1, seq: 1, scope: 'park', mode: 'franchise', park: zoo,
        habitats, habs: habitats.map(h => ({ id: h.id, name: h.name, hid: h.id })),
        animals, anc,
        speciesFacts: Object.fromEntries(names.map(sp => [sp, { maturity: facts[sp].adult, infertility: facts[sp].sterile == null ? 999 : facts[sp].sterile, life: 30 }])),
        tradeCentre: { id: '99', name: 'Trade Centre' },
    };
    const info = {}, bySpecies = {};
    for (const sp of names) {
        const f = facts[sp];
        const own = [...new Set(live.filter(a => a.sp === sp && a.hab).map(a => habId.get(a.hab)))];
        info[sp] = Object.assign({
            social: { min: f.groupMin, max: f.groupMax },
            mating: MATING[f.mating] || 'mixed',
            fertilityAges: { maturity: f.adult, infertility: f.sterile == null ? 999 : f.sterile },
            sexMax: { male: f.maxMales, female: f.maxFemales },
            interBirthYears: f.interbirth,
            habitats: Object.fromEntries(own.map(h => [h, {}])),
        }, rules[sp]);
        bySpecies[sp] = Object.fromEntries(own.map(h => [h, { ok: true }]));
    }
    return { snap, species: names, info, dest: { bySpecies, habitats: habitats.map(h => ({ id: h.id, name: h.name })), tradeCentre: { id: '99', name: 'Trade Centre' } }, unknown, noRules };
}
