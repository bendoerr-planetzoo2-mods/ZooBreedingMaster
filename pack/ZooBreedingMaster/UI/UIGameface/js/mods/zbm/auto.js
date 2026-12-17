// Zoo Breeding Master: Auto (spec 4.1, 4.2, 4.5, 7.7; release 1 plan Z6): each species on Auto has its run on its schedule,
// and Run now starts it early; Thin out now runs Thin out alone, in the same way. It never asks: a plan is made (planner.js) and its moves go to the game at once (runner.js).
// It runs on while the page is closed, and does nothing at all with no species on Auto. No game imports, so Node tests it.
//
// - One species at a time: the ones Run now asked for, then the ones whose date has come. Planned only when no other run
//   has moves to make and no other plan is being made, so each plan sees the zoo as the last one left it.
// - A plan needs the herd as it is: read within HERD_MS, and after the last run's moves. BEAST is asked for it only while a
//   species' turn has come.
// - A species with an animal on the move keeps its turn and lets the next one go first.
// - Thin out now leaves the schedule as it is.
// - The next date is set when a run ends, so one cut off (a quit, no answer from the game) is due again: a Run now too, as
//   the press makes the species due.
import { endRun } from './run.js';
import { AUTO_LIMITS } from './kinautocore.js';
import { pruneLedger } from './kinautoledger.js';

export const TICK_MS = 10000;       // the park's date is asked this often while a species is on Auto
export const SETTLE_MS = 60000;     // after the zoo loads the schedule waits this long, as PZ2QoL: the game is still measuring the habitats
export const HERD_MS = 30000;       // the herd a plan is made from is at most this old
export const AWAY_MOST = 300;       // animals sent away that are kept in mind once they are out of the zoo: the last ones
export const RETRY_MS = 600000;     // a species whose plan failed, or with no animals here, is looked at again after this

// env: { planner (planner.js), runner (runner.js), herd (herd.js), settings() (settings.js), runs() (the zoo's history, a live
// list), save(), stale(plan) -> why a plan no longer fits the zoo, or null; watch(fn) -> off (fn on each new herd), refresh(),
// changed(), now(), setTimeout, clearTimeout, report(status, text) }
export function createAuto(env) {
    const asked = new Map();    // species -> 'now' | 'thin': Run now or Thin out now was pressed, in that order
    const rest = new Map();     // species -> not looked at before this (ms)
    let held = new Map();       // species whose turn has come, with an animal on the move -> its name
    const jobs = new Map();     // species -> { off: Auto was turned off meanwhile }: its last plan and run
    let making = null;          // the species being planned, or whose run is about to start
    let began = null;           // when the zoo's data was there (ms)
    let read = -Infinity;       // when a herd last came (ms)
    let off = null;
    let timer = null;
    let asking = false;         // the park's date is being asked
    let dated = false;          // what is kept was held against the loaded zoo's date
    let closed = false;

    const on = sp => env.settings().of(sp).on;
    const runs = sp => env.runner.going().some(r => r.species === sp);
    const forget = sp => asked.delete(sp);
    const wanted = sp => making === sp || (asked.has(sp) && !(rest.get(sp) > env.now()));

    // the species whose turn has come, in order
    function due() {
        const months = env.planner.months(), settings = env.settings();
        const list = Array.from(asked.keys());
        if (months != null && env.now() - began >= SETTLE_MS) {
            const next = sp => settings.of(sp).next || 0;
            list.push(...settings.auto().filter(sp => next(sp) <= months && !list.includes(sp)).sort((a, b) => next(a) - next(b) || (a < b ? -1 : 1)));
        }
        return list.filter(sp => sp !== making && !runs(sp) && !(rest.get(sp) > env.now()));
    }

    function unwatch() {
        if (off) off();
        off = null;
        held = new Map();
    }

    // a species' run is over, or there was nothing to move: its next date
    function done(sp, kind) {
        const { ledger } = env.settings(), months = env.planner.months();
        forget(sp);
        if (kind === 'thin' || months == null || !ledger.sp[sp]) return;
        ledger.sp[sp].next = Math.round((months + ledger.sp[sp].every) * 10000) / 10000;
        // the player's own marks stay: an animal hands off may be in storage for a while. A plan can count stored animals too
        // (spec 8.4), so of one out of the zoo stays what Auto goes by: that it sent it away, and the year's hold (7.7)
        const { pins, hist, leave } = ledger;
        Object.assign(ledger, { pins: Object.assign({}, pins), hist: Object.assign({}, hist), leave: Object.assign({}, leave) });
        pruneLedger(ledger, env.herd.model(), months / 12);
        ledger.pins = pins;
        const away = Object.keys(leave).filter(g => !ledger.leave[g]).slice(-AWAY_MOST);
        ledger.leave = Object.assign(Object.fromEntries(away.map(g => [g, 1])), ledger.leave);
        for (const [g, list] of Object.entries(hist)) {
            const held = ledger.hist[g] ? [] : list.filter(h => months / 12 - h[2] <= AUTO_LIMITS.cooldownYears);
            if (held.length) ledger.hist[g] = held;
        }
    }

    async function make(species, kind) {
        const job = { off: false };
        jobs.set(species, job);
        making = species;
        let plan;
        try {
            const going = env.planner.plan(species, kind);
            env.changed();                  // the planner has it: the page shows how far it is
            plan = await going;
        } catch (e) {
            plan = { why: `the plan failed: ${(e && e.stack) || e}` };
        }
        if (closed) return;
        if (plan.run && plan.todo.length && !job.off) {
            start(species, kind, plan, job);
            return;
        }
        making = null;
        if (!job.off) {
            if (plan.run) env.runs().push(endRun(plan.run, 'done', env.now()));
            if (plan.run || plan.why === 'stopped') {
                done(species, kind);
                env.save();
            } else {
                // tried again after a while, what was asked for too; until then it can be pressed again
                rest.set(species, env.now() + RETRY_MS);
            }
            env.report(plan.run || plan.why === 'stopped' ? 'info' : 'warn', `${species}: Auto: ${plan.run ? 'nothing to move' : plan.why}`);
        }
        env.changed();
        next();
    }

    function start(species, kind, plan, job) {
        env.runner.start({ run: plan.run, todo: plan.todo,
            // the zoo changed while it was planned: planned again a little later. Or Auto was turned off
            check() {
                const why = job.off ? 'Auto was turned off' : env.stale(plan);
                if (why) {
                    making = null;
                    if (!job.off) rest.set(species, env.now() + HERD_MS);
                    env.report('info', `${species}: Auto: not moved: ${why}`);
                }
                return why;
            },
            started() {
                making = null;
            },
            ended() {
                if (!job.off) done(species, kind);
                next();
            },
        });
        env.changed();
    }

    function next() {
        if (closed) return;
        if (!dated && env.planner.months() != null) {
            dated = true;
            env.settings().loadedAt(env.planner.months());
        }
        const list = due();
        if (!list.length) {
            if (!making) unwatch();
            return;
        }
        if (making || env.runner.busy() || env.planner.job()) return;
        if (!off) {
            off = env.watch(() => {
                read = env.now();
                next();
            });
            return;
        }
        if (env.now() - read >= HERD_MS || env.runner.behind()) {
            env.refresh();
            return;
        }
        const was = held.size;
        const animals = Array.from(env.herd.model().animals.values());
        held = new Map();
        let first = null;
        for (const sp of list) {
            const a = animals.find(x => x.species === sp && x.moving && x.alive !== false);
            if (!env.herd.of(sp)) rest.set(sp, env.now() + RETRY_MS);
            else if (a) held.set(sp, a.name);
            else first = first || sp;
        }
        if (first) make(first, asked.get(first) || 'auto');
        else if (was || held.size) env.changed();
    }

    // goes on while a species is on Auto
    async function tick() {
        timer = null;
        if (!env.settings().auto().length) {
            unwatch();
            return;
        }
        asking = true;
        await env.planner.askZoo();
        asking = false;
        if (closed) return;
        timer = env.setTimeout(tick, TICK_MS);
        next();
    }
    function wake() {
        if (began === null) return;
        if (timer === null && !asking) tick();
        else next();
    }

    return {
        // the zoo's data is there
        open() {
            began = env.now();
            wake();
        },
        // Run now, or Thin out now (kind 'thin'): first in turn. Run now makes the species due, Thin out now leaves its date
        now(species, kind = 'now') {
            if (!wanted(species)) {
                asked.set(species, kind);
                if (kind === 'now') env.settings().ledger.sp[species].next = 0;
            }
            rest.delete(species);
            wake();
            env.changed();
        },
        // Auto was turned on or off for a species. Off ends its run after the move in hand (page.js ends its plan)
        turned(species) {
            rest.delete(species);
            if (!on(species)) {
                forget(species);
                if (jobs.has(species)) jobs.get(species).off = true;
                for (const run of env.runner.going()) if (run.species === species && run.kind !== 'manual') env.runner.stop(run);
            }
            wake();
        },
        // what a species on Auto does now, besides moving animals: { planning }, { held: the animal on the move it waits for },
        // { due: its turn has come }, or null
        stateOf(species) {
            if (making === species) return { planning: true };
            if (began === null || !on(species) || !due().includes(species)) return null;
            return held.has(species) ? { held: held.get(species) } : { due: true };
        },
        // Run now or Thin out now was pressed and its run hasn't begun
        wanted,
        // what a species waits for, or has planned or moved now, is Thin out alone
        thins: species => asked.get(species) === 'thin',
        // the species whose turn has come, in order
        due: () => (began === null ? [] : due()),
        // the zoo closes: the runs still going end without a next date, so they are due when it is back
        close() {
            closed = true;
            if (timer !== null) env.clearTimeout(timer);
            timer = null;
            unwatch();
        },
    };
}
