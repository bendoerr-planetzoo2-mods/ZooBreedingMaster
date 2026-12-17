// Zoo Breeding Master: stored animals brought to the zoo (ZBM.Fetch, zbm.fetch.lua; release 1 plan Z8): the ask and its
// answer. Pure (Node tests). A visit to Animal Storage takes the player there and back, so one ask takes them all.

// Lua begins a visit within 10 s or not at all; it has 20 s to open, hub.js 15 s for the list, 10 s to land
export const SILENT_MS = 90000;

// how a visit went whose answer is r (bring): 'made': one that didn't come isn't there any more; 'left': the player went back
// first; 'none': it couldn't be made, or nothing arrived, so the next one would go the same way. The words are zbm.fetch.lua's
export function visitOf(r) {
    if (r.why === 'Nothing was sent') return 'left';
    if (r.why === 'No longer in storage') return 'made';
    return r.why || !r.here.size ? 'none' : 'made';
}

// env: { trigger(event, text), setTimeout, clearTimeout }
export function createFetch(env) {
    let ask = null;         // { id, resolve, timer }
    let seq = 0;
    const done = r => {
        const a = ask;
        ask = null;
        env.clearTimeout(a.timer);
        a.resolve(r);
    };
    return {
        // animals: [{ guid, species }]; waits: not while the zoo is paused (a run's). -> { here: Map(guid -> its entity id in the
        // zoo), why (words, or ''), again: ask later, paused: the zoo is }
        bring(animals, waits = false) {
            if (ask) return Promise.resolve({ here: new Map(), why: 'busy', again: true, paused: false });
            seq += 1;
            const id = `f${seq}`;
            return new Promise(resolve => {
                ask = { id, resolve, timer: env.setTimeout(() => done({ here: new Map(), why: 'No answer from the game', again: true, paused: false }), SILENT_MS) };
                env.trigger('ZBM_Fetch', `${id}\t${waits ? 1 : 0}\t${animals.map(a => `${a.species}:${a.guid}`).join(',')}`);
            });
        },
        // ZBM_Fetched(id, "guid=entity id,...", why)
        onAnswer(id, here, why) {
            if (!ask || ask.id !== String(id)) return;
            const list = String(here || '').split(',').map(s => s.split('=')).filter(p => p.length === 2);
            done({ here: new Map(list), why: String(why || ''), again: ['busy', 'wait', 'paused'].includes(why), paused: why === 'paused' });
        },
        // a visit is being made
        busy: () => !!ask,
    };
}
