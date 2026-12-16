// Zoo Breeding Master: a run's record (spec 4.3), its figures before and
// after (5.2) and the run history's compaction (12.2). Release 1 plan Z2.
// Pure (Node tests). A record is plain data, kept per zoo in ZBM's store.
//
// A run: one pass of the programme for one species (spec 4.1). Its kind:
//   auto    Auto mode's schedule
//   now     Run now: Auto's next run, started early
//   manual  Run programme on a Manual species (reviewed before moves)
//   thin    Thin out now (spec 9.1)
// Its ending: done, nothing (done with no moves), stopped, refused (by the
// game).
import { TRADE, simulatePlan } from './kinboardcore.js';
import { relatedBy } from './kinprogramme.js';
import { chanceText } from './kinstrands.js';
import { breedingPairsIn, explainMoves, pairFigures } from './explain.js';
import { sizeOf } from './slottext.js';

export const RUN_VERSION = 1;
export const RUN_KINDS = Object.freeze(['auto', 'now', 'manual', 'thin']);
export const RUN_ENDINGS = Object.freeze(['done', 'nothing', 'stopped', 'refused']);
// a move's state on the card
export const MOVE_STATES = Object.freeze(['planned', 'moved', 'failed', 'stopped', 'skipped']);

const round4 = v => (v == null ? null : Math.round(v * 10000) / 10000);
// a share as the card shows it: whole percent
const pct = v => (v == null ? null : Math.round(v * 100));
// a chance keeps 4 significant digits, so "1 in N" stays right however
// small it is (a big herd's mean: one pair at 1 in 256 among 30 is 1 in 7680)
const roundChance = v => (v == null ? null : Number(v.toPrecision(4)));

// ------------------------------------------------------------- figures

// The herd's figures for one species (spec 5.2), over the pairs that breed
// (explain.js breedingPairsIn: two breeders of sexes that breed together,
// sharing a habitat; where only leaders breed, that sex's leader only).
//   offspring  the mean, over the pairs, of the expected average of the four
//              genes in their young (0..1; null: no pair with genes)
//   top        the highest, over the pairs, of the best average their young
//              can have (0..1, null)
//   chance     the highest pair's chance of a young 100% in all four genes
//              (0..1, null; 0 unless top is 1)
//   kinPairs   of those pairs, the ones related at or above the close-kin
//              line (relatedBy, the species' kin rule)
//   pairs      the pairs that breed
export function herdFigures(model, species, info = {}, { kinRule = 'pedigree' } = {}) {
    let pairs = 0, kinPairs = 0, sum = 0, n = 0;
    let top = null, chance = null;
    for (const hab of (model && model.groups && model.groups.keys()) || []) {
        if (!hab || hab === TRADE) continue;
        for (const [a, b] of breedingPairsIn(model, hab, species, info)) {
            pairs++;
            if (relatedBy(model, a, b, kinRule)) kinPairs++;
            const f = pairFigures(a, b);
            if (f.offspring != null) {
                sum += f.offspring;
                n++;
            }
            if (f.top != null && (top == null || f.top > top)) top = f.top;
            if (f.chance != null && (chance == null || f.chance > chance)) chance = f.chance;
        }
    }
    return { offspring: round4(n ? sum / n : null), top: round4(top), chance: roundChance(chance), kinPairs, pairs };
}

// The best young as a card says it: { text: "94%", chance: "1 in 16" when
// it is 100% (only then is there a chance), else '' }; '–' where unknown.
export function topTexts(top, chance) {
    const p = pct(top);
    return { text: p == null ? '–' : `${p}%`, chance: chance > 0 ? chanceText(chance) : '' };
}

// The figures as the card shows them: "76%", "94%" and its "1 in N", the
// counts as numbers; '–' where unknown.
export function figureTexts(fig) {
    const t = topTexts(fig && fig.top, fig && fig.chance);
    return {
        offspring: fig && fig.offspring != null ? `${pct(fig.offspring)}%` : '–',
        top: t.text,
        chance: t.chance,
        kinPairs: fig ? String(fig.kinPairs) : '–',
        pairs: fig ? String(fig.pairs) : '–',
    };
}

// ------------------------------------------------------------- places

// A place's name: a habitat's, the trade centre's (the page's own word: the game's "Animal Trade Centre" is cut in the
// table, S37), or storage.
export function placeName(model, hab, destinations = null) {
    if (hab === TRADE) return 'Trade centre';
    const h = model && model.habitats && model.habitats.get(String(hab));
    if (h && h.name) return h.name;
    const d = destinations && (destinations.habitats || []).find(x => String(x.id) === String(hab));
    return d ? d.name : String(hab);
}

// Where an animal is: its habitat, the trade centre or storage.
export function animalPlace(model, a, destinations = null) {
    if (!a) return '';
    if (a.hab) return placeName(model, a.hab, destinations);
    if (a.lt === 'storage' || a.stored) return 'Storage';
    return placeName(model, TRADE, destinations);
}

// ------------------------------------------------------------- the record

// A new run's record from its plan (spec 4.3).
// args: { species, kind (RUN_KINDS), months (the park's calendar,
// kinautocore.js calendarMonths; null: unknown), startedAt (ms, wall clock),
// model (the herd as the run found it), info, destinations, kinRule,
// plan: { moves, held, notes, waits, programme } (Auto's run,
// kinautocore.js; a programme or Thin out gives moves only) }.
// Every move gets its Why and its best pair's figures (explain.js); idle is
// the planner's count of breeders with no unrelated partner (spec 3.6). The
// plan's own objects are not changed.
export function makeRun({ species, kind, months = null, startedAt = Date.now(), model, info = {}, destinations = null, kinRule = 'pedigree', plan = {} }) {
    const moves = (plan.moves || []).concat(plan.waits || []);
    const after = simulatePlan(model, moves.map(m => ({ id: m.id, to: m.to })), destinations);
    const waitIds = new Set((plan.waits || []).map(w => String(w.id)));
    const animal = id => model && model.animals.get(String(id));
    const homeOf = id => { const a = animal(id); return a && a.hab ? { id: String(a.hab), name: placeName(model, a.hab, destinations) } : null; };
    const why = explainMoves({ after, info, kinRule, moves, homeOf });
    const rec = {
        v: RUN_VERSION,
        species,
        kind: RUN_KINDS.includes(kind) ? kind : 'auto',
        at: typeof months === 'number' && isFinite(months) ? round4(months) : null,
        start: startedAt,
        end: null,
        ended: null,
        before: herdFigures(model, species, info, { kinRule }),
        after: herdFigures(after, species, info, { kinRule }),
        moves: moves.map((m, i) => {
            const a = animal(m.id);
            const w = why[i];
            return {
                id: String(m.id),
                guid: (a && a.guid) || '',
                name: (a && a.name) || String(m.id),
                sex: a ? a.sex : null,
                from: animalPlace(model, a, destinations),
                to: placeName(after || model, m.to, destinations),
                stage: m.stage || (kind === 'thin' ? 'thin' : 'programme'),
                why: w.why,
                offspring: round4(w.offspring),
                top: round4(w.top),
                chance: roundChance(w.chance),
                state: 'planned',
                mates: w.mates.length > 1 || (w.mates.length && !w.why.includes(w.mates[0])) ? w.mates : undefined,
                wait: waitIds.has(String(m.id)) || undefined,
            };
        }),
        held: (plan.held || []).map(h => {
            const a = animal(h.id);
            return { id: String(h.id), guid: (a && a.guid) || '', name: (a && a.name) || String(h.id), sex: a ? a.sex : null, at: animalPlace(model, a, destinations), why: h.why || '' };
        }),
        notes: (plan.notes || []).slice(),
    };
    const idle = plan.programme && plan.programme.after ? plan.programme.after.idle : null;
    if (typeof idle === 'number') rec.idle = idle;
    // some groups keep their leaders until the breeding season is over (the planner's season hold), in park months
    if (typeof plan.seasonUntil === 'number') rec.until = round4(plan.seasonUntil);
    for (const m of rec.moves) for (const k of OPTIONAL) if (m[k] === undefined) delete m[k];
    return rec;
}

// A move's state on the card ('moved', 'failed', 'stopped', 'skipped'),
// with why when the game refused it or it was skipped ("listed on the
// Market"). -> the record (changed in place).
export function setMoveState(rec, id, state, why = '') {
    const m = rec && rec.moves.find(x => x.id === String(id));
    if (!m || !MOVE_STATES.includes(state)) return rec;
    m.state = state;
    if (why) m.note = why;
    else delete m.note;
    return rec;
}

// The run's end: its ending (RUN_ENDINGS) and the wall-clock time. The
// moves still planned when a run stops stay as not made ('stopped', spec
// 4.6). A move still planned when a run is done (a wait that was never
// made) is skipped, with a note saying so, so the summary counts it. A run
// done with no moves planned becomes one line (spec 12.2); a run whose
// moves all failed is kept whole. -> the record (a new one for a line).
export function endRun(rec, ending, at = Date.now()) {
    if (!rec) return rec;
    rec.end = at;
    rec.ended = RUN_ENDINGS.includes(ending) ? ending : 'done';
    if (rec.ended === 'stopped' || rec.ended === 'refused') {
        for (const m of rec.moves) if (m.state === 'planned') m.state = 'stopped';
    }
    if (rec.ended === 'done') {
        for (const m of rec.moves) {
            if (m.state !== 'planned') continue;
            m.state = 'skipped';
            m.note = m.wait ? 'not made: it was waiting' : 'not made';
        }
    }
    if (rec.ended === 'done' && !rec.moves.length) rec.ended = 'nothing';
    return rec.ended === 'nothing' ? runLine(rec) : rec;
}

// Why a run moved nothing: the first held animal's reason, else the
// planner's first note, else that the herd is as the plan wants it.
export function nothingWhy(rec) {
    if (rec.why) return rec.why;
    const h = (rec.held || []).find(x => x.why);
    if (h) return `${h.name}: ${h.why}`;
    if (rec.notes && rec.notes.length) return String(rec.notes[0]);
    if (rec.moves && rec.moves.some(m => m.note)) return rec.moves.find(m => m.note).note;
    return 'the herd is as the plan wants it';
}

// A run that moved nothing, as one line: its date, kind and why (spec 12.2),
// and its wall-clock start and end (the order of runs on one park date, and
// its length). About 160 to 180 of the slot's characters; spec 12.3
// guessed under 100.
export function runLine(rec) {
    return Object.assign({ v: rec.v, species: rec.species, kind: rec.kind, at: rec.at, start: rec.start, end: rec.end, ended: 'nothing', why: nothingWhy(rec) },
        rec.until == null ? {} : { until: rec.until }, rec.idle == null ? {} : { idle: rec.idle });
}

// "took 6 min", "4 min so far", "took under a minute" (spec 4.4: wall
// clock, start to end). "so far" only while it runs: a run that ended
// without its end kept has no length ('').
export function lengthText(rec, now = Date.now()) {
    if (!rec || typeof rec.start !== 'number') return '';
    if (rec.ended && typeof rec.end !== 'number') return '';
    const end = typeof rec.end === 'number' ? rec.end : now;
    const min = Math.max(0, end - rec.start) / 60000;
    const t = min < 1 ? 'under a minute' : min < 90 ? `${Math.round(min)} min` : `${Math.round(min / 60 * 10) / 10} h`;
    return typeof rec.end === 'number' ? `took ${t}` : `${t} so far`;
}

// The park date of a calendar month count (kinautocore.js calendarMonths):
// "Y70 Summer" with the game's season names (four, season 0 = months 1-3,
// as TimeOfMonth:Season()), "Y70 M4" without them.
export function parkDateText(months, seasonNames = null) {
    if (typeof months !== 'number' || !isFinite(months)) return '';
    const year = Math.floor(months / 12);
    const inYear = Math.floor(((months % 12) + 12) % 12);
    if (Array.isArray(seasonNames) && seasonNames.length === 4) return `Y${year} ${seasonNames[Math.floor(inYear / 3)]}`;
    return `Y${year} M${inYear + 1}`;
}

// ------------------------------------------------------------- stored form

// The stored form of a record: the same fields, with each move and held
// animal as an array (no key names), no entity ids (they change every time
// a zoo loads; the GUID stays) and packed: 1 to mark it. About 60% of the
// plain JSON. A bare record (compactRuns) is stored as one array; a line or
// a summary as it is.
const MOVE_FIELDS = ['guid', 'name', 'sex', 'from', 'to', 'stage', 'why', 'offspring', 'top', 'chance', 'state', 'mates', 'note', 'wait'];
const HELD_FIELDS = ['guid', 'name', 'sex', 'at', 'why'];
const BARE_FIELDS = ['species', 'kind', 'at', 'ended', 'moved'];
const toRow = (x, fields) => {
    const row = fields.map(k => (x[k] === undefined ? null : x[k]));
    while (row.length && row[row.length - 1] == null) row.pop();
    return row;
};
// left out when empty; the other fields keep null
const OPTIONAL = new Set(['mates', 'note', 'wait']);
const fromRow = (row, fields) => {
    const x = {};
    fields.forEach((k, i) => {
        if (row[i] != null) x[k] = row[i];
        else if (!OPTIONAL.has(k)) x[k] = null;
    });
    return x;
};

// A record in its stored form; one already stored passes through.
export function packRun(rec) {
    if (rec && rec.bare) return toRow(rec, BARE_FIELDS);
    if (!rec || !rec.moves || rec.packed) return rec;
    const out = Object.assign({}, rec, { packed: 1, moves: rec.moves.map(m => toRow(m, MOVE_FIELDS)) });
    if (rec.held) out.held = rec.held.map(h => toRow(h, HELD_FIELDS));
    return out;
}

// A stored record back to its plain form (moves and held animals have no
// entity id: match them by GUID); any other record passes through.
export function unpackRun(rec) {
    if (Array.isArray(rec)) return Object.assign({ bare: 1 }, fromRow(rec, BARE_FIELDS));
    if (!rec || !rec.packed) return rec;
    const out = Object.assign({}, rec);
    delete out.packed;
    if (rec.moves) out.moves = rec.moves.map(r => fromRow(r, MOVE_FIELDS));
    if (rec.held) out.held = rec.held.map(r => fromRow(r, HELD_FIELDS));
    return out;
}

// ------------------------------------------------------------- compaction

// A record's stored size, plain or stored: its stored form's characters in
// the slot, counted as the zoo's room is (zoostore.js).
export function runSize(rec) {
    return sizeOf(packRun(rec));
}

// A run kept without its tables: date, kind, ending and figures, and how
// many moved (spec 12.2). From a plain or a stored record.
export function runSummary(rec) {
    if (!rec || !rec.moves) return rec;
    const r = unpackRun(rec);
    const count = s => r.moves.filter(m => m.state === s).length;
    const idle = typeof r.idle === 'number' ? { idle: r.idle } : {};
    return Object.assign({
        v: r.v, species: r.species, kind: r.kind, at: r.at, start: r.start, end: r.end, ended: r.ended,
        before: r.before, after: r.after,
        counts: { moved: count('moved'), failed: count('failed'), stopped: count('stopped'), skipped: count('skipped'), held: (r.held || []).length },
    }, idle);
}

// A run as its mark on the timeline: its species, kind, date, ending and how
// many animals moved.
function bareRun(rec) {
    if (rec.bare) return rec;
    const r = runSummary(rec);
    return { bare: 1, species: r.species, kind: r.kind, at: r.at == null ? null : Math.round(r.at * 100) / 100, ended: r.ended, moved: r.counts ? r.counts.moved : 0 };
}

// The newest runs that fit in these shares of the budget keep their tables,
// and their figures.
const WHOLE_SHARE = 0.6;
const FIGURES_SHARE = 0.72;

// The run history within budget characters (spec 12.2), given and returned
// in its plain form, oldest first (the order the runs were added in: a run
// may have no park date); the size is the stored one. Over budget, the oldest
// runs lose their move tables (runSummary), then everything but their mark
// (bareRun), and then go, oldest first, each only as far as needed. The
// newest keep their detail: a run isn't cut while it and the newer ones fit
// in the share above. A run still going (no ending) is left whole. ->
// { runs, size, summarised, bare, dropped, over (a run still
// going is more than the budget) }
export function compactRuns(runs, budget) {
    let list = (runs || []).slice();
    let sizes = list.map(r => runSize(r) + 1);
    let size = sizes.reduce((a, b) => a + b, 1);
    function cut(share, smaller) {
        let from = size;    // this run and the newer ones
        let n = 0;
        for (let i = 0; i < list.length && size > budget && from > budget * share; i++) {
            from -= sizes[i];
            const r = list[i].ended ? smaller(list[i]) : list[i];
            if (r === list[i]) continue;
            size -= sizes[i];
            list[i] = r;
            sizes[i] = runSize(r) + 1;
            size += sizes[i];
            n++;
        }
        return n;
    }
    const summarised = cut(WHOLE_SHARE, runSummary);
    const bare = cut(FIGURES_SHARE, bareRun);
    const keep = list.map((r, i) => {
        if (!r.ended || size <= budget) return true;
        size -= sizes[i];
        return false;
    });
    const dropped = keep.filter(k => !k).length;
    if (dropped) list = list.filter((r, i) => keep[i]);
    return { runs: list, size, summarised, bare, dropped, over: size > budget };
}
