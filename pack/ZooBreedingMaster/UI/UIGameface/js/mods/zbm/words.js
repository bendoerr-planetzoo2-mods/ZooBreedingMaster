// Zoo Breeding Master: the page's words for runs and dates (spec 3.2, 4.4, 5.2). Pure (Node tests).
import { lengthText } from './run.js';

export const KIND_WORDS = Object.freeze({ auto: 'Auto', now: 'Run now', manual: 'Manual', thin: 'Thin out' });

// "breeding programme" -> "Breeding programme"
export const capital = s => String(s == null ? '' : s).replace(/^./, c => c.toUpperCase());

// the kinds that stand on an Auto species' lane (spec 6.2): every one but a Manual run
export const onLane = run => run.kind !== 'manual';

// how many a run moved, and how many it was to move (null: not known any more)
export function movedOf(run) {
    if (run.moves) return { moved: run.moves.filter(m => m.state === 'moved').length, of: run.moves.length };
    if (run.counts) {
        const c = run.counts;
        return { moved: c.moved, of: c.moved + c.failed + c.stopped + c.skipped };
    }
    return { moved: run.moved || 0, of: null };
}

// a run's state as its card and its row say it: { tone: 'plan' | 'old' | 'run' | '', text }. plan: what only a plan has
// { stale (what changed since, plancheck.js), after (the species whose run it waits for, by name) }; waits: whom a run's
// last moves wait for; paused: it waits for the zoo to run again
export function stateOf(run, now, { plan = null, waits = null, paused = false } = {}) {
    const { moved, of } = movedOf(run);
    const length = lengthText(run, now);
    if (!run.ended) {
        if (!run.going && run.moves.every(m => m.state === 'planned')) {
            if (plan && plan.stale) return { tone: 'old', text: 'Out of date' };
            if (plan && plan.after) return { tone: 'plan', text: `Waits for ${plan.after} to finish` };
            return { tone: 'plan', text: of ? `Planned, nothing moved yet · ${of} move${of === 1 ? '' : 's'}` : 'Planned, nothing to move' };
        }
        return { tone: 'run', text: `${moved} of ${of}${paused ? ' · the zoo is paused' : waits ? ` · waits for ${waits}` : length ? ` · ${length}` : ''}` };
    }
    if (run.ended === 'nothing') return { tone: '', text: 'nothing to move' };
    if (run.ended === 'stopped' || run.ended === 'refused') return { tone: '', text: of == null ? `${run.ended}, ${moved} moved` : `${run.ended}, ${moved} of ${of} moved` };
    return { tone: '', text: `${moved}${of != null && of !== moved ? ` of ${of}` : ''} moved${length ? ` · ${length}` : ''}` };
}

// a species' runs, newest first
export const historyOf = (runs, species) => runs.filter(r => r.species === species).reverse();

// the season of a park month count, 0 to 3, and its first month
export const seasonOf = months => Math.floor((((months % 12) + 12) % 12) / 3);
export const seasonStart = months => Math.floor(months / 3) * 3;

// a run told apart from the species' others: its park date (a kept mark's has two decimals) and when it began, as two
// runs can have one date while the game is paused. A bare mark has only its date
export const runKey = run => `${run.species}|${run.at == null ? '' : Math.round(run.at * 100)}|${run.start == null ? '' : run.start}`;
