// Zoo Breeding Master: one species' run planned for the zoo as it is now (spec 4.1, 4.7; release 1 plan Z4): Thin out
// first when the species' setting says so, then the programme, with PZ2QoL's own steps (kinautocore.js prepareAutoRun,
// finishAutoRun) around its search (kinprogramme.js), in slices so the page keeps drawing; or Thin out alone (spec 9.1). The
// result is a run's record (run.js makeRun), planned and not moved. One plan at a time. No game imports at the top, so Node tests it.
import { calendarMonths, finishAutoRun, prepareAutoRun, programmeOptionsFor } from './kinautocore.js';
import { ledgerView } from './kinautoledger.js';
import { perfectStateOf, planProgrammeAsync } from './kinprogramme.js';
import { runTuning, tuningCull } from './kinprogtune.js';
import { CPU_STEPS, deepSettings, getOptimiser } from './kinprogdeep.js';
import { perfectSummary } from './kinstrands.js';
import { getPref, SEARCH_PREF, STORED_PREF } from './globals.js';
import { assignedHabitatsOf } from './kinboardcore.js';
import { estimatesOf, usesOf } from './plancheck.js';
import { makeRun, placeName } from './run.js';
import { isStored } from './stored.js';

export const FACTS_MS = 60000;      // a species' facts are asked again after this (PZ2QoL: its rules 60 s, its places 30 s)

// Where a species may go. With none of its habitats set aside: the ones it lives in and the free ones that suit it (spec
// 7.3); the carried planner would use every habitat the game allows, and put flamingos in with hyenas (S37). sent: moves
// made whose animal may not be there yet (runner.js), [{ id, to }]: the habitat it goes to isn't free. -> the destinations,
// with the habitats where only other species live refused; the given ones are not changed
export function placesFor(destinations, model, species, assignments, sent = []) {
    const all = destinations.bySpecies && destinations.bySpecies[species];
    if (!all || assignedHabitatsOf(assignments, species).length) return destinations;
    const own = new Set(), others = new Set();
    for (const a of model.animals.values()) if (a.hab && a.alive !== false) (a.species === species ? own : others).add(String(a.hab));
    for (const { id, to } of sent) {
        const a = model.animals.get(String(id));
        if (a) (a.species === species ? own : others).add(String(to));
    }
    const mine = Object.fromEntries(Object.entries(all).map(([h, d]) => [h, d.ok && others.has(h) && !own.has(h) ? { ok: false, reason: 'Another species lives there' } : d]));
    return Object.assign({}, destinations, { bySpecies: Object.assign({}, destinations.bySpecies, { [species]: mine }) });
}

// why Thin out moves nothing: the habitat furthest over its room, and how many there a run moved within the year. thin:
// kincull.js cullPlan's; held: whether Auto's hold keeps an animal (kinautocore.js locksOf)
function thinNote(thin, place, held) {
    const over = ((thin && thin.habitats) || []).map(h => ({ place: place(h.hab), n: h.keptAdults - h.target, held: h.keep.filter(k => held(k.id)).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n)[0];
    if (!over) return 'No habitat has more adults than the room kept for them';
    return `${over.place} has ${over.n} adult${over.n === 1 ? '' : 's'} more than the room kept for them, but none to spare${over.held ? `: ${over.held} ${over.held === 1 ? 'was' : 'were'} moved within the year, so Auto leaves ${over.held === 1 ? 'it' : 'them'} there` : ''}`;
}

// env: { asks (asks.js), herd (herd.js), settings() (settings.js), now(), search (kinprogramme.js planProgrammeAsync when left
// out; a test sees what it is given), sent() (runner.js: the moves whose animals may not have arrived) }
export function createPlanner(env) {
    const search = env.search || planProgrammeAsync;
    const sent = env.sent || (() => []);
    const facts = new Map();        // species -> { at, habitats, value }
    let zoo = null;                 // the last answer about the zoo: { mode, year, month, monthProp, tcMax, tcCount }
    const missed = new Set();       // GUIDs a run went to fetch from storage that weren't there any more
    let shut = null;                // why no visit to storage could be made, or null
    let job = null;                 // the plan being made: { species, kind, progress, deep, stop, cancelled }

    const months = () => calendarMonths(zoo);
    // the habitats a plan's figures rest on: those the programme planned with that the species lives in or goes to. The game
    // is always "still measuring" a free one nobody asked about (S38)
    const uses = (r, todo, species) => {
        const mine = env.herd.of(species).habitats.map(String);
        const all = new Set(mine.concat(todo.map(t => t.to)));
        return r ? (r.habitats || []).map(String).filter(h => all.has(h)) : mine;
    };

    async function askZoo() {
        const v = await env.asks.ask('zoo');
        if (v) zoo = v;
        return zoo;
    }

    // what the planner needs about a species besides the herd: { destinations, info, stored } or null
    async function askSpecies(species, { force = false } = {}) {
        const row = env.herd.of(species);
        if (!row) return null;
        const set = new Set(row.habitats);
        for (const [hab, list] of env.settings().habitats(env.herd.model())) if (list.has(species)) set.add(hab);
        const habitats = Array.from(set).sort().join(',');
        const c = facts.get(species);
        if (!force && c && c.habitats === habitats && env.now() - c.at < FACTS_MS) return c.value;
        const value = await env.asks.ask('species', species, row.sample, habitats);
        if (value) facts.set(species, { at: env.now(), habitats, value });
        return value;
    }

    // the one-year hold on moved animals is Auto's (spec 7.7): the player looks a Manual plan over, so there only hands off counts
    const viewFor = (looked, view) => (looked ? { pinned: view.pinned } : view);

    // kind: run.js RUN_KINDS. 'thin' is Thin out alone, whatever the species' Thin out first and Trade centre breeders say
    // -> { run (its record, planned), todo (its moves for the game: [{ id, guid, to (a habitat's id or 'trade'), wait (the
    // planner's, kinautocore.js waitsReady) }], in the record's order), uses (plancheck.js), estimates ([text]), place(habitat
    // id) -> its name }, or { why } when there is none: 'busy', 'no animals', 'no answer', 'stopped'
    async function plan(species, kind) {
        if (job) return { why: 'busy' };
        const j = { species, kind, progress: 0, deep: false, stop: false, cancelled: false };
        job = j;
        try {
            const at = env.now();
            const [known] = await Promise.all([askSpecies(species, { force: true }), askZoo()]);
            if (j.cancelled) return { why: 'stopped' };
            if (!known || !known.destinations) return { why: 'no answer' };
            const s = env.settings();
            const set = s.of(species), thin = kind === 'thin';
            if (!env.herd.model() || !env.herd.of(species)) return { why: 'no animals' };
            // the player's stored breeders count as the trade centre's do, so only where those may be used (spec 8.4)
            // A run that can't fetch what it picked moves nothing, so Auto doesn't plan with what failed before
            const asks = !thin && set.trade && getPref(STORED_PREF) === true && !(shut && kind !== 'manual');
            const stock = asks ? await env.asks.ask('stock', species) : null;
            if (stock && kind !== 'manual') stock.animals = stock.animals.filter(a => !missed.has(String(a.guid)));
            if (j.cancelled) return { why: 'stopped' };
            const model = env.herd.modelWith(set.kin, species, stock);
            const assignments = s.habitats(model);
            const destinations = placesFor(known.destinations, model, species, assignments, sent());
            const info = known.info || null;
            const tune = runTuning(set.tune, { search: getPref(SEARCH_PREF) });
            const free = zoo && typeof zoo.tcMax === 'number' && typeof zoo.tcCount === 'number' ? Math.max(0, zoo.tcMax - zoo.tcCount) : null;
            const years = months() == null ? 0 : months() / 12;
            const input = { model, species, info, destinations, assignments, settings: thin ? Object.assign({}, set, { thin: true, trade: false }) : set, ratio: set.ratio,
                view: viewFor(kind === 'manual' || (thin && !set.on), ledgerView(s.ledger, model, years, at)), tradeFree: free, tune, months: months() };
            const prep = prepareAutoRun(input);
            const options = programmeOptionsFor(prep.settings, set.ratio, prep.pins, tune, prep.waive, prep.waiveGain);
            // Deep is for the runs the player starts by hand (spec 7.5)
            const optimiser = getOptimiser();
            if (kind === 'manual' && optimiser.engine === 'deep') {
                const d = deepSettings(optimiser);
                j.deep = true;
                Object.assign(options, { engine: 'deep', starts: d.starts, effort: d.effort, repair: d.repair, patience: d.patience,
                    wallLimitMs: d.limitMin > 0 ? d.limitMin * 60000 : Infinity, stop: () => j.stop });
            }
            const cpu = CPU_STEPS.normal;
            const r = thin ? null : await search(prep.model, species, info || {}, destinations, { assignments: prep.assignments, options,
                sliceMs: cpu.sliceMs, restMs: cpu.restMs, onProgress: p => { j.progress = p; }, isCancelled: () => j.cancelled || (j.stop && !j.deep) });
            if (j.cancelled || (thin ? j.stop : !r)) return { why: 'stopped' };
            // the pairs a 100% young depends on are never parted (kinautocore.js keepCarriers). The search names them; with none
            // they are worked out here, on the herd as it is thinned out, as the search does
            const pairs = thin && perfectSummary(perfectStateOf(prep.model, species, info || {}, Object.assign({}, options, { useTradeCentre: set.trade !== false })));
            const done = finishAutoRun(input, prep, thin ? { perfect: pairs } : r);
            const waits = new Set(done.waits || []);
            const todo = (done.moves || []).concat(done.waits || []).map(m => {
                const a = model.animals.get(String(m.id));
                return Object.assign({ id: String(m.id), guid: (a && a.guid) || '', to: String(m.to) }, waits.has(m) ? { wait: m } : {});
            });
            const fetched = todo.some(t => isStored(t.id));
            const place = hab => placeName(model, hab, destinations);
            const estimates = estimatesOf(info, uses(r, todo, species), place, !thin, fetched);
            if (asks && !stock) estimates.push('Made without stored animals: the game gave no answer about them');
            if (thin && !todo.length && !done.held.length) done.notes.unshift(thinNote(done.thin, place, id => prep.view.cooled.has(id)));
            return {
                run: makeRun({ species, kind, months: months(), startedAt: at, model, info: info || {}, destinations, kinRule: tuningCull(tune).kinRule, plan: done }),
                todo, uses: usesOf(model, species, todo, s.planPrint(species, env.herd.model()), sent(), thin), estimates, place,
            };
        } finally {
            if (job === j) job = null;
        }
    }

    return {
        plan,
        askZoo,
        askSpecies,
        // adults in storage by species that could be brought here: { <species>: [GUID] }, or null (only an online Franchise zoo says)
        async askStored(list) {
            const v = await env.asks.ask('stored', list.join(','));
            return v && v.stored ? v.stored : null;
        },
        // a run went to fetch this one from storage, and it wasn't there any more: Auto's plans leave it out until the zoo is
        // loaded again
        missed: guid => missed.add(String(guid)),
        // no visit to storage could be made (why), so Auto plans without it until one is made (null) or the zoo is loaded again
        noVisit(why) {
            shut = why;
        },
        // why Auto plans without storage though the setting is on, or null
        shut: () => (getPref(STORED_PREF) === true ? shut : null),
        months,
        zoo: () => zoo,
        // a species' last facts, or null; never asks
        facts: species => (facts.has(species) ? facts.get(species).value : null),
        job: () => job,
        // the plan being made ends: Deep's with the best so far, else with nothing
        stop() {
            if (job) job.stop = true;
        },
        // the zoo closes: what is being made is dropped
        cancel() {
            if (job) job.cancelled = true;
        },
    };
}
