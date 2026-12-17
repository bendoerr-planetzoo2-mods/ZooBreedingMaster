// Zoo Breeding Master: the zoo's animals (release 1 plan Z4): BEAST's park snapshot (its data.js, subscribe('park')),
// the same fields PZ2QoL's own scan gave, as the planner's model; and what the page says of each species. Pure (Node
// tests).
import { buildKinModel, isCollective, normalizeSnapshot, Sex, DEFAULT_CLOSE_KINSHIP } from './kincore.js';
import { speciesFingerprints } from './kinautocore.js';
import { withStock } from './stored.js';

// the groups of fields a plan reads (BEAST parkdata.js GROUPS)
export const HERD_FIELDS = Object.freeze(['genes', 'parents', 'bonds', 'growth']);

export function createHerd() {
    let snap = null;
    let given = null;           // BEAST's object snap was made from
    let models = new Map();     // close-kin line -> the model built with it
    let rows = null;

    return {
        // a new snapshot: BEAST's is shared and read-only, normalizeSnapshot copies what it keeps
        take(snapshot) {
            if (snapshot === given) return;     // the page and a run both watch the herd
            given = snapshot;
            snap = normalizeSnapshot(snapshot);
            models = new Map();
            rows = null;
        },
        known: () => !!snap,
        seq: () => (snap ? snap.seq : 0),
        // the planner's model; kinship: the species' close-kin line (Advanced, "Close kin from")
        model(kinship = DEFAULT_CLOSE_KINSHIP) {
            if (!snap) return null;
            if (!models.has(kinship)) models.set(kinship, buildKinModel(snap, { closeKinship: kinship }));
            return models.get(kinship);
        },
        // the same with a species' stored breeders waiting at the trade centre (stored.js), for one plan: not kept
        modelWith(kinship, species, stock) {
            const all = snap && withStock(snap, species, stock);
            return all === snap ? this.model(kinship) : buildKinModel(all, { closeKinship: kinship });
        },
        // what a species' plan depends on, as one string ('' when it has no animals)
        print(species) {
            const m = this.model();
            return (m && speciesFingerprints(m).get(species)) || '';
        },
        // every species with living animals here, no exhibits, shoals or colonies: [{ species, animals, adults, young,
        // males, females, habitats (ids), trade, sample (an animal's id) }]
        species() {
            if (rows || !snap) return rows || [];
            const by = new Map();
            for (const a of snap.animals) {
                if (a.exhibit || !a.species || !a.alive || isCollective(snap, a.species)) continue;
                let s = by.get(a.species);
                if (!s) by.set(a.species, s = { species: a.species, animals: 0, adults: 0, young: 0, males: 0, females: 0, habitats: new Set(), trade: 0, sample: a.id });
                s.animals += 1;
                s[a.juv ? 'young' : 'adults'] += 1;
                if (a.sex === Sex.Male) s.males += 1;
                else if (a.sex === Sex.Female) s.females += 1;
                if (a.hab) s.habitats.add(a.hab);
                else if (a.lt === 'trade') s.trade += 1;
            }
            rows = Array.from(by.values()).map(s => Object.assign(s, { habitats: Array.from(s.habitats) }));
            return rows;
        },
        of(species) {
            return this.species().find(s => s.species === species) || null;
        },
    };
}
