// Zoo Breeding Master: the runs that move animals (spec 4.5 to 4.11; release 1 plan Z5). One animal at a time: each move is
// asked of the game (zbm.moves.lua by moves.js) and answered before the next, with BEAST's pause between them. No game
// imports, so Node tests it. It runs on while the page is closed.
//
// - A run's moves go in the plan's order. One the game refuses is marked on its row and the run goes on.
// - Moves that wait for others to leave or arrive (the planner's waits) go when waitsReady (kinautocore.js) says so, from a
//   herd read after the run's last move. A run with only waits left lets the next one start.
// - While the zoo is paused a run waits, however long that is.
// - The stored animals a plan picked (stored.js) are fetched first, all in one visit to Animal Storage (fetch.js). From then
//   on they are animals of the zoo, with an entity id. When one doesn't come the run ends with nothing moved, its row says
//   why: others were to leave only because it comes (zoo 1's lions in the tests would have lost their only male).
// - A plan started while another run has moves left waits its turn, and is checked again when it comes (plan.check).
// - The run is in the zoo's history from its start; saved then and at its end (zoostore.js).
import { visitOf } from './fetch.js';
import { waitsReady, waitText } from './kinautocore.js';
import { habRef, resolveHab } from './kinautoledger.js';
import { TRADE } from './kinboardcore.js';
import { homeOf } from './plancheck.js';
import { animalPlace, endRun, placeName, setMoveState } from './run.js';
import { isStored } from './stored.js';

export const AGAIN_MS = 5000;       // a move the zoo wasn't ready for is asked again after this
export const LOOK_MS = 10000;       // while a run waits for animals to leave or arrive, the herd is read again this often
export const LAND_LOOKS = 4;        // fetched animals are in the next herd or the one after; looked for this often, then the run goes on
export const TRIES = 120;           // that many in a row (10 minutes), and the run stops: the player may be in the game's trade centre a while

// env: { move({ id, guid, to }) -> { moved, why, again (the zoo isn't ready: ask later), paused (it is paused) }, bring([{ guid, species }]) -> { here
// (GUID -> entity id), why, again, paused } (fetch.js, a run's), missed(guid) (it isn't there any more), noVisit(why) (no visit can be made), herd (herd.js), watch(fn) -> off
// (fn on each new herd), refresh(), months(), runs() (the zoo's history, a live list), save(), pinned(id), unticked(species, to)
// (the player keeps the species out of that habitat), moved(id, from, to)
// (a move was made: habitats' ids or 'trade'), pauseMs(), changed(), now(), setTimeout, clearTimeout, report(status, text) }
export function createRunner(env) {
    const active = [];      // { run, main: [todo], waits: [todo], stored: [todo] (to be fetched first), landing: [id] (fetched, not in the herd yet), looks, stop, tries, paused, ended }
    const queue = [];       // plans whose turn comes: { run, todo, check, started, ended }
    let made = [];          // moves the herd may not show yet: [{ id, to, seq }]
    let sent = [];          // moves whose animal may not have arrived: the same, kept while it waits for its keeper
    let hand = null;        // the entry whose move is with the game
    let asked = null;       // that move
    let timer = null;
    let waiting = false;    // only waits are left: a new herd is looked at as it comes
    let off = null;

    function rest() {
        if (timer !== null) env.clearTimeout(timer);
        timer = null;
        waiting = false;
    }
    function later(ms) {
        rest();
        timer = env.setTimeout(() => {
            timer = null;
            next(true);
        }, ms);
    }
    function onHerd() {
        if (waiting) rest();
        next();
    }
    // a fetch begun before a move can end after it, so only the second herd after it is sure to show it
    const shows = seq => env.herd.seq() >= seq + 2;
    const entryOf = run => active.find(e => e.run === run) || null;
    const who = run => run.species;

    function begin(plan) {
        const { run } = plan;
        const months = env.months();
        Object.assign(run, { going: 1, start: env.now(), end: null });
        if (typeof months === 'number') run.at = Math.round(months * 10000) / 10000;
        for (const t of plan.todo) if (t.wait) setMoveState(run, t.id, 'planned', `waits until ${waitText(t.wait)}`);
        const entry = { run, main: plan.todo.filter(t => !t.wait), waits: plan.todo.filter(t => t.wait), stored: plan.todo.filter(t => isStored(t.id)), landing: [], looks: 0, stop: false, tries: 0, paused: false, ended: plan.ended };
        active.push(entry);
        env.runs().push(run);
        env.save();
        env.report('info', `${who(run)}: a run starts, ${plan.todo.length} moves`);
        if (plan.started) plan.started();
        return entry;
    }

    // cutOff: not over by itself or by Stop, so plan.ended isn't told (the zoo closes, or the game gives no answer)
    function finish(entry, ending, cutOff = false) {
        const { run } = entry;
        active.splice(active.indexOf(entry), 1);
        delete run.going;
        const moved = run.moves.filter(m => m.state === 'moved').length;
        for (const m of run.moves) if (m.state === 'planned') delete m.note;
        endRun(run, ending === 'done' && !moved && run.moves.some(m => m.state === 'failed') ? 'refused' : ending, env.now());
        if (entry.ended && !cutOff) entry.ended();
        env.save();
        env.report('info', `${who(run)}: the run ended (${run.ended}), ${moved} of ${run.moves.length} moved`);
    }

    // the stored animals of a run, all in one visit
    async function fetch(entry) {
        const { run } = entry;
        hand = entry;
        asked = null;
        env.changed();
        let r;
        try {
            r = await env.bring(entry.stored.map(t => ({ guid: t.guid, species: run.species })));
        } catch (e) {
            r = { here: new Map(), why: `The visit failed: ${(e && e.message) || e}` };
        }
        if (hand !== entry) return;         // the zoo closed meanwhile
        hand = null;
        entry.paused = !!(r.again && r.paused);
        if (r.again) {
            // as a move (make): while the zoo is paused nothing was begun
            if (!r.paused) entry.tries += 1;
            if (entry.stop) finish(entry, 'stopped');
            else if (entry.tries >= TRIES) finish(entry, 'stopped', true);
            env.changed();
            later(AGAIN_MS);
            return;
        }
        entry.tries = 0;
        const ids = new Map();      // its id in the plan -> its entity id
        const visit = visitOf(r), came = String(r.why || 'It didn\'t come from storage').replace(/\.$/, '');
        for (const t of entry.stored) {
            const e = r.here.get(t.guid);
            if (e) {
                ids.set(t.id, String(e));
                continue;
            }
            setMoveState(run, t.id, 'failed', came);
            if (visit === 'made') env.missed(t.guid);
        }
        if (visit === 'none') env.noVisit(came);
        const all = ids.size === entry.stored.length;
        env.report(all ? 'info' : 'warn', `${who(run)}: ${ids.size} of ${entry.stored.length} fetched from storage`);
        const now = id => ids.get(String(id)) || id;
        for (const m of run.moves) m.id = now(m.id);
        for (const t of entry.main.concat(entry.waits)) {
            t.id = now(t.id);
            if (!t.wait) continue;
            t.wait.id = now(t.wait.id);
            for (const k of ['after', 'arrive']) if (t.wait[k]) t.wait[k] = t.wait[k].map(now);
        }
        entry.stored = [];
        entry.landing = Array.from(ids.values());
        if (entry.stop) finish(entry, 'stopped');
        else if (!all) finish(entry, 'done');
        env.refresh();
        env.changed();
        later(env.pauseMs());
    }
    // the fetched animals are in the herd, so what is noted of a move (its hold) finds them
    function landed(entry) {
        if (!entry.landing.length) return true;
        const { animals } = env.herd.model();
        if (entry.landing.every(id => animals.has(id)) || entry.looks >= LAND_LOOKS) {
            entry.landing = [];
            return true;
        }
        entry.looks += 1;
        return false;
    }

    async function make(entry, todo) {
        hand = entry;
        asked = todo;
        env.changed();
        const at = env.now(), animal = env.herd.model().animals.get(todo.id);
        // where it was when first asked: asked again after no answer, it may have left already
        if (todo.from === undefined) todo.from = animal ? homeOf(animal) : '';
        const { from } = todo, { run } = entry;
        let r;
        try {
            // the player's word since the plan was made
            const no = env.pinned(todo.id) ? 'You marked it "hands off"' : env.unticked(run.species, todo.to) ? 'You unticked that habitat' : '';
            r = no ? { moved: false, skip: true, why: no } : await env.move(todo);
        } catch (e) {
            r = { moved: false, why: `The move failed: ${(e && e.message) || e}` };
        }
        if (hand !== entry) return;         // the zoo closed meanwhile
        hand = null;
        // asked again after no answer: the first ask did it
        if (entry.tries && !r.moved && (['It is already there', 'Already being moved'].includes(r.why) || (todo.to === TRADE && r.why === 'No longer in the zoo'))) r = { moved: true };
        const name = (run.moves.find(m => m.id === todo.id) || {}).name || todo.id;
        entry.paused = !!(r.again && r.paused);
        if (r.again && !entry.stop) {
            // while the zoo is paused nothing was begun: no try. Else the game may have made it all the same, so a move that
            // waited is asked again too, not looked at anew: its animal may have left already
            if (!r.paused) entry.tries += 1;
            else if (!entry.tries) todo.from = undefined;       // the player may move it meanwhile
            if (entry.tries < TRIES) {
                (todo.wait && r.paused ? entry.waits : entry.main).unshift(todo);
                env.changed();
                later(AGAIN_MS);
                return;
            }
            env.report('warn', `${who(run)}: ${name}: no answer from the game ${TRIES} times; the run stops`);
            setMoveState(run, todo.id, 'failed', 'No answer from the game');
            finish(entry, 'stopped', true);
        } else if (r.again) {
            finish(entry, 'stopped');
        } else {
            entry.tries = 0;
            setMoveState(run, todo.id, r.moved ? 'moved' : r.skip ? 'skipped' : 'failed', r.moved ? '' : String(r.why || 'The game refused the move').replace(/\.$/, ''));
            if (r.moved) {
                const m = { id: todo.id, to: todo.to, seq: env.herd.seq() };
                made.push(m);
                sent.push(m);
                env.moved(todo.id, from, todo.to);
            }
            env.report(r.moved ? 'info' : 'warn', `${who(run)}: ${name} to ${todo.to}: ${r.moved ? 'moved' : r.why} (${((env.now() - at) / 1000).toFixed(1)} s)`);
            if (entry.stop) finish(entry, 'stopped');
            else if (!entry.main.length && !entry.waits.length) finish(entry, 'done');
            else if (!entry.main.length) env.refresh();
        }
        env.changed();
        later(env.pauseMs());
    }

    // the waits to look at now: not one that waits for an animal whose own move still waits (S38: Imamu waited for Babafemi,
    // who waited for Runako; asked all at once, waitsReady took Babafemi to be staying). Should they all wait for one
    // another, all of them, so the run ends
    function open(entry) {
        const own = new Set(entry.waits.map(t => t.id));
        const list = entry.waits.filter(({ wait }) => !(wait.after || []).concat(wait.arrive || []).some(id => own.has(String(id))));
        return list.length ? list : entry.waits;
    }
    // a waiting move that may go now, its run and itself; the dropped ones are told on their rows
    function readyWait() {
        const model = env.herd.model();
        for (const entry of active.slice()) {
            if (!entry.waits.length || !made.every(m => shows(m.seq))) continue;
            const r = waitsReady(model, open(entry).map(t => t.wait), env.months());
            for (const { wait, why } of r.dropped) {
                setMoveState(entry.run, wait.id, 'skipped', why.replace(/^./, c => c.toUpperCase()));
                entry.waits = entry.waits.filter(t => t.wait !== wait);
            }
            if (r.dropped.length) env.changed();
            if (r.ready.length) {
                const todo = entry.waits.find(t => t.wait === r.ready[0]);
                entry.waits = entry.waits.filter(t => t !== todo);
                return { entry, todo };
            }
            if (!entry.waits.length) finish(entry, 'done');
        }
        return null;
    }

    // timed: the pause or the wait is over, not a new herd
    function next(timed = false) {
        if (hand || timer !== null) return;
        made = made.filter(m => !shows(m.seq));
        const visit = active.find(e => e.stored.length);
        if (visit) {
            fetch(visit);
            return;
        }
        if (!active.every(landed)) {
            env.refresh();
            later(LOOK_MS);
            waiting = true;
            return;
        }
        let entry = active.find(e => e.main.length);
        if (!entry) {
            const w = readyWait();
            if (w) {
                make(w.entry, w.todo);
                return;
            }
            // the next plan's turn: one that no longer fits goes back to the page, which says why
            while (!entry && queue.length) {
                const plan = queue.shift();
                if (plan.check()) continue;
                const e = begin(plan);
                if (e.stored.length) {
                    fetch(e);
                    return;
                }
                if (e.main.length) entry = e;
            }
            env.changed();
        }
        if (entry) {
            make(entry, entry.main.shift());
            return;
        }
        if (active.length) {
            if (timed || made.length) env.refresh();
            later(LOOK_MS);
            waiting = true;
        } else if (off) {
            off();
            off = null;
        }
    }

    return {
        // Move now. plan: { run, todo (planner.js), check() -> why it no longer fits, or null; started() when it begins; ended()
        // when it is over, but not when the zoo closes under it or the game gives no answer }
        start(plan) {
            if (queue.some(p => p.run === plan.run) || entryOf(plan.run)) return;
            queue.push(plan);
            if (!off) off = env.watch(onHerd);
            if (waiting) rest();        // a run that only waits for animals doesn't hold it up
            env.changed();
            next();
        },
        // a plan whose turn hasn't come is taken back
        drop(run) {
            const i = queue.findIndex(p => p.run === run);
            if (i >= 0) queue.splice(i, 1);
        },
        // the species whose run a waiting plan waits for, or null
        ahead(run) {
            const i = queue.findIndex(p => p.run === run);
            if (i < 0) return null;
            if (i > 0) return queue[i - 1].run.species;
            const e = active.find(x => x.main.length || x === hand);
            return e ? e.run.species : null;
        },
        // Stop: after the move in hand (spec 4.6)
        stop(run) {
            const entry = entryOf(run);
            if (!entry) return;
            entry.stop = true;
            if (hand !== entry) finish(entry, 'stopped');
            env.changed();
        },
        stopping: run => !!(entryOf(run) || {}).stop,
        going: () => active.map(e => e.run),
        // its next move waits for the zoo to run again
        paused: run => !!(entryOf(run) || {}).paused,
        // whom a run's last moves wait for: "Adunbi", "Adunbi +1"; null while it has others to make
        waitsFor(run) {
            const e = entryOf(run);
            if (!e || e === hand || e.main.length || !e.waits.length) return null;
            const names = Array.from(new Set(e.waits.reduce((list, t) => list.concat(t.wait.names), [])));
            return names.length ? `${names[0]}${names.length > 1 ? ` +${names.length - 1}` : ''}` : null;
        },
        // a run has moves to make now, or a plan waits for its turn (a run with only waits left holds nothing up)
        busy: () => !!hand || queue.length > 0 || active.some(e => e.main.length > 0 || e.landing.length > 0),
        // the herd may not show every move made yet
        behind: () => made.some(m => !shows(m.seq)),
        // moves made whose animal may not be there yet (plancheck.js sent): until a keeper picks it up, the herd still shows
        // it in its old habitat, with a transport job (moving). With them the moves that still wait and the one with the game
        // now: where those animals will go is taken
        sent() {
            const model = env.herd.model();
            sent = sent.filter(m => {
                const a = model && model.animals.get(String(m.id));
                return !shows(m.seq) || !!(a && a.moving);
            });
            return sent.concat(...active.map(e => e.waits.concat(hand === e && asked ? [asked] : []).map(t => ({ id: t.id, to: t.to }))));
        },
        // the zoo closes: what is left isn't made
        close() {
            queue.length = 0;
            hand = null;
            rest();
            for (const e of active.slice()) finish(e, 'stopped', true);
            if (off) off();
            off = null;
        },
    };
}

const TRADE_PLACE = placeName(null, TRADE), STORED_PLACE = animalPlace(null, { stored: true });
// a move's hold as kinautoledger.js noteModMove notes it, from its record: the animal may be gone, and it was moved about
// when the run began
function holdMade(ledger, model, run, m) {
    if (!m.guid || typeof run.at !== 'number') return;
    const left = m.from === TRADE_PLACE || m.from === STORED_PLACE ? TRADE : habRef(model, resolveHab(model, m.from, '')).h;
    ledger.hist[m.guid] = (ledger.hist[m.guid] || []).concat([[m.from, left, Math.round(run.at / 12 * 1000) / 1000]]).slice(-4);
    if (m.to === TRADE_PLACE) ledger.leave[m.guid] = 1;
    else delete ledger.leave[m.guid];
}

// Runs a quit or a crash left open (spec 4.3), ended by what the herd shows: a move whose animal, by its GUID, is where it
// was sent or on its way, or gone after a send to the trade centre, was made; the others weren't. going: runs being made
// now, left alone. ledger (Auto's, kinautoledger.js): the moves made get their year's hold in it, as it is saved only at a
// run's start and end; ranFrom(species, from): the same for the habitat it left. -> how many were ended
export function settleRuns(runs, model, going = [], ledger = null, ranFrom = null) {
    const by = new Map();
    for (const a of model.animals.values()) if (a.guid && a.alive !== false) by.set(String(a.guid), a);
    let n = 0;
    for (const run of runs) {
        if (run.ended || !run.moves || going.includes(run)) continue;
        for (const m of run.moves) {
            if (m.state !== 'planned') continue;
            delete m.note;
            const a = by.get(String(m.guid));
            if (a ? a.moving || animalPlace(model, a) === m.to : m.to === TRADE_PLACE) {
                m.state = 'moved';
                if (ledger) holdMade(ledger, model, run, m);
                const from = resolveHab(model, m.from, '');
                if (ranFrom && from && from !== TRADE) ranFrom(run.species, from);
            }
        }
        delete run.going;
        endRun(run, run.moves.some(m => m.state === 'planned') ? 'stopped' : 'done', null);
        n += 1;
    }
    return n;
}
