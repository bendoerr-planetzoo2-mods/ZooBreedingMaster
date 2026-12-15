// Zoo Breeding Master: the page's questions to its Lua (ZBM.Facts, zbm.facts.lua; release 1 plan Z4): the park's date, a
// species' rules and places. Pure (Node tests).
//
// ask(kind, ...parts) sends "id<TAB>kind<TAB>..." (ZBM_Ask) and promises the answer, or null when Lua gives none within
// ANSWER_MS of the last sign of life: Lua answers one ask at a time, so a later ask waits for the ones before it.

export const ANSWER_MS = 30000;

// env: { trigger(event, text), setTimeout, clearTimeout, report(status, text) }
export function createAsks(env) {
    const waiting = new Map();      // id -> { resolve, parts }
    let seq = 0;
    let timer = null;

    // the wait starts again on every sign of life; Lua silent: every ask gets null
    function watch() {
        if (timer !== null) env.clearTimeout(timer);
        timer = waiting.size ? env.setTimeout(() => {
            timer = null;
            env.report('warn', `no answer from ZBM's Lua: ${waiting.size} ask${waiting.size === 1 ? '' : 's'} dropped`);
            const all = Array.from(waiting.values());
            waiting.clear();
            for (const w of all) w.resolve(null);
        }, ANSWER_MS) : null;
    }

    return {
        ask(kind, ...parts) {
            seq += 1;
            const id = `a${seq}`;
            return new Promise(resolve => {
                waiting.set(id, { resolve, parts: [] });
                watch();
                env.trigger('ZBM_Ask', [id, kind, ...parts].join('\t'));
            });
        },
        // ZBM_Answer(id, part, parts, text)
        onAnswer(id, part, parts, text) {
            const w = waiting.get(String(id));
            if (!w) return;
            w.parts[part - 1] = String(text);
            if (part >= parts) {
                waiting.delete(String(id));
                let value = null;
                try {
                    value = JSON.parse(w.parts.join(''));
                } catch (e) {
                    env.report('error', `an answer from ZBM's Lua doesn't read: ${e.message}`);
                }
                if (value && value.errors) env.report('warn', `asking the game: ${value.errors.join('; ')}`);
                w.resolve(value);
            }
            watch();
        },
        waiting: () => waiting.size,
    };
}
