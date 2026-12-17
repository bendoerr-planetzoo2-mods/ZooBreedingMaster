// Zoo Breeding Master's global settings (spec 7.5): Plan with stored
// animals, Classic search, and the optimiser (Classic or Deep, Deep's
// numbers). Everything else is per species, per zoo. Pure (Node tests).
//
// Release 1 plan Z1, Z4: kept in memory, with the names kinprogdeep.js reads
// (getPref, setPref, onPrefs), filled from BEAST's settings page (E4) by
// readSettings. A run reads them once at its start.

const values = new Map();
const listeners = new Set();

export function getPref(key) {
    return values.get(key);
}

export function setPref(key, value) {
    values.set(key, value);
    for (const fn of [...listeners]) {
        try {
            fn(key, value);
        }
        catch (e) {
            // a listener's error never stops the others
        }
    }
}

// fn(key, value) after every change; returns the function that removes it
export function onPrefs(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

// BEAST's settings page shows a choice's options as they are written in the
// registration (database.zoobreedingmasterluadatabase.lua), so they are the
// player's words; here they become the planner's values.
export const SEARCH_PREF = 'search';         // kinprogtune.js, the global tuning key
export const OPTIMISER_PREF = 'progOpt';     // kinprogdeep.js
export const STORED_PREF = 'stored';         // planner.js: stored animals count as trade-centre ones (spec 8.4)
const SEARCH = { Quick: 'quick', Long: 'long', 'Very long': 'max' };
const number = (v, word) => (v === word ? 0 : Number(v));

// get(key): a setting's value (BEAST's handle, mod.settings.get)
export function readSettings(get) {
    const word = key => String(get(key) == null ? '' : get(key));
    setPref(SEARCH_PREF, SEARCH[word('search')] || 'default');
    setPref(STORED_PREF, get('stored') === true);
    setPref(OPTIMISER_PREF, {
        engine: word('optimiser').toLowerCase(),
        preset: word('deep').toLowerCase(),
        custom: {
            starts: Number(word('deepStarts')),
            effort: Number(word('deepEffort')),
            repair: word('deepRepair').toLowerCase(),
            limitMin: number(word('deepMinutes'), 'No limit'),
            patience: number(word('deepPatience'), 'Off'),
        },
    });
}

// tests
export function _resetGlobalsForTests() {
    values.clear();
    listeners.clear();
}
