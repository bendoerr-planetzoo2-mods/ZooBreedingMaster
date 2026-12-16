// Zoo Breeding Master: the timeline of Auto's runs (spec 6): a lane a species on Auto, the past park year and the year
// ahead, its seasons across the top; scrolled back a season at a time through every run kept. One species: the same lane,
// alone. Where things stand is timelineOf (pure); drawTimeline draws it. No game imports, so Node tests it.
import { movedOf, runKey, seasonOf, seasonStart } from './words.js';

export const SPAN = 24;             // months shown
export const BACK = 12;             // of them before now
const AUTO_KINDS = ['auto', 'now'];

// the seasons' short names for the axis: without the words all four share ("Dry Season 1", "Wet Season 2" -> "Dry 1",
// "Wet 2"), which the axis has no room for (S37)
export function shortSeasons(names) {
    const words = names.map(n => String(n).split(/\s+/));
    const shared = words[0].filter(w => words.every(l => l.includes(w)));
    const short = words.map(l => l.filter(w => !shared.includes(w)).join(' '));
    return short.every(Boolean) && new Set(short).size === new Set(names).size ? short : names;
}

// runs: the zoo's history; lanes: [{ species, name, next (months, null: none), wait: { from, to, why } | null }];
// now: the park's months; back: seasons scrolled back; seasons: their four names
// -> { axis: [{ text, at }], now (a share, null: off the span), lanes: [{ species, name, marks, wait }], earlier, later }
// a mark: { at (a share), kind: 'done' | 'none' | 'run' | 'next', count, key, run }
export function timelineOf({ runs, lanes, now, back = 0, seasons }) {
    const from = seasonStart(now - BACK) - back * 3;
    const share = m => (m - from) / SPAN;
    const inside = m => m >= from && m <= from + SPAN;
    const axis = [], short = shortSeasons(seasons);
    for (let i = 0; i < SPAN / 3; i++) {
        const m = from + i * 3;
        const year = Math.floor(m / 12);
        axis.push({ text: `${seasonOf(m) === 0 ? `Y${year} ` : ''}${short[seasonOf(m)]}`, at: share(m) });
    }
    const mine = runs.filter(r => AUTO_KINDS.includes(r.kind) && r.at != null);
    let first = Infinity;
    const out = lanes.map(l => {
        const marks = [];
        const next = l.next == null ? null : Math.max(l.next, now);
        // first, so a run's number is drawn over it
        if (next != null && inside(next)) marks.push({ at: share(next), kind: 'next', count: 0, key: null, run: null });
        for (const run of mine) {
            if (run.species !== l.species) continue;
            first = Math.min(first, run.at);
            if (!inside(run.at)) continue;
            const { moved, of } = movedOf(run);
            const live = !run.ended;
            marks.push({ at: share(run.at), kind: live ? 'run' : moved ? 'done' : 'none', count: live ? of : moved, key: runKey(run), run });
        }
        const w = l.wait;
        const wait = w && w.to > from && w.from < from + SPAN ? { at: Math.max(0, share(w.from)), to: Math.min(1, share(w.to)), why: w.why } : null;
        return { species: l.species, name: l.name, marks, wait };
    });
    return { axis, now: inside(now) ? share(now) : null, lanes: out, earlier: first < from, later: back > 0 };
}

const pct = v => `${(v * 100).toFixed(2)}%`;
const KEY = [['done', '9', 'animals moved'], ['none', '', 'nothing to move'], ['run', '14', 'running'], ['next', '', 'next']];
const NAME_REM = 12.8;

function drawMark(ui, m, picked, pick) {
    const e = ui.el(`ZBM_mark ZBM_mark_${m.kind}${m.key && m.key === picked ? ' ZBM_picked' : ''}`, m.count ? String(m.count) : null);
    e.style.left = pct(m.at);
    return m.run ? ui.onClick(e, () => pick(m.run)) : e;
}

// o: { picked (a run's key), pick(run), pickSpecies(species), shift(seasons), keep (the lanes' scroll), names: false for
// one species' strip }
export function drawTimeline(ui, t, o) {
    const named = o.names !== false;
    const pane = ui.el('BEAST_pane ZBM_timeline');
    const head = ui.add(ui.el('ZBM_row ZBM_timeHead'), ui.el('BEAST_title', 'Auto runs'));
    for (const [on, by, src, tip] of [[t.earlier, 1, 'img/icons/Icon_Arrow_Left.svg', 'Earlier'], [t.later, -1, 'img/icons/Icon_Arrow_Right.svg', 'Later']]) {
        if (!t.earlier && !t.later) break;
        const b = ui.add(ui.el(`BEAST_round ZBM_small${on ? '' : ' BEAST_disabled'}`), ui.icon(src));
        head.appendChild(ui.addTip(ui.onClick(b, on ? () => o.shift(by) : null), tip));
    }
    head.appendChild(ui.el('ZBM_grow'));
    if (named) {
        const key = ui.el('ZBM_key BEAST_soft');
        for (const [kind, n, words] of KEY) ui.add(key, ui.add(ui.el('ZBM_keyItem'), ui.el(`ZBM_mark ZBM_mark_${kind}`, n || null), ui.el('', words)));
        ui.add(key, ui.add(ui.el('ZBM_keyItem'), ui.el('ZBM_wait'), ui.el('', 'breeding season')));
        head.appendChild(key);
    }
    const body = ui.el('ZBM_timeBody');
    const axis = ui.el(`ZBM_axis${named ? ' ZBM_named' : ''}`);
    // a season's room: the pane's width less its names, an eighth of it
    const room = (o.widthRem - (named ? NAME_REM : 0)) / t.axis.length - 0.5;
    for (const a of t.axis) axis.appendChild(ui.text('ZBM_season', a.text, room, { weight: 'bold', size: 0.8889 }));
    const well = named ? ui.scroller('ZBM_lanes', o.keep) : { root: ui.el('ZBM_lanes'), content: null };
    const lanes = well.content || well.root;
    t.lanes.forEach((l, i) => {
        const lane = ui.el(`ZBM_lane${i % 2 ? '' : ' ZBM_odd'}${named && l.marks.some(m => m.key && m.key === o.picked) ? ' ZBM_on' : ''}`);
        if (named) lane.appendChild(ui.onClick(ui.text('ZBM_laneName', l.name, NAME_REM - 0.4, { weight: 'bold' }), () => o.pickSpecies(l.species)));
        const track = ui.add(ui.el('ZBM_track'), ui.el('ZBM_line'));
        if (l.wait) {
            const w = ui.el('ZBM_wait');
            w.style.left = pct(l.wait.at);
            w.style.width = pct(l.wait.to - l.wait.at);
            track.appendChild(ui.addTip(w, l.wait.why));
        }
        if (t.now != null) {
            const now = ui.el('ZBM_now');
            now.style.left = pct(t.now);
            track.appendChild(now);
        }
        for (const m of l.marks) track.appendChild(drawMark(ui, m, o.picked, o.pick));
        lanes.appendChild(ui.add(lane, track));
    });
    if (!t.lanes.length) lanes.appendChild(ui.el('ZBM_none BEAST_soft', 'No species on Auto'));
    return ui.add(pane, head, ui.add(body, axis, well.root));
}
