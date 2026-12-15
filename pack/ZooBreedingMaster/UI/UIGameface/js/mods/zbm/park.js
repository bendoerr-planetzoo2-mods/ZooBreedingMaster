// Zoo Breeding Master's script on BEAST's park page. Release 1 plan Z4a: the zoo's data, opened and logged; the main
// page comes with Z4. BEAST calls start(mod) once a page, with the mod's page handle (beast.js). No game imports at the
// top, so Node tests it.
import { createZooStore } from './zoostore.js';

const NAME = 'ZooBreedingMaster';

export function install({ engine, store, setTimeout, clearTimeout, now, report }) {
    const zoo = createZooStore({
        store,
        ask: () => engine.trigger('ZBM_ZooAsk', 'key'),
        setTimeout,
        clearTimeout,
        now,
        report: (status, text) => report(NAME, status, text),
    });
    engine.on('ZBM_Zoo', zoo.onKey);
    zoo.onReady(() => report(NAME, 'info', `zoo data: ${zoo.key()}, ${zoo.size()} characters, room for ${zoo.room()} of run history`));
    return zoo;
}

let zoo = null;
// this zoo's data (zoostore.js), for ZBM's page code; null when BEAST gave no store
export const zooStore = () => zoo;

export async function start(mod) {
    const { report } = await import('/js/beast/beast.js');
    if (!mod.store) {
        report(NAME, 'error', 'zoo data: no store from BEAST; nothing is saved');
        return;
    }
    zoo = install({
        engine: globalThis.engine,
        store: mod.store,
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: id => clearTimeout(id),
        now: () => Date.now(),
        report,
    });
}
