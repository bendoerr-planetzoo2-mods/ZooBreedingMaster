// Zoo Breeding Master's script on BEAST's park page: the zoo's data (zoostore.js; release 1 plan Z4a), the main page
// (page.js; Z4) and its button in the zoo's left toolbar. BEAST calls start(mod) once a page, with the mod's page handle
// (beast.js). install takes everything it needs, so Node tests it.
import { createAsks } from './asks.js';
import { HERD_FIELDS, createHerd } from './herd.js';
import { readSettings } from './globals.js';
import { createMoves } from './moves.js';
import { createPage } from './page.js';
import { createPlanner } from './planner.js';
import { createRunner } from './runner.js';
import { createSettings } from './settings.js';
import { createSpeciesNamer } from './speciesnamecore.js';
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
    let onRun = () => {};
    const save = () => zoo.save().catch(e => report('error', `the run isn't saved: ${(e && e.message) || e}`));
    runner = createRunner({
        move: moves.move, herd, months: planner.months,
        watch: fn => env.subscribe(HERD_FIELDS, ({ snapshot }) => {
            herd.take(snapshot);
            fn();
        }, NAME),
        refresh: () => env.refresh(NAME),
        runs() {
            const data = zoo.data();
            if (!Array.isArray(data.runs)) data.runs = [];
            return data.runs;
        },
        save, pinned: id => settings.pinned(herd.model(), id),
        pauseMs: () => Math.max(1, Number(env.pause()) || 1.5) * 1000,
        changed: () => onRun(),
        now: env.now, setTimeout: env.setTimeout, clearTimeout: env.clearTimeout, report,
    });
    const main = createPage({
        document: env.document, body: env.page.body, store: zoo, herd, planner, settings: () => settings,
        names: { species, seasons: () => seasonNames(env.seasons(), env.loc.translate) },
        subscribe: fn => env.subscribe(HERD_FIELDS, fn, NAME), runner, onRun: fn => { onRun = fn; },
        now: env.now, setTimeout: env.setTimeout, clearTimeout: env.clearTimeout, report,
    });
    env.page.onShow(() => main.show());
    env.page.onHide(why => {
        main.hide();
        if (why === 'world') {
            main.close();
            runner.close();
        }
    });
    env.addButton({ mod: NAME, id: 'main', icon: ICON, label: 'Zoo Breeding Master', order: 10,
        onClick: () => (env.page.isShown() ? env.page.hide() : env.page.show()), isOn: () => env.page.isShown() });
    return { zoo, herd, planner, runner, main, settings: () => settings };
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
