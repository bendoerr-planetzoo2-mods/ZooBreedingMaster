// Zoo Breeding Master's data, kept per zoo (spec 12; release 1 plan Z4a). ZBM has one slot in BEAST's store; the slot
// holds { zoos: { <zoo key>: { saved: <when, ms>, text: <that zoo's data, as JSON text> } } }. Pure: park.js gives it the
// page (Node tests).
//
// - data(): this zoo's object, {} when it has none; null until the zoo's key (zbm.zoo.lua) and BEAST's store are both
//   there. It is the live object: change it, then save(). Its `runs` are the zoo's run history (run.js), oldest first, in
//   their plain form: add each new run at the end. The rest (settings, Auto's records) is kept as it is.
// - save(): a promise; rejects with BEAST's reason when it refuses (over budget, not loaded), or with the page's when the
//   data can't be JSON. The last saved data stays as it was, and the object keeps the changes for the next save. A save
//   writes the whole slot, so save at a run's start and end and on a changed setting, not on every move.
// - room(): how many of the slot's characters this zoo's history may take: a third of what everything else leaves, and
//   never under MIN_ROOM. A save makes the history fit: the oldest runs lose detail, then go (run.js compactRuns).
// - When the slot is full all the same, the zoo saved longest ago gives up its oldest runs, then the next; after the last,
//   the damaged copy goes, then this zoo's own oldest runs. Only then is another zoo's text read; otherwise a save
//   carries the others along as they are. Settings and Auto's records are never dropped.
// - A text that doesn't read is reported, and the zoo starts empty. Its next save keeps the text as the slot's
//   damaged = { key, text }: one copy, the newest.
import { compactRuns, packRun, unpackRun } from './run.js';
import { sizeOf, textSize, toText } from './slottext.js';

export const BUDGET = 262144;   // the slot's characters: the registration's store.budget, BEAST's most for one mod
const FULL = BUDGET - 256;      // the slot's own names and brackets
const SHARE = 3;                // a history may take one part in three of what everything else leaves
export const MIN_ROOM = 24000;  // about what eight zoos with full histories get each
export const ASK_MS = 1000;
export const ASK_REPORT = 30;   // asks without an answer before one line in the log

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isEntry = e => plain(e) && typeof e.text === 'string';

// a zoo's characters in the slot: its key, its date and its text
export const storedSize = (key, text) => key.length + 40 + textSize(text);

// a zoo's data as its text
const zooText = data => toText(Array.isArray(data.runs) ? Object.assign({}, data, { runs: data.runs.map(packRun) }) : data);

// takes at least `over` characters off another zoo's history, or all of it. -> the characters it gave up
function trim(entry, over) {
    try {
        const v = JSON.parse(entry.text);
        if (!plain(v) || !Array.isArray(v.runs) || !v.runs.length) return 0;
        const was = textSize(entry.text);
        v.runs = compactRuns(v.runs.map(unpackRun), Math.max(0, sizeOf(v.runs) - over)).runs;
        entry.text = zooText(v);
        return was - textSize(entry.text);
    } catch (e) {
        return 0;   // a text that doesn't read: its own zoo says so
    }
}

// env: { store (the mod's page store), ask(), setTimeout, clearTimeout, now(), report(status, text) }
export function createZooStore(env) {
    let key = null;
    let data = null;
    let damaged = null;     // { key, text }: this zoo's text that didn't read, kept by its next save
    let loaded = false;     // BEAST's store has loaded
    let asks = 0;
    let timer = null;
    const waiting = [];

    // the slot, a fresh copy with its zoos; null before the store loads
    function slot() {
        const s = env.store.get();
        if (!plain(s)) return null;
        if (!plain(s.zoos)) s.zoos = {};
        return s;
    }

    function call(fn) {
        try {
            fn(data);
        } catch (e) {
            env.report('error', `zoo data: a listener threw: ${(e && e.message) || e}`);
        }
    }

    // both there: this zoo's data, once a page (a page is one zoo's; a later load of the profile changes nothing here)
    function open() {
        if (data || !key || !loaded) return;
        const s = slot();
        if (!s) return;
        data = {};
        if (isEntry(s.zoos[key])) {
            const { text } = s.zoos[key];
            try {
                const v = JSON.parse(text);
                if (!plain(v)) throw new Error('not an object');
                if (Array.isArray(v.runs)) v.runs = v.runs.map(unpackRun);
                data = v;
            } catch (e) {
                damaged = { key, text };
                env.report('error', `zoo data: ${key} doesn't read (${e.message}); this zoo starts empty, and its next save keeps a copy`);
            }
        }
        for (const fn of waiting.splice(0)) call(fn);
    }

    function ask() {
        timer = null;
        if (key) return;
        asks += 1;
        if (asks === ASK_REPORT) env.report('warn', `zoo data: no zoo key after ${asks} asks; still asking`);
        try {
            env.ask();
        } catch (e) {
            // asked again
        }
        timer = env.setTimeout(ask, ASK_MS);
    }

    // the slot's characters but for this zoo's
    function others(s) {
        let n = 0;
        for (const [k, e] of Object.entries(s.zoos)) if (k !== key && isEntry(e)) n += storedSize(k, e.text);
        const copy = damaged || s.damaged;
        return isEntry(copy) ? n + storedSize(String(copy.key), copy.text) : n;
    }

    function roomIn(s) {
        const rest = sizeOf(Object.assign({}, data, { runs: [] }));
        return Math.max(MIN_ROOM, Math.floor((FULL - others(s) - rest) / SHARE));
    }

    // this zoo's history cut to fit: the same list, so one the caller holds stays the zoo's
    function fit(budget) {
        data.runs.splice(0, data.runs.length, ...compactRuns(data.runs, Math.max(0, budget)).runs);
    }

    // this zoo's data into the slot, and the slot within its budget
    function put(s) {
        const runs = Array.isArray(data.runs);
        if (runs) fit(roomIn(s));
        let text = zooText(data);
        if (damaged) s.damaged = damaged;
        let over = storedSize(key, text) + others(s) - FULL;
        if (over > 0) {
            const zoos = Object.entries(s.zoos).filter(([k, e]) => k !== key && isEntry(e));
            zoos.sort((a, b) => (a[1].saved || 0) - (b[1].saved || 0));
            for (const [, entry] of zoos) if (over > 0) over -= trim(entry, over);
            if (over > 0 && s.damaged) {
                env.report('warn', `zoo data: no room for the copy of ${s.damaged.key}'s text that didn't read; dropped`);
                over -= storedSize(s.damaged.key, s.damaged.text);
                damaged = null;
                delete s.damaged;
            }
            if (over > 0 && runs) {
                fit(sizeOf(data.runs.map(packRun)) - over);
                text = zooText(data);
            }
        }
        s.zoos[key] = { saved: env.now(), text };
    }

    env.store.onReady(() => {
        loaded = true;
        open();
    });
    ask();

    return {
        // Lua's answer: ZBM_Zoo { key }
        onKey(p) {
            if (key || !p || typeof p.key !== 'string' || !p.key) return;
            key = p.key;
            if (timer !== null) env.clearTimeout(timer);
            timer = null;
            open();
        },
        key: () => key,
        data: () => data,
        onReady(fn) {
            if (data) call(fn);
            else waiting.push(fn);
        },
        save() {
            const s = data && slot();
            if (!s) return Promise.reject(new Error('the zoo\'s data isn\'t loaded yet'));
            try {
                put(s);
            } catch (e) {
                return Promise.reject(e);
            }
            return env.store.set(s);
        },
        room() {
            const s = data && slot();
            return s ? roomIn(s) : 0;
        },
        // the slot's characters this zoo's data takes
        size: () => (data ? textSize(zooText(data)) : 0),
    };
}
