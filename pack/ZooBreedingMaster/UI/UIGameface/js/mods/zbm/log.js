// Zoo Breeding Master's log, for the carried algorithm's own calls
// (breadcrumb, reportError, dlog in kinprogdeep.js). Pure (Node tests).
//
// Release 1 plan Z1: the last entries in memory. Z4 forwards them to
// BEAST's log (onLog).

const MAX = 200;
const entries = [];
const listeners = new Set();

function add(e) {
    entries.push(e);
    if (entries.length > MAX) entries.shift();
    for (const fn of [...listeners]) {
        try {
            fn(e);
        }
        catch (err) {
            // a listener's error never stops the others
        }
    }
}

// a step the code passed (no data)
export function breadcrumb(name) {
    add({ kind: 'breadcrumb', name: String(name) });
}

// an error caught by the code: where ('ui', 'mod'), what, the error, opts
export function reportError(where, text, error, opts = {}) {
    add({ kind: 'error', where: String(where), text: String(text), error: error && error.message ? error.message : String(error), silent: !!(opts && opts.silent) });
}

// a debug line: area, event and its data
export function dlog(area, event, data) {
    add({ kind: 'debug', area: String(area), event: String(event), data: data || null });
}

// fn(entry) for every new entry; returns the function that removes it
export function onLog(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export function logEntries() {
    return entries.slice();
}

// tests
export function _resetLogForTests() {
    entries.length = 0;
    listeners.clear();
}
