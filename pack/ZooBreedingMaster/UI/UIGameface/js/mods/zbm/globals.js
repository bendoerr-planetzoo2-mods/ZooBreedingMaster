// Zoo Breeding Master's global settings (spec 7.5): Plan with stored
// animals, Classic search, and the optimiser (Classic or Deep, Deep's
// numbers). Everything else is per species, per zoo. Pure (Node tests).
//
// Release 1 plan Z1: kept in memory, with the names kinprogdeep.js reads
// (getPref, setPref, onPrefs). Z4 fills them from BEAST's settings page
// (E4) and a run reads them once at its start.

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

// tests
export function _resetGlobalsForTests() {
    values.clear();
    listeners.clear();
}
