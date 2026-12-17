// Zoo Breeding Master: whether a plan still fits the zoo (spec 4.8), and what it was made without (4.10). Release 1 plan
// Z5. Pure (Node tests). What a plan uses is noted as it is made (usesOf) and compared with each new herd (staleWhy): the
// animals it moves, the habitats it moves them into, the species' settings. The rest of the zoo may change as it likes.
import { TRADE } from './kinboardcore.js';
import { isStored } from './stored.js';

// where an animal is: a habitat's id, 'trade' or ''
export const homeOf = a => a.hab || (a.lt === 'trade' ? TRADE : '');
const living = a => a && a.alive !== false;

// who is in a habitat: this species' adults and young, and the other species there. sent: moves made whose animal may not be
// there yet (runner.js), [{ id, to }]: it counts as where it is going
function groupOf(model, species, hab, sent) {
    const adults = new Map(), young = new Set(), others = new Set();
    const to = new Map((sent || []).map(s => [String(s.id), String(s.to)]));
    for (const a of model.animals.values()) {
        if (!living(a) || a.exhibit) continue;
        if ((to.has(String(a.id)) ? to.get(String(a.id)) : homeOf(a)) !== hab) continue;
        if (a.species !== species) others.add(a.species);
        else if (a.juv) young.add(String(a.id));
        else adults.set(String(a.id), a.name);
    }
    return { adults, young, others };
}

// moves: [{ id, to }]; settings: the species' settings as one text (settings.js planPrint). left: the habitats they leave
// count too, as Thin out goes by how many live there (spec 4.8)
export function usesOf(model, species, moves, settings = '', sent = [], left = false) {
    const habitats = new Map();
    const from = left ? moves.map(m => ({ to: homeOf(model.animals.get(String(m.id))) })) : [];
    for (const m of moves.concat(from)) {
        const hab = String(m.to);
        if (hab !== TRADE && !habitats.has(hab)) habitats.set(hab, groupOf(model, species, hab, sent));
    }
    const animals = moves.map(m => {
        const a = model.animals.get(String(m.id));
        return { id: String(m.id), name: (a && a.name) || String(m.id), home: a ? homeOf(a) : '', preg: !!(a && a.preg) };
    });
    return { species, animals, habitats, settings };
}

// What has changed since, in words, or null when the plan still fits. names: { species(id), place(habitat id) }
export function staleWhy(uses, model, settings, names, sent = []) {
    if (!model) return null;
    if (settings !== uses.settings) return 'Its settings have changed';
    for (const x of uses.animals) {
        if (isStored(x.id)) continue;       // not in the herd: the visit to storage tells whether it is still there
        const a = model.animals.get(x.id);
        if (!living(a)) return `${x.name} is no longer in the zoo`;
        if (a.moving) return `${x.name} is being moved`;
        if (homeOf(a) !== x.home) return `${x.name} has moved`;
        if (a.preg && !x.preg) return `${x.name} is pregnant`;
    }
    for (const [hab, was] of uses.habitats) {
        const now = groupOf(model, uses.species, hab, sent);
        const place = names.place(hab);
        for (const sp of now.others) if (!was.others.has(sp)) return `${names.species(sp)} moved into ${place}`;
        for (const [id, name] of now.adults) if (!was.adults.has(id)) return was.young.has(id) ? `${name} has grown up in ${place}` : `${name} is in ${place} now`;
        for (const [id, name] of was.adults) if (!now.adults.has(id)) return living(model.animals.get(id)) ? `${name} has left ${place}` : `${name} is no longer in the zoo`;
    }
    return null;
}

// What the game didn't say when the plan was made, so the planner used its estimates (PZ2QoL's programmeWarnings,
// kinboard.js), as at most two lines. info: the species' facts (null: none), habitats: the ids the programme planned with,
// place(id) -> its name; breeds: the breeding chances count too (not for Thin out alone); stored: it fetches an animal from storage
export function estimatesOf(info, habitats, place, breeds = true, stored = false) {
    if (!info) return ['Uses estimates: the game gave no rules for this species'];
    const missing = [], out = [];
    if (breeds && (!Array.isArray(info.conception) || !info.conception.length)) missing.push('breeding chances');
    const room = info.habitats || {};
    const measuring = habitats.filter(h => room[h] && room[h].calculating);
    const unknown = habitats.filter(h => !measuring.includes(h) && !(room[h] && room[h].available));
    if (unknown.length) missing.push(`space figures for ${unknown.map(place).join(', ')}`);
    if (stored) missing.push('ages for stored animals');
    if (missing.length) out.push(`Uses estimates: the game gave no ${missing.join(' and no ')}`);
    if (measuring.length) out.push(`The game is still measuring ${measuring.map(place).join(', ')}`);
    return out;
}
