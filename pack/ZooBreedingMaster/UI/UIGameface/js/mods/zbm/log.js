// The log for the carried algorithm's own calls (breadcrumb, reportError, dlog
// in kinprogdeep.js): the last entries in memory, and passed on to BEAST's log
// (onLog).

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
        }
    }
}

export function breadcrumb(name) {
    add({ kind: 'breadcrumb', name: String(name) });
}

// an error caught by the code: where ('ui', 'mod'), what, the error, opts
export function reportError(where, text, error, opts = {}) {
    add({ kind: 'error', where: String(where), text: String(text), error: error && error.message ? error.message : String(error), silent: !!(opts && opts.silent) });
}

export function dlog(area, event, data) {
    add({ kind: 'debug', area: String(area), event: String(event), data: data || null });
}

export function onLog(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export function logEntries() {
    return entries.slice();
}

export function _resetLogForTests() {
    entries.length = 0;
    listeners.clear();
}
