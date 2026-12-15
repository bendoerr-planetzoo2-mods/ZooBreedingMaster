// Zoo Breeding Master's data, kept per zoo (spec 12; release 1 plan Z4a). ZBM has one slot in BEAST's store; the slot
// holds { zoos: { <zoo key>: <that zoo's data, as JSON text> } }. Pure: park.js gives it the page (Node tests).
//
// - Each zoo's data is one text. Saving this zoo puts its text in and carries the others along as they are: they are
//   never read, so nothing here can change them.
// - data(): this zoo's object, {} when it has none; null until the zoo's key (zbm.zoo.lua) and BEAST's store are both
//   there. It is the live object: change it, then save().
// - save(): a promise; rejects with BEAST's reason when it refuses (over budget, not loaded), or with the page's when the
//   data can't be JSON. The last saved data stays as it was, and the object keeps the changes for the next save. A save
//   writes the whole slot, so save at a run's start and end and on a changed setting, not on every move.
// - room(): how many of the slot's characters this zoo's data may take: a third of what the other zoos leave. One zoo
//   alone has about 87,000; eight with full histories settle at about 24,000 each, as each compacts to its room when it
//   next saves. Measure with sizeOf(), as room() does.
// - A text that doesn't read is reported, and the zoo starts empty. Its next save keeps the text as the slot's
//   damaged = { key, text }: one copy, the newest.

export const BUDGET = 262144;   // the slot's characters: the registration's store.budget, BEAST's most for one mod
const SHARE = 3;                // a zoo may take one part in three of what the others leave
export const ASK_MS = 1000;
export const ASK_REPORT = 30;   // asks without an answer before one line in the log

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// JSON in printable ASCII: BEAST stores each other byte as four characters
export const toText = v => JSON.stringify(v).replace(/[\u007f-\uffff]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// a text's characters in the slot: a quote or a backslash takes two
const textSize = text => text.length + (text.match(/["\\]/g) || []).length;

// the characters a value takes in the slot, as part of a zoo's text
export const sizeOf = v => textSize(toText(v));

// a zoo's characters in the slot: its key and text
export const storedSize = (key, text) => key.length + 8 + textSize(text);

// env: { store (the mod's page store), ask(), setTimeout, clearTimeout, report(status, text) }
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
        if (typeof s.zoos[key] === 'string') {
            try {
                const v = JSON.parse(s.zoos[key]);
                if (!plain(v)) throw new Error('not an object');
                data = v;
            } catch (e) {
                damaged = { key, text: s.zoos[key] };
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
                s.zoos[key] = toText(data);
            } catch (e) {
                return Promise.reject(e);
            }
            if (damaged) s.damaged = damaged;
            return env.store.set(s);
        },
        room() {
            let others = 0;
            const s = slot();
            for (const [k, text] of Object.entries(s ? s.zoos : {})) {
                if (k !== key) others += storedSize(k, String(text));
            }
            const copy = damaged || (s && s.damaged);
            if (copy) others += storedSize(String(copy.key), String(copy.text));
            return Math.max(0, Math.floor((BUDGET - others) / SHARE));
        },
    };
}
