// Zoo Breeding Master's script on BEAST's park page: the zoo's data (zoostore.js; release 1 plan Z4a), the main page
// (page.js; Z4) and its button in the zoo's left toolbar. BEAST calls start(mod) once a page, with the mod's page handle
// (beast.js). install takes everything it needs, so Node tests it.
import { createAsks } from './asks.js';
import { createAuto } from './auto.js';
import { createFetch, visitOf } from './fetch.js';
import { HERD_FIELDS, createHerd } from './herd.js';
import { readSettings } from './globals.js';
import { noteModMove } from './kinautoledger.js';
import { createMoves } from './moves.js';
import { createPage } from './page.js';
import { staleWhy } from './plancheck.js';
import { createPlanner } from './planner.js';
import { createRunner, settleRuns } from './runner.js';
import { createSettings } from './settings.js';
import { createSpeciesNamer } from './speciesnamecore.js';
import { createSendRun } from './storagesend.js';
import { createZooStore } from './zoostore.js';

const NAME = 'ZooBreedingMaster';
export const ICON = 'img/icons/Icon_Heart.svg';
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

// the zoo's four season names, as the game's season bar has them (a place can have wet and dry ones); list: its
// SeasonsDatabase's for this place, translate: its text lookup
export function seasonNames(list, translate) {
    if (!Array.isArray(list) || list.length !== 4) return SEASONS;
    return list.map((s, i) => {
        const raw = String((s && s.name) || '');
        const t = raw.startsWith('[') ? translate(raw) : raw;
        return typeof t === 'string' && t && !t.startsWith('[') && !/^!.*!$/.test(t) ? t : SEASONS[i];
    });
}

// env: { engine, document, store (BEAST's slot), page (BEAST's page handle), settings (BEAST's settings handle),
// subscribe(fields, fn, mod) -> off, refresh(mod) (a fresh read of the herd), pause() (BEAST's between actions, seconds),
// addButton(o), loc: { exists, translate }, seasons() (the game's list), now,
// setTimeout, clearTimeout, report(mod, status, text) }
export function install(env) {
    const report = (status, text) => env.report(NAME, status, text);
    const zoo = createZooStore({
        store: env.store,
        ask: () => env.engine.trigger('ZBM_ZooAsk', 'key'),
        setTimeout: env.setTimeout,
        clearTimeout: env.clearTimeout,
        now: env.now,
        report,
    });
    env.engine.on('ZBM_Zoo', zoo.onKey);
    let settings = null;
    zoo.onReady(data => {
        report('info', `zoo data: ${zoo.key()}, ${zoo.size()} characters, room for ${zoo.room()} of run history`);
        settings = createSettings(data, `${env.now()}`);
    });

    if (env.settings) {
        readSettings(env.settings.get);
        env.settings.onChange(() => readSettings(env.settings.get));
    }
    const asks = createAsks({ trigger: (event, text) => env.engine.trigger(event, text), setTimeout: env.setTimeout, clearTimeout: env.clearTimeout, report });
    env.engine.on('ZBM_Answer', asks.onAnswer);
    const herd = createHerd();
    let runner = null;
    const planner = createPlanner({ asks, herd, settings: () => settings, now: env.now, sent: () => runner.sent() });
    const species = createSpeciesNamer({ loc: env.loc, onFail: e => report('warn', `species names: ${(e && e.message) || e}`) });
    const moves = createMoves({ trigger: (event, text) => env.engine.trigger(event, text), setTimeout: env.setTimeout, clearTimeout: env.clearTimeout });
    env.engine.on('ZBM_Moved', moves.onAnswer);
    const fetch = createFetch({ trigger: (event, text) => env.engine.trigger(event, text), setTimeout: env.setTimeout, clearTimeout: env.clearTimeout });
    env.engine.on('ZBM_Fetched', fetch.onAnswer);
    let onRun = () => {};
    const save = () => zoo.save().catch(e => report('error', `the run isn't saved: ${(e && e.message) || e}`));
    const runs = () => {
        const data = zoo.data();
        if (!Array.isArray(data.runs)) data.runs = [];
        return data.runs;
    };
    // fn on each new herd, once the zoo's data is there too. The first one puts what was kept by animal and by habitat
    // under today's ids, before anything moves
    let met = false;
    const watch = fn => env.subscribe(HERD_FIELDS, ({ snapshot }) => {
        herd.take(snapshot);
        zoo.onReady(() => {
            if (!met) {
                met = true;
                settings.rekey(herd.model());
                if (settleRuns(runs(), herd.model(), runner.going(), settings.ledger, (sp, from) => settings.ranFrom(sp, herd.model(), from, ''))) save();
            }
            else {
                const model = herd.model();
                const changed = [settings.renamed(model), settings.filled(model, new Set(runner.sent().map(m => String(m.id))))];
                if (changed.includes(true)) save();
            }
            fn();
        });
    }, NAME);
    // what has changed in the zoo since a plan was made, in words, or null (spec 4.8)
    const stale = plan => {
        const sp = plan.run.species, model = herd.model();
        return staleWhy(plan.uses, model, settings.planPrint(sp, model), { species, place: plan.place }, runner.sent());
    };
    const shared = { planner, herd, watch, refresh: () => env.refresh(NAME), runs, save, settings: () => settings, stale,
        changed: () => onRun(), now: env.now, setTimeout: env.setTimeout, clearTimeout: env.clearTimeout, report };
    // a run's visit to storage; the page counts again what is left there
    async function bring(animals) {
        const r = await fetch.bring(animals, true);
        if (visitOf(r) === 'made') planner.noVisit(null);
        if (r.here.size) main.brought();
        return r;
    }
    // Find a habitat (spec 8.5): the animals the player sent from Animal Storage with it, placed one at a time
    const pauseMs = () => Math.max(1, Number(env.pause()) || 1.5) * 1000;
    const send = createSendRun({ document: env.document, body: env.document.body, engine: env.engine, ask: asks.ask, move: moves.move, pauseMs, species,
        openMain: () => env.page.show(), refresh: shared.refresh, setTimeout: env.setTimeout, clearTimeout: env.clearTimeout, now: env.now, report });
    runner = createRunner(Object.assign({}, shared, {
        move: moves.move, bring, missed: planner.missed, noVisit: planner.noVisit, months: planner.months, pinned: id => settings.pinned(herd.model(), id),
        unticked: (sp, to) => settings.unticked(sp, herd.model(), to),
        // an animal a run moved stays put for a year, as far as Auto goes (spec 7.7); a habitat it emptied stays its species'
        moved(id, from, to) {
            const animal = herd.model().animals.get(String(id));
            if (animal) settings.ranFrom(animal.species, herd.model(), from, to, new Set(runner.sent().map(m => String(m.id))));
            if (planner.months() != null) noteModMove(settings.ledger, herd.model(), id, from, to, planner.months() / 12);
        },
        pauseMs,
    }));
    const auto = createAuto(Object.assign({}, shared, { runner }));
    zoo.onReady(() => auto.open());
    const main = createPage({
        document: env.document, body: env.page.body, store: zoo, herd, planner, settings: () => settings,
        names: { species, seasons: () => seasonNames(env.seasons(), env.loc.translate) },
        watch, stale, runner, auto, onRun: fn => { onRun = fn; }, fetch, refresh: shared.refresh,
        now: env.now, setTimeout: env.setTimeout, clearTimeout: env.clearTimeout, report,
    });
    env.page.onShow(() => main.show());
    env.page.onHide(why => {
        main.hide();
        if (why === 'world') {
            auto.close();
            main.close();
            runner.close();
        }
    });
    env.addButton({ mod: NAME, id: 'main', icon: ICON, label: 'Zoo Breeding Master', order: 10,
        onClick: () => (env.page.isShown() ? env.page.hide() : env.page.show()), isOn: () => env.page.isShown() });
    return { zoo, herd, planner, runner, auto, main, fetch, send, settings: () => settings };
}

export async function start(mod) {
    const { report } = await import('/js/beast/beast.js');
    const page = mod.pages && mod.pages.get('Main');
    if (!mod.store || !page) {
        report(NAME, 'error', `no ${mod.store ? 'page' : 'store'} from BEAST; Zoo Breeding Master is off`);
        return;
    }
    const [{ subscribe, refreshPark }, { addToolbarButton }, { beastSettings }, Loc, Seasons] = await Promise.all([import('/js/beast/data.js'), import('/js/beast/hooks.js'),
        import('/js/beast/settings.js'), import('/js/common/core/Localisation.js'), import('/js/project/data/Schemas/SeasonsDatabase.js')]);
    install({
        engine: globalThis.engine, document: globalThis.document, store: mod.store, page, settings: mod.settings,
        subscribe: (fields, fn, name) => subscribe('park', fields, fn, name),
        refresh: name => refreshPark(name),
        pause: () => beastSettings.get('actionPause'),
        addButton: addToolbarButton,
        loc: { exists: id => Loc.doesTextSymbolExist(id), translate: s => Loc.translate(s) },
        seasons: () => Seasons.getCurrLocationSeasons(),
        now: () => Date.now(), setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: id => clearTimeout(id), report,
    });
}
