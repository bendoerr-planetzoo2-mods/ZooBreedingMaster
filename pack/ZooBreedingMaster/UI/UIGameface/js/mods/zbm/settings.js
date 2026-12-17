// Zoo Breeding Master: each species' settings in this zoo (spec 7; release 1 plan Z4), kept in the zoo's data
// (zoostore.js). Pure (Node tests).
//
// Where each is kept: Auto, Run every, Room kept, Trade centre breeders, Moves and Thin out first are Auto mode's own,
// in its ledger as PZ2QoL keeps them (data.auto, kinautoledger.js), with the next run and the animals hands off; the
// rest in data.more[species]: { ratio, kin, tune }; the habitats the player picked, as PZ2QoL's board keeps the ones set
// aside, in data.habitats (kinboardcore.js: matched to today's habitats by their own id, name and residents, since a
// habitat's entity id changes with each load). Only what the player changed is kept, and in data.emptied, kept the same way
// without residents, the habitats a run moved a species' last animal out of.
import { FILL_STEPS } from './kincull.js';
import { EVERY_CHOICES, normalizeSpecies } from './kinautocore.js';
import { isPinnedAnimal, normalizeLedger, setSpeciesSettings, speciesOn, speciesSettings, togglePinAnimal } from './kinautoledger.js';
import { TRADE, assignedHabitatsOf, assignmentsFromSection, fullHabitatList, habitatPrints, printOf, rekeyAssignments } from './kinboardcore.js';
import { DEFAULT_CLOSE_KINSHIP } from './kincore.js';
import { PROGRAMME_STEPS, RATIO_CHOICES } from './kinprogramme.js';
import { PROGRAMME_TUNING, START_TUNING, speciesTuning, tuningChoice } from './kinprogtune.js';

// ----- the settings as the page draws them (spec 7.2 to 7.4): { key, label, kind: 'toggle' | 'switch' | 'list',
// choices: [{ id, label }] }. A key "tune.x" is the planner's fine tuning x (kinprogtune.js)
const choices = (...list) => Object.freeze(list.map(([id, label]) => Object.freeze({ id, label })));
const setting = (key, label, kind, list) => Object.freeze({ key, label, kind, choices: list || null });
const EVERY_WORDS = { 1: '1 month', 3: '3 months', 6: '6 months', 12: '1 year' };
const STEP_WORDS = ['Fewest', 'Fewer', 'Balanced', 'Best genetics'];
const RATIO_WORDS = { auto: 'The game\'s', '1:*': 'Harem', '*:1': 'One female', mixed: 'Mixed' };
const tuned = (key, label, words = {}) => setting(`tune.${key}`, label, 'list',
    choices(...PROGRAMME_TUNING.find(t => t.key === key).choices.map(c => [c.id, words[c.id] || c.label])));

export const UP_FRONT = Object.freeze([
    setting('habitats', 'Habitats', 'habitats'),
    setting('tune.goal', 'Breeding goal', 'toggle', choices(['default', 'Average young'], ['ceiling', 'Push the ceiling'])),
    setting('every', 'Run every', 'toggle', choices(...EVERY_CHOICES.map(n => [n, EVERY_WORDS[n]]))),
    setting('fill', 'Room kept for adults', 'toggle', choices(...FILL_STEPS.map(f => [f.id, f.id === 'core' ? 'Core' : f.label]))),
    setting('trade', 'Trade centre breeders', 'switch'),
]);
export const MORE = Object.freeze([
    setting('ratio', 'Make-up', 'list', choices(...RATIO_CHOICES.map(r => [r, RATIO_WORDS[r] || r]))),
    setting('pins', 'Hands off', 'animals'),
    setting('step', 'Moves', 'toggle', choices(...PROGRAMME_STEPS.map((s, i) => [i, STEP_WORDS[i]]))),
    setting('thin', 'Thin out first', 'switch'),
]);
export const ADVANCED = Object.freeze([
    tuned('bondBreakCost', 'Split a bonded pair'),
    tuned('kinRule', 'Who counts as related', { genes: 'Young\'s genes' }),
    setting('kin', 'Close kin from', 'list', choices([0.25, '1/4'], [0.125, '1/8'], [0.0625, '1/16'], [0.03125, '1/32'])),
    tuned('relatedPenalty', 'Related pairs together'),
    tuned('spareOut', 'Spare adults', { default: 'Trade centre' }),
    tuned('outsiderCost', 'Join a settled group', { default: 'As Moves' }),
    tuned('overCapacityPenalty', 'Habitat room'),
    tuned('structurePenalty', 'Group make-up limit'),
    tuned('lineBonus', 'Mix of family lines'),
    tuned('strandBonus', 'Strand bonus'),
    tuned('moveCost', 'Cost of a move', { default: 'As Moves' }),
]);

const DATE_SLACK = 0.02;        // months: dates are kept rounded (a hold's to a thousandth of a year)
const plain = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const KIN_LINES = ADVANCED.find(s => s.key === 'kin').choices.map(c => c.id);

// data: the zoo's live data object (zoostore.js data()). token: this page's load (an entity id counts only within it)
export function createSettings(data, token) {
    data.auto = normalizeLedger(data.auto);
    data.more = plain(data.more);
    data.habitats = plain(data.habitats);
    data.emptied = plain(data.emptied);
    const moreOf = sp => plain(data.more[sp]);

    const tuneOf = sp => (moreOf(sp).tune ? speciesTuning(moreOf(sp).tune) : Object.assign({}, START_TUNING));

    function setMore(sp, patch) {
        const m = Object.assign({}, moreOf(sp), patch);
        if (m.ratio === 'auto' || !RATIO_CHOICES.includes(m.ratio)) delete m.ratio;
        if (m.kin === DEFAULT_CLOSE_KINSHIP || !KIN_LINES.includes(m.kin)) delete m.kin;
        if (Object.keys(m).length) data.more[sp] = m;
        else delete data.more[sp];
    }

    // a section with a species put on one habitat, or taken off it
    function mark(section, sp, model, id, on, name = '') {
        const prints = habitatPrints(model);
        let print = prints.find(p => p.id === String(id));
        // a habitat only the game's list knows about (built since the last snapshot)
        if (!print) prints.push(print = { id: String(id), name, names: new Set(name ? [name.trim().toLowerCase()] : []), hid: null, guids: [] });
        const out = rekeyAssignments(section, prints, token, { countMisses: false });
        const entry = Object.assign({ species: [] }, out[print.id] || printOf(print), { seen: token });
        entry.species = entry.species.filter(x => x !== sp).concat(on ? [sp] : []);
        if (entry.species.length) out[print.id] = entry;
        else delete out[print.id];
        return out;
    }
    const inSection = (section, sp, model) => assignedHabitatsOf(assignmentsFromSection(section, habitatPrints(model), token), sp);
    // an emptied habitat is never found again by who lived there: they live elsewhere now
    const nobody = section => Object.fromEntries(Object.entries(section).map(([k, e]) => [k, Object.assign({}, e, { guids: [] })]));
    const setEmptied = (sp, model, id, on) => { data.emptied = nobody(mark(data.emptied, sp, model, id, on)); };

    const api = {
        ledger: data.auto,
        // { on, every, step, trade, thin, fill, next (Auto's ledger); ratio, kin, tune }
        of(sp) {
            const m = moreOf(sp);
            return Object.assign({}, speciesSettings(data.auto, sp), {
                ratio: RATIO_CHOICES.includes(m.ratio) ? m.ratio : 'auto',
                kin: KIN_LINES.includes(m.kin) ? m.kin : DEFAULT_CLOSE_KINSHIP,
                tune: tuneOf(sp),
            });
        },
        // a setting's value by its key above
        get(sp, key) {
            if (key.startsWith('tune.')) return tuningChoice(tuneOf(sp), key.slice(5)).id;
            return api.of(sp)[key];
        },
        // nowMonths: the park's calendar (kinautocore.js calendarMonths), null when not known yet
        set(sp, key, value, nowMonths = null) {
            if (key.startsWith('tune.')) {
                const tune = tuneOf(sp);
                tune[key.slice(5)] = value;
                setMore(sp, { tune: speciesTuning(tune) });
            } else if (key === 'ratio' || key === 'kin') {
                setMore(sp, { [key]: value });
            } else {
                setSpeciesSettings(data.auto, sp, normalizeSpecies(Object.assign({}, speciesSettings(data.auto, sp), { [key]: value })), nowMonths);
            }
        },
        // what of them a plan depends on, as one text (plancheck.js): not Auto, nor how often it runs
        planPrint(sp, model) {
            const s = api.of(sp);
            const aside = Array.from(api.habitats(model)).filter(([, set]) => set.has(sp)).map(([hab]) => String(hab)).sort();
            return JSON.stringify([s.step, s.trade, s.thin, s.fill, s.ratio, s.kin, s.tune, aside, api.pins(sp, model).map(a => a.id).sort()]);
        },
        // the species on Auto
        auto: () => speciesOn(data.auto),
        // the zoo's date once it has loaded. This data is the player's, not the save's: with an older save loaded, what it has
        // from later never happened here. So a next run further off than one Run every is due, and a hold dated later is none
        loadedAt(months) {
            for (const s of Object.values(data.auto.sp)) if (s.next > months + s.every + DATE_SLACK) s.next = 0;
            for (const [g, list] of Object.entries(data.auto.hist)) {
                const was = list.filter(h => h[2] * 12 <= months + DATE_SLACK);
                if (was.length === list.length) continue;
                if (was.length) data.auto.hist[g] = was;
                else delete data.auto.hist[g];
                delete data.auto.leave[g];
            }
        },

        // ----- the habitats the player picked: habitat id -> Set(species), as the planner takes it
        habitats: model => assignmentsFromSection(data.habitats, habitatPrints(model), token),
        // where a species may go -> { ids, picked: by the player }. Till the player picks, they are the ones it lives in or is on
        // its way to (sent: runner.js), and the ones a run emptied, unless others live there now or are to. Never another empty one
        placesOf(sp, model, sent = []) {
            const picks = api.habitats(model), picked = assignedHabitatsOf(picks, sp);
            if (picked.length) return { ids: picked, picked: true };
            const own = new Set(), others = new Set();
            for (const a of model.animals.values()) if (a.hab && a.alive !== false) (a.species === sp ? own : others).add(String(a.hab));
            for (const { id, to } of sent) {
                const a = model.animals.get(String(id));
                if (a && to !== TRADE) (a.species === sp ? own : others).add(String(to));
            }
            for (const h of inSection(data.emptied, sp, model)) if (!others.has(h) && !picks.has(h)) own.add(h);
            return { ids: Array.from(own), picked: false };
        },
        // the player's list is there and leaves it out: a run going on moves nobody there
        unticked(sp, model, to) {
            const picked = assignedHabitatsOf(api.habitats(model), sp);
            return to !== TRADE && picked.length > 0 && !picked.includes(String(to));
        },
        // one ticked or unticked. The first change keeps the others as they were; with the last one gone it is where the
        // species lives again. One picked for a species is no longer the one a run emptied, whosever that was
        toggleHabitat(sp, model, id, name = '', sent = []) {
            const { ids, picked } = api.placesOf(sp, model, sent);
            const on = !ids.includes(String(id));
            const rest = picked ? [] : ids.filter(h => h !== String(id));
            if (picked || on || rest.length) data.habitats = mark(data.habitats, sp, model, id, on, name);
            for (const h of rest) data.habitats = mark(data.habitats, sp, model, h, true);
            for (const [h, list] of assignmentsFromSection(data.emptied, habitatPrints(model), token)) for (const x of list) if (x === sp || (on && h === String(id))) setEmptied(x, model, h, false);
        },
        // a run moved an animal, from and to a habitat's id, or 'trade'. gone: the ids of those it has moved or will, which the
        // herd may still show where they were. The last one out leaves the habitat to its species; one it goes to isn't empty
        ranFrom(sp, model, from, to, gone = new Set()) {
            const left = Array.from(model.animals.values()).some(a => a.species === sp && a.alive !== false && String(a.hab) === String(from) && !a.moving && !gone.has(String(a.id)));
            const kept = inSection(data.emptied, sp, model);
            if (from && from !== TRADE && !left && !kept.includes(String(from))) setEmptied(sp, model, from, true);
            if (kept.includes(String(to))) setEmptied(sp, model, to, false);
        },
        // a new herd: an emptied habitat somebody lives in is nobody's emptied one any more, also once they leave. One on its
        // way out doesn't count: with a keeper's job, or in gone (as ranFrom). -> whether one was, so this is saved
        filled(model, gone = new Set()) {
            const lived = new Set(Array.from(model.animals.values()).filter(a => a.hab && a.alive !== false && !a.moving && !gone.has(String(a.id))).map(a => String(a.hab)));
            const full = Array.from(assignmentsFromSection(data.emptied, habitatPrints(model), token)).filter(([h]) => lived.has(h));
            for (const [h, list] of full) for (const sp of list) setEmptied(sp, model, h, false);
            return full.length > 0;
        },
        // a new herd: a habitat renamed since is kept by its new name, as an empty one is found again by that alone after a
        // restart (the game numbers its habitats anew). -> whether one was, so this is saved
        renamed(model) {
            const names = () => [data.habitats, data.emptied].map(s => Object.values(s).map(e => e.name).join('|')).join('||');
            const was = names();
            if (was === '||') return false;
            const prints = habitatPrints(model);
            data.habitats = rekeyAssignments(data.habitats, prints, token, { countMisses: false });
            data.emptied = nobody(rekeyAssignments(data.emptied, prints, token, { countMisses: false }));
            return names() !== was;
        },
        // once a page, with the zoo's first model: today's ids and fresh fingerprints; a habitat gone for three loads is
        // dropped. From then on one found is known by its id, whatever the player calls it (seen)
        rekey(model) {
            const prints = habitatPrints(model), here = new Set(prints.map(p => p.id));
            const again = section => {
                const out = rekeyAssignments(section, prints, token, { countMisses: fullHabitatList(model) });
                for (const [id, e] of Object.entries(out)) if (here.has(id)) e.seen = token;
                return out;
            };
            data.habitats = again(data.habitats);
            data.emptied = nobody(again(data.emptied));
            api.filled(model);
        },

        // ----- hands off, by the animal's GUID (Auto's ledger)
        pinned: (model, id) => isPinnedAnimal(data.auto, model, id),
        togglePin: (model, id) => togglePinAnimal(data.auto, model, id),
        pins(sp, model) {
            return model ? Array.from(model.animals.values()).filter(a => a.species === sp && isPinnedAnimal(data.auto, model, a.id)) : [];
        },
    };
    return api;
}
