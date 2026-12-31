// Makes the moves of a run, one animal at a time. Each move is sent to the game (moves.js) and answered before the
// next one, with BEAST's pause in between. Runs go on while the page is closed, and wait while the zoo is paused.
//
// A run goes in this order:
//
// 1. Animals the plan takes from storage are fetched, all in one visit (fetch.js). If one doesn't come, the run ends
//    with nothing moved: others may only be leaving to make room for it, and a group could lose its only male.
// 2. The moves are made in the plan's order. One the game refuses is marked on its row, and the run goes on.
// 3. Last come the moves that wait for other animals to leave or arrive. While only those are left, another run can
//    start.
//
// A plan started while another run has moves to make waits its turn. It is checked again when its turn comes, as the
// zoo may have changed. A run is in the zoo's history from its start, and is saved then and at its end.
import { visitOf } from './fetch.js';
import { waitsReady, waitText } from './kinautocore.js';
import { habRef, resolveHab } from './kinautoledger.js';
import { TRADE } from './kinboardcore.js';
import { homeOf } from './plancheck.js';
import { animalPlace, endRun, placeName, setMoveState } from './run.js';
import { isStored } from './stored.js';

// How long until a move or a visit to storage that the zoo wasn't ready for is asked again
export const AGAIN_MS = 5000;

// How often the herd is read again while a run waits for animals to leave or arrive
export const LOOK_MS = 10000;

// Fetched animals show in the next read of the herd or the one after. After this many looks the run goes on without
// seeing them
export const LAND_LOOKS = 4;

// A run stops after this many tries in a row that the zoo wasn't ready for. That is 10 minutes or more, because the
// player may be in the game's trade center for a while. Tries while the zoo is paused don't count
export const TRIES = 120;

// How a run's record names these two places
const TRADE_PLACE = placeName(null, TRADE);
const STORED_PLACE = animalPlace(null, { stored: true });

const withoutFullStop = text => String(text).replace(/\.$/, '');

// env:
//   move({ id, guid, to })      asks the game for a move -> { moved, why, again, paused }
//                               moved: the animal is there or on its way; why: the reason it isn't, for the player
//                               again: the zoo isn't ready or gave no answer, so ask later; paused: it is paused
//   bring([{ guid, species }])  fetches animals from storage -> { here, why, again, paused }
//                               here: a Map of the animals that came, GUID -> entity id
//   missed(guid)                told of an animal that is no longer in storage
//   noVisit(why)                told that a visit to storage couldn't be made, or that nothing came
//   moved(id, from, to)         told of each move made. from, to: a habitat's id or 'trade'; from is '' when unknown
//   pinned(id)                  whether the player marked the animal "hands off"
//   unticked(species, to)       whether the player keeps the species out of that habitat
//   herd                        the zoo's animals, as last read (herd.js)
//   refresh()                   asks for a new read of the herd
//   watch(fn)                   calls fn on each new read of the herd -> a function that stops it
//   months()                    the park's date in months, or null when it isn't known yet
//   runs()                      the zoo's history, a live list
//   save()                      saves all of the zoo's data
//   pauseMs()                   the pause between two moves
//   changed()                   told when the page has something new to show
//   report(status, text)        writes to the log
//   now(), setTimeout, clearTimeout
export function createRunner(env) {
    // The runs under way: each job is a run's record with the moves it has left (see begin)
    const jobs = [];

    // The plans whose turn hasn't come (see start)
    const queue = [];

    // Moves made, as { id, to, seq }: those the herd may not show yet, and those whose animal may still be on its way.
    // seq: the number of the newest read of the herd when the move was made
    let unseen = [];
    let travelling = [];

    // What the game is busy with, if anything: a run, and which of its moves. No move: a visit to storage
    let currentJob = null;
    let currentMove = null;

    let timer = null;
    let waitingForHerd = false;     // a new read of the herd may cut the timer short
    let stopWatching = null;

    // A read that began before a move can end after it, so only the second read after a move is sure to show it
    const herdShows = move => env.herd.seq() >= move.seq + 2;

    const jobOf = run => jobs.find(job => job.run === run) || null;

    function clearTimer() {
        if (timer !== null) env.clearTimeout(timer);
        timer = null;
        waitingForHerd = false;
    }

    function goOnIn(ms) {
        clearTimer();
        timer = env.setTimeout(() => {
            timer = null;
            goOn({ timed: true });
        }, ms);
    }

    function goOnWithNextHerd() {
        goOnIn(LOOK_MS);
        waitingForHerd = true;
    }

    function onHerd() {
        if (waitingForHerd) clearTimer();
        goOn();
    }

    // Does the next thing there is to do, unless the game is busy or a pause isn't over.
    // timed: a pause or a wait is over; otherwise there is a new read of the herd, or a new plan
    function goOn({ timed = false } = {}) {
        if (currentJob || timer !== null) return;

        unseen = unseen.filter(move => !herdShows(move));

        const jobToFetch = jobs.find(job => job.toFetch.length);
        if (jobToFetch) {
            fetchStored(jobToFetch);
            return;
        }

        if (!jobs.every(checkArrivals)) {
            env.refresh();
            goOnWithNextHerd();
            return;
        }

        const job = jobs.find(j => j.readyMoves.length);
        if (job) {
            makeMove(job, job.readyMoves.shift());
            return;
        }

        const ready = takeReadyWait();
        if (ready) {
            makeMove(ready.job, ready.move);
            return;
        }

        const begun = beginNextPlan();
        if (begun && begun.toFetch.length) {
            fetchStored(begun);
            return;
        }

        env.changed();

        if (begun) {
            makeMove(begun, begun.readyMoves.shift());
        } else if (jobs.length) {
            // A read that has just come is new enough, unless it may not show every move
            if (timed || unseen.length) env.refresh();
            goOnWithNextHerd();
        } else if (stopWatching) {
            stopWatching();
            stopWatching = null;
        }
    }

    // Begins the first plan in the queue that still fits the zoo. One that doesn't is dropped: its check has told
    // whoever made the plan. One with nothing but waiting moves leaves the turn to the next plan. -> the job with
    // something to do, or null
    function beginNextPlan() {
        while (queue.length) {
            const plan = queue.shift();
            const whyStale = plan.check();
            if (whyStale) continue;

            const job = begin(plan);
            if (job.toFetch.length || job.readyMoves.length) return job;
        }
        return null;
    }

    function begin(plan) {
        const { run, todo } = plan;
        const months = env.months();

        run.going = 1;
        run.start = env.now();
        run.end = null;
        if (typeof months === 'number') run.at = Math.round(months * 10000) / 10000;

        for (const move of todo) {
            if (move.wait) setMoveState(run, move.id, 'planned', `waits until ${waitText(move.wait)}`);
        }

        const job = {
            run,
            readyMoves: todo.filter(move => !move.wait),
            waitingMoves: todo.filter(move => move.wait),
            toFetch: todo.filter(move => isStored(move.id)),
            arriving: [],       // the ids of fetched animals the herd doesn't show yet
            looks: 0,           // how often they were looked for
            tries: 0,           // tries in a row the zoo wasn't ready for
            paused: false,
            stopping: false,    // Stop was pressed, or Auto was turned off
            onEnd: plan.ended,
        };
        jobs.push(job);

        env.runs().push(run);
        env.save();
        env.report('info', `${run.species}: a run starts, ${todo.length} moves`);
        if (plan.started) plan.started();

        return job;
    }

    // cutOff: the zoo closes, or the game gives no answer. The run isn't over by itself or by Stop, so onEnd isn't
    // called
    function finish(job, ending, { cutOff = false } = {}) {
        const { run } = job;
        jobs.splice(jobs.indexOf(job), 1);

        delete run.going;
        for (const row of run.moves) {
            if (row.state === 'planned') delete row.note;
        }

        const movedCount = run.moves.filter(row => row.state === 'moved').length;
        const anyFailed = run.moves.some(row => row.state === 'failed');
        const refused = ending === 'done' && !movedCount && anyFailed;
        endRun(run, refused ? 'refused' : ending, env.now());

        // Before the save, as Auto sets the species' next date in it
        if (job.onEnd && !cutOff) job.onEnd();
        env.save();
        env.report('info', `${run.species}: the run ended (${run.ended}), ${movedCount} of ${run.moves.length} moved`);
    }

    async function fetchStored(job) {
        const { run } = job;
        currentJob = job;
        currentMove = null;
        env.changed();

        let visit;
        try {
            visit = await env.bring(job.toFetch.map(move => ({ guid: move.guid, species: run.species })));
        } catch (e) {
            visit = { here: new Map(), why: `The visit failed: ${(e && e.message) || e}` };
        }

        const zooClosed = currentJob !== job;
        if (zooClosed) return;

        currentJob = null;
        job.paused = !!(visit.again && visit.paused);

        if (visit.again) {
            // While the zoo is paused nothing was begun, so that is no try
            if (!visit.paused) job.tries += 1;

            if (job.stopping) finish(job, 'stopped');
            else if (job.tries >= TRIES) finish(job, 'stopped', { cutOff: true });

            env.changed();
            goOnIn(AGAIN_MS);
            return;
        }

        job.tries = 0;
        const entityIds = noteVisit(job, visit);
        const allCame = entityIds.size === job.toFetch.length;
        const count = `${entityIds.size} of ${job.toFetch.length}`;
        env.report(allCame ? 'info' : 'warn', `${run.species}: ${count} fetched from storage`);

        useEntityIds(job, entityIds);
        job.toFetch = [];
        job.arriving = Array.from(entityIds.values());

        if (job.stopping) finish(job, 'stopped');
        else if (!allCame) finish(job, 'done');

        env.refresh();
        env.changed();
        goOnIn(env.pauseMs());
    }

    // Marks the animals that didn't come. -> a Map of those that did, id in the plan -> entity id
    function noteVisit(job, visit) {
        const entityIds = new Map();

        // 'made': the visit went well, so an animal that didn't come is no longer in storage.
        // 'none': there was no visit, or nothing came
        const outcome = visitOf(visit);
        const why = withoutFullStop(visit.why || 'It didn\'t come from storage');

        for (const move of job.toFetch) {
            const entityId = visit.here.get(move.guid);
            if (entityId) {
                entityIds.set(move.id, String(entityId));
                continue;
            }

            setMoveState(job.run, move.id, 'failed', why);
            if (outcome === 'made') env.missed(move.guid);
        }

        if (outcome === 'none') env.noVisit(why);
        return entityIds;
    }

    // The plan has stored animals under ids of its own (stored.js). Now they are in the zoo, the run goes by their
    // entity ids
    function useEntityIds(job, entityIds) {
        const currentId = id => entityIds.get(String(id)) || id;

        for (const row of job.run.moves) row.id = currentId(row.id);

        for (const move of job.readyMoves.concat(job.waitingMoves)) {
            move.id = currentId(move.id);

            const { wait } = move;
            if (!wait) continue;

            wait.id = currentId(wait.id);
            if (wait.after) wait.after = wait.after.map(currentId);
            if (wait.arrive) wait.arrive = wait.arrive.map(currentId);
        }
    }

    // Whether the run can go on: the herd shows its fetched animals, or they were looked for often enough. Auto's
    // one-year hold is noted as an animal is moved, and needs to find it in the herd
    function checkArrivals(job) {
        if (!job.arriving.length) return true;

        const { animals } = env.herd.model();
        const allHere = job.arriving.every(id => animals.has(id));

        if (allHere || job.looks >= LAND_LOOKS) {
            job.arriving = [];
            return true;
        }

        job.looks += 1;
        return false;
    }

    async function makeMove(job, move) {
        const { run } = job;
        currentJob = job;
        currentMove = move;
        env.changed();

        const askedAt = env.now();
        const animal = env.herd.model().animals.get(move.id);

        // Kept from the first time it is asked: by the next time, the animal may have left
        if (move.from === undefined) move.from = animal ? homeOf(animal) : '';

        let answer;
        try {
            const objection = whyPlayerForbids(run, move);
            answer = objection ? { moved: false, skip: true, why: objection } : await env.move(move);
        } catch (e) {
            answer = { moved: false, why: `The move failed: ${(e && e.message) || e}` };
        }

        const zooClosed = currentJob !== job;
        if (zooClosed) return;

        currentJob = null;
        if (job.tries && !answer.moved && wasMadeBefore(move, answer)) answer = { moved: true };
        job.paused = !!(answer.again && answer.paused);

        if (answer.again && !job.stopping && putBack(job, move)) {
            env.changed();
            goOnIn(AGAIN_MS);
            return;
        }

        if (answer.again) {
            if (job.stopping) finish(job, 'stopped');
            else giveUp(job, move);
        } else {
            job.tries = 0;
            noteAnswer(run, move, answer, askedAt);

            if (job.stopping) finish(job, 'stopped');
            else if (!job.readyMoves.length && !job.waitingMoves.length) finish(job, 'done');
            else if (!job.readyMoves.length) env.refresh();     // the waiting moves need a new read of the herd
        }

        env.changed();
        goOnIn(env.pauseMs());
    }

    const nameIn = (run, move) => (run.moves.find(row => row.id === move.id) || {}).name || move.id;

    // The player may have changed their mind since the plan was made. -> why the move is skipped, or ''
    function whyPlayerForbids(run, move) {
        if (env.pinned(move.id)) return 'You marked it "hands off"';
        if (env.unticked(run.species, move.to)) return 'You unticked that habitat';
        return '';
    }

    // A move asked again after no answer: whether the game's refusal shows that it made the move the first time. The
    // words are zbm.moves.lua's
    function wasMadeBefore(move, { why }) {
        if (why === 'It is already there' || why === 'Already being moved') return true;
        return move.to === TRADE && why === 'No longer in the zoo';
    }

    // Puts back a move the zoo wasn't ready for, to be asked again. -> false: that was the last try
    function putBack(job, move) {
        if (job.paused) {
            // Nothing was begun, so that is no try. The player may move the animal meanwhile, so where it is from is
            // looked up again, unless an earlier try may have moved it
            if (!job.tries) move.from = undefined;
        } else {
            job.tries += 1;
        }

        if (job.tries >= TRIES) return false;

        // Unless the zoo was paused, the game may have made the move all the same. So a waiting move is asked again as
        // it is: among the waiting ones it would be dropped, as its animal has left
        const list = move.wait && job.paused ? job.waitingMoves : job.readyMoves;
        list.unshift(move);
        return true;
    }

    function giveUp(job, move) {
        const { run } = job;
        const name = nameIn(run, move);

        env.report('warn', `${run.species}: ${name}: no answer from the game ${TRIES} times; the run stops`);
        setMoveState(run, move.id, 'failed', 'No answer from the game');
        finish(job, 'stopped', { cutOff: true });
    }

    function noteAnswer(run, move, answer, askedAt) {
        if (answer.moved) {
            setMoveState(run, move.id, 'moved');

            const made = { id: move.id, to: move.to, seq: env.herd.seq() };
            unseen.push(made);
            travelling.push(made);
            env.moved(move.id, move.from, move.to);
        } else {
            const why = withoutFullStop(answer.why || 'The game refused the move');
            setMoveState(run, move.id, answer.skip ? 'skipped' : 'failed', why);
        }

        const status = answer.moved ? 'info' : 'warn';
        const outcome = answer.moved ? 'moved' : answer.why;
        const seconds = ((env.now() - askedAt) / 1000).toFixed(1);
        env.report(status, `${run.species}: ${nameIn(run, move)} to ${move.to}: ${outcome} (${seconds} s)`);
    }

    // Takes the next waiting move whose turn has come off its run's list. On the way, moves that can't be made any more
    // are marked as skipped, and a run with none left ends. -> { job, move }, or null
    function takeReadyWait() {
        // Until the herd shows every move made, animals that have left seem to be staying, and the moves that wait for
        // them would be dropped
        if (unseen.length) return null;

        const model = env.herd.model();

        for (const job of jobs.slice()) {
            if (!job.waitingMoves.length) continue;

            const { ready, dropped } = waitsReady(model, waitsToCheck(job).map(move => move.wait), env.months());

            for (const { wait, why } of dropped) {
                const note = why[0].toUpperCase() + why.slice(1);
                setMoveState(job.run, wait.id, 'skipped', note);
                job.waitingMoves = job.waitingMoves.filter(move => move.wait !== wait);
            }
            if (dropped.length) env.changed();

            if (ready.length) {
                const move = job.waitingMoves.find(m => m.wait === ready[0]);
                job.waitingMoves = job.waitingMoves.filter(m => m !== move);
                return { job, move };
            }

            if (!job.waitingMoves.length) finish(job, 'done');
        }

        return null;
    }

    // Leaves out a move that waits for an animal whose own move still waits: waitsReady would take that animal to be
    // staying, and drop the move. If that leaves none, they all wait for one another. Then all are checked, so that
    // they are dropped and the run ends
    function waitsToCheck(job) {
        const stillWaiting = new Set(job.waitingMoves.map(move => move.id));
        const idsWaitedFor = ({ wait }) => (wait.after || []).concat(wait.arrive || []);

        const free = job.waitingMoves.filter(move => !idsWaitedFor(move).some(id => stillWaiting.has(String(id))));
        return free.length ? free : job.waitingMoves;
    }

    return {
        // Starts a plan, or queues it when another run has moves to make. plan:
        //   run         the run's record (run.js)
        //   todo        its moves, as { id, guid, to, wait } (planner.js)
        //   check()     why the plan no longer fits the zoo, or null
        //   started()   called when the run begins
        //   ended()     called when it is over, but not when the zoo closes under it or the game gives no answer
        start(plan) {
            const isKnown = queue.some(p => p.run === plan.run) || jobOf(plan.run);
            if (isKnown) return;

            queue.push(plan);
            if (!stopWatching) stopWatching = env.watch(onHerd);
            if (waitingForHerd) clearTimer();       // a run that only waits for animals doesn't hold this one up

            env.changed();
            goOn();
        },

        drop(run) {
            const i = queue.findIndex(plan => plan.run === run);
            if (i >= 0) queue.splice(i, 1);
        },

        // Ends a run: at once, or after the move or visit the game is busy with for it
        stop(run) {
            const job = jobOf(run);
            if (!job) return;

            job.stopping = true;
            if (currentJob !== job) finish(job, 'stopped');
            env.changed();
        },

        // Ends every run, as the zoo closes
        close() {
            queue.length = 0;
            currentJob = null;
            clearTimer();

            for (const job of jobs.slice()) finish(job, 'stopped', { cutOff: true });

            if (stopWatching) stopWatching();
            stopWatching = null;
        },

        going: () => jobs.map(job => job.run),
        stopping: run => !!(jobOf(run) || {}).stopping,
        paused: run => !!(jobOf(run) || {}).paused,

        // Whether a run has moves to make now, or a plan waits for its turn. A run with only waiting moves left doesn't
        // count, unless the herd doesn't show its fetched animals yet
        busy() {
            const hasWork = job => job.readyMoves.length > 0 || job.arriving.length > 0;
            return !!currentJob || queue.length > 0 || jobs.some(hasWork);
        },

        // Whether a move made may still be missing from the herd
        behind: () => unseen.some(move => !herdShows(move)),

        // The species whose run a queued plan waits for, or null
        ahead(run) {
            const i = queue.findIndex(plan => plan.run === run);
            if (i < 0) return null;
            if (i > 0) return queue[i - 1].run.species;

            const job = jobs.find(j => j.readyMoves.length || j === currentJob);
            return job ? job.run.species : null;
        },

        // The animals a run's last moves wait for: "Adunbi", "Adunbi +1". null while it has others to make
        waitsFor(run) {
            const job = jobOf(run);
            if (!job || job === currentJob || job.readyMoves.length || !job.waitingMoves.length) return null;

            const names = new Set();
            for (const { wait } of job.waitingMoves) {
                for (const name of wait.names) names.add(name);
            }

            if (!names.size) return null;
            const [first] = names;
            return names.size > 1 ? `${first} +${names.size - 1}` : first;
        },

        // Where animals are going, as [{ id, to }], so that nobody plans with a place that is taken (plancheck.js).
        // Until a keeper picks an animal up, the herd shows it in its old habitat, marked as moving. The moves that
        // still wait count too, and the one the game has now
        sent() {
            const model = env.herd.model();
            travelling = travelling.filter(move => {
                const animal = model && model.animals.get(String(move.id));
                return !herdShows(move) || !!(animal && animal.moving);
            });

            const toCome = [];
            for (const job of jobs) {
                const moves = job.waitingMoves.slice();
                if (job === currentJob && currentMove) moves.push(currentMove);

                for (const { id, to } of moves) toCome.push({ id, to });
            }
            return travelling.concat(toCome);
        },
    };
}

// Ends the runs a quit or a crash left open, by what the herd shows. close() can't do it, as what it writes while the
// zoo closes doesn't reach the save. A move was made if its animal, found by its GUID, is where it was sent or is being
// moved, or is gone after a send to the trade center. A run's record has places by name, as their ids change each time
// the zoo loads.
//   going    the runs being made now, which are left alone
//   ledger   Auto's (kinautoledger.js). It isn't saved after each move, so the moves made get their one-year hold here
//   ranFrom  (species, from): told of the habitat each animal left
// -> how many runs were ended
export function settleRuns(runs, model, going = [], ledger = null, ranFrom = null) {
    const byGuid = new Map();
    for (const animal of model.animals.values()) {
        if (animal.guid && animal.alive !== false) byGuid.set(String(animal.guid), animal);
    }

    function wasMade(row) {
        const animal = byGuid.get(String(row.guid));
        if (!animal) return row.to === TRADE_PLACE;
        return animal.moving || animalPlace(model, animal) === row.to;
    }

    const open = runs.filter(run => !run.ended && run.moves && !going.includes(run));

    for (const run of open) {
        for (const row of run.moves) {
            if (row.state !== 'planned') continue;

            delete row.note;
            if (!wasMade(row)) continue;

            row.state = 'moved';
            if (ledger) noteHold(ledger, model, run, row);

            const from = resolveHab(model, row.from, '');
            if (ranFrom && from && from !== TRADE) ranFrom(run.species, from);
        }

        delete run.going;
        const anyLeft = run.moves.some(row => row.state === 'planned');
        endRun(run, anyLeft ? 'stopped' : 'done', null);
    }

    return open.length;
}

// Notes a move's one-year hold as noteModMove (kinautoledger.js) does, but from the run's record, as the animal may be
// gone. It counts from the run's start
function noteHold(ledger, model, run, row) {
    if (!row.guid || typeof run.at !== 'number') return;

    const cameFromTrade = row.from === TRADE_PLACE || row.from === STORED_PLACE;
    const habitat = cameFromTrade ? TRADE : habRef(model, resolveHab(model, row.from, '')).h;
    const years = Math.round(run.at / 12 * 1000) / 1000;

    const holds = ledger.hist[row.guid] || [];
    ledger.hist[row.guid] = holds.concat([[row.from, habitat, years]]).slice(-4);

    if (row.to === TRADE_PLACE) ledger.leave[row.guid] = 1;
    else delete ledger.leave[row.guid];
}
