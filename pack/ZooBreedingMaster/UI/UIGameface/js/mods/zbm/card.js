// Zoo Breeding Master: a run's card (spec 5): its date, kind and state, the four figures before and after, every move
// with its reason, the held animals; and a species' earlier runs as rows (6.5). No game imports, so Node tests it.
import { Sex } from './kincore.js';
import { figureTexts, parkDateText, topTexts } from './run.js';
import { capital, KIND_WORDS, movedOf, stateOf } from './words.js';
import { portraitOf } from './specieslist.js';
import { heldWhyOf, whyOf } from './why.js';
import { FIGURE_TIPS, MOVE_TIPS } from './tips.js';

const ARROW = 'img/icons/Icon_Arrow_Right.svg', TREND = 'img/icons/Icon_Trend_Arrow.svg';
const SEX_ICONS = { [Sex.Male]: ['img/icons/IconMale.svg', 'ZBM_male', 'Male'], [Sex.Female]: ['img/icons/IconFemale.svg', 'ZBM_female', 'Female'] };
// a move's state's icon
const STATE_ICONS = { moved: ['img/icons/Icon_Tick.svg', 'ZBM_good'], failed: ['img/icons/Icon_Close.svg', 'ZBM_bad'], moving: ['img/icons/IconMove.svg', 'ZBM_good'] };

// the arrow between a figure before and after (spec 5.2): the way it went, good or worse; plain when the same, or when
// neither way is better (good: 'up', 'down' or null)
export function trendOf(before, after, good) {
    const n = t => (/\d/.test(String(t)) ? parseInt(String(t).replace(/[^\d]/g, ''), 10) : null);
    const b = n(before), a = n(after);
    if (!good || b == null || a == null || a === b) return { way: '', tone: '' };
    const way = a > b ? 'up' : 'down';
    return { way, tone: way === good ? 'good' : 'warn' };
}

function change(ui, before, after, good, t = trendOf(before, after, good)) {
    return ui.add(ui.el('ZBM_change'), ui.el('', before), ui.icon(t.way ? TREND : ARROW, `ZBM_arrow${t.way ? ` ZBM_${t.way} ZBM_${t.tone}` : ''}`), ui.el('', after));
}

// the four figures: [label, short label, before, after, good, small text after]
export function figuresOf(run) {
    const b = figureTexts(run.before), a = figureTexts(run.after);
    return [
        ['Average young', 'Average young', b.offspring, a.offspring, 'up', ''],
        ['Best young possible', 'Best young', b.top, a.top, 'up', a.chance],
        ['Close-kin pairs', 'Close kin', b.kinPairs, a.kinPairs, 'down', ''],
        ['Breeding pairs', 'Pairs', b.pairs, a.pairs, null, ''],
    ];
}

// the best young in an earlier run's row: its "1 in N" when it is 100%, as in the moves' rows. -> [before, after, trend]: the
// better way is up, from 94% to 1 in 64 as from 1 in 64 to 1 in 16
export function bestOf(run) {
    const worth = f => (!f || f.top == null ? null : f.chance > 0 ? 1 + f.chance : f.top);
    const text = f => { const t = topTexts(f && f.top, f && f.chance); return t.chance || t.text; };
    const [b, a] = [run.before, run.after].map(worth), texts = [text(run.before), text(run.after)];
    const same = b == null || a == null || texts[0] === texts[1];
    return texts.concat(same ? { way: '', tone: '' } : a > b ? { way: 'up', tone: 'good' } : { way: 'down', tone: 'warn' });
}

const cell = (ui, cls, child) => ui.add(ui.el(`BEAST_cell ZBM_c_${cls}`), child);
const dash = ui => ui.el('BEAST_faint', '–');

// the table's columns: [class, heading, width in rem (null: the rest)]
const COLUMNS = [['state', '', 1.8], ['sex', '', 2], ['animal', 'Animal', 11.2], ['from', 'From', 8.2], ['to', 'To', 7.8], ['why', 'Why', null], ['average', 'Average', 4.4], ['best', 'Best young', 6]];
const FIXED_REM = COLUMNS.reduce((n, c) => n + (c[2] || 0), 0);
const PAD_REM = 0.5555555556;

function sexIcon(ui, sex) {
    const s = SEX_ICONS[sex];
    return s ? ui.addTip(ui.icon(s[0], s[1]), s[2]) : null;
}

// a move's row. next: this move is the one now
function moveRow(ui, run, m, whyRem, next) {
    const state = next ? STATE_ICONS.moving : STATE_ICONS[m.state];
    const row = ui.el(`BEAST_row ZBM_tableRow ZBM_move${next ? ' ZBM_now' : ''}${m.state === 'stopped' || m.state === 'skipped' || m.state === 'failed' ? ' ZBM_unmade' : ''}`);
    const top = topTexts(m.top, m.chance);
    const why = whyOf(run, m);
    ui.add(row,
        cell(ui, 'state', state ? ui.icon(state[0], state[1]) : null),
        cell(ui, 'sex', sexIcon(ui, m.sex)),
        cell(ui, 'animal', ui.text('BEAST_strong', m.name, 11.2 - PAD_REM, { weight: 'bold' })),
        cell(ui, 'from', ui.text('BEAST_soft', m.from, 8.2 - PAD_REM)),
        cell(ui, 'to', ui.text('BEAST_strong', m.to, 7.8 - PAD_REM, { weight: 'bold' })),
        cell(ui, 'why', ui.text('', why.row, whyRem, { tipText: why.full })),
        cell(ui, 'average', m.offspring == null ? dash(ui) : ui.el('', `${Math.round(m.offspring * 100)}%`)),
        cell(ui, 'best', m.top == null ? dash(ui) : ui.el('BEAST_strong', top.chance || top.text)));
    return row;
}

function heldRow(ui, h, whyRem) {
    const why = heldWhyOf(h);
    return ui.add(ui.el('BEAST_row ZBM_tableRow ZBM_move ZBM_held'),
        cell(ui, 'state', null), cell(ui, 'sex', sexIcon(ui, h.sex)),
        cell(ui, 'animal', ui.text('BEAST_strong', h.name, 11.2 - PAD_REM, { weight: 'bold' })),
        cell(ui, 'from', ui.text('', h.at, 8.2 - PAD_REM)), cell(ui, 'to', ui.el('', 'stays')),
        cell(ui, 'why', ui.text('', why.row, whyRem, { tipText: why.full })), cell(ui, 'average', null), cell(ui, 'best', null));
}

// a line under the card's head: what the player should know of the plan
const notice = (ui, words, widthRem) => ui.add(ui.el('ZBM_row ZBM_notice'), ui.icon('img/icons/IconWarning.svg', 'ZBM_warn'), ui.text('', words, widthRem - 1.6));

// o: { seasons, now (ms), plan ({ stale, after, estimates }), waits (words.js stateOf), name (the species', shown with its picture; null: its own view), fill (takes the height left),
// rows (else: at most this many rows tall), keep (the table's scroll), widthRem, buttons: [elements], onFold (the date
// folds the card away) }
export function drawCard(ui, run, o) {
    const card = ui.el(`BEAST_pane ZBM_card${o.fill ? ' ZBM_fill' : ''}`);
    const head = ui.el('ZBM_row ZBM_cardHead');
    const date = parkDateText(run.at, o.seasons), kind = KIND_WORDS[run.kind] || '';
    if (o.name) {
        const art = ui.el('ZBM_portrait');
        art.style.backgroundImage = `url(/${portraitOf(run.species)})`;
        ui.add(head, art, ui.el('BEAST_title', o.name), ui.el('BEAST_soft', [date, kind].filter(Boolean).join(' · ')));
    } else {
        if (o.onFold) head.appendChild(ui.icon('img/icons/Icon_Arrow_Down.svg', 'ZBM_caret'));
        ui.add(head, ui.el('BEAST_title', date || kind), date ? ui.el('BEAST_soft', kind) : null);
        if (o.onFold) ui.onClick(head, o.onFold);
    }
    const s = stateOf(run, o.now, o);
    head.appendChild(ui.el(`ZBM_chip${s.tone ? ` ZBM_chip_${s.tone}` : ''}`, s.text));
    head.appendChild(ui.el('ZBM_grow'));
    for (const b of o.buttons || []) head.appendChild(b);
    card.appendChild(head);
    if (o.plan) for (const t of [o.plan.stale].concat(o.plan.estimates || [])) if (t) card.appendChild(notice(ui, t, o.widthRem));
    if (run.ended === 'nothing') {
        if (run.why) card.appendChild(ui.el('ZBM_note BEAST_soft', capital(run.why)));
        return card;
    }
    if (run.before || run.after) {
        const figures = ui.el('ZBM_row ZBM_figures');
        for (const [label, , before, after, good, small] of figuresOf(run)) {
            const value = change(ui, before, after, good);
            if (small) value.appendChild(ui.el('ZBM_small1', small));
            ui.add(figures, ui.addTip(ui.add(ui.el('ZBM_figure'), ui.el('ZBM_figureName BEAST_soft', label), value), FIGURE_TIPS[label]));
        }
        card.appendChild(figures);
    }
    if (run.moves && (run.moves.length || (run.held || []).length)) {
        const head2 = ui.el('BEAST_tableHead ZBM_tableHead');
        for (const [cls, label] of COLUMNS) {
            const e = ui.el(`BEAST_cell BEAST_label ZBM_c_${cls}`, label);
            head2.appendChild(MOVE_TIPS[cls] ? ui.addTip(e, MOVE_TIPS[cls]) : e);
        }
        const whyRem = o.widthRem - FIXED_REM - 2.45;     // less the well's, the row's and the cell's own edges
        const live = !run.ended && !o.waits && (run.going || run.moves.some(m => m.state !== 'planned'));
        const next = live ? run.moves.find(m => m.state === 'planned') : null;
        const well = ui.scroller('ZBM_well', o.keep);
        for (const m of run.moves) well.content.appendChild(moveRow(ui, run, m, whyRem, m === next));
        for (const h of run.held || []) well.content.appendChild(heldRow(ui, h, whyRem));
        if (!o.fill) well.root.classList.add('ZBM_short');
        if (!o.fill) well.root.style.height = `${Math.min(o.rows || ROWS_LEAST, rowsOf(run)) * ROW_REM + 0.5555555556}rem`;
        ui.add(card, head2, well.root);
    } else if (run.notes && run.notes.length) {
        card.appendChild(ui.el('ZBM_note BEAST_soft', run.notes[0]));
    }
    return card;
}

// how tall things are (zbm.css, fieldkit.css), so a species' card and its earlier runs share the height between them
const ROW_REM = 1.9 + 0.1111111111;
const CARD_REM = 1.1111111111 + 2.2222222222 + 3.3 + 1.6666666667 + 0.5555555556 + 0.5555555556;
const HISTORY_REM = 1.1111111111 + 1.6666666667 + 0.5555555556;
const ROWS_LEAST = 5, HISTORY_MOST = 6;
export const rowsOf = run => (run.moves || []).length + (run.held || []).length;
// the rows a card may show over a history of `earlier` runs in heightRem: what HISTORY_MOST of them leave, at least
// ROWS_LEAST
export function cardRows(heightRem, earlier) {
    return Math.max(ROWS_LEAST, Math.floor((heightRem - CARD_REM - HISTORY_REM - Math.min(HISTORY_MOST, earlier) * ROW_REM) / ROW_REM));
}

// the last run as one line, under a plan to review (its card takes the height)
export function drawLast(ui, run, o) {
    const line = ui.el('BEAST_pane ZBM_last');
    const state = stateOf(run, o.now).text.replace('took ', '');
    return ui.add(line, ui.el('BEAST_strong', parkDateText(run.at, o.seasons)), ui.el('BEAST_soft', [KIND_WORDS[run.kind], state].filter(Boolean).join(' · ')));
}

// a species' earlier runs, newest first (spec 6.5). o: { seasons, now, keep, pick(run), widthRem }
export function drawHistory(ui, runs, o) {
    const pane = ui.el('BEAST_pane ZBM_card ZBM_fill');
    const head = ui.el('BEAST_tableHead ZBM_tableHead');
    const labels = [['open', ''], ['date', 'Earlier runs'], ['kind', ''], ['state', ''], ['figure', 'Average young', 'Average young'], ['best', 'Best young', 'Best young possible'], ['count', 'Close kin', 'Close-kin pairs'], ['count', 'Pairs', 'Breeding pairs']];
    for (const [cls, label, figure] of labels) {
        const e = ui.el(`BEAST_cell BEAST_label ZBM_h_${cls}`, label);
        head.appendChild(figure ? ui.addTip(e, FIGURE_TIPS[figure]) : e);
    }
    const well = ui.scroller('ZBM_well', o.keep);
    const h = (cls, child) => ui.add(ui.el(`BEAST_cell ZBM_h_${cls}`), child);
    for (const run of runs) {
        const { moved } = movedOf(run);
        const quiet = run.ended === 'nothing' || (run.ended === 'done' && !moved && !run.before);
        const opens = !quiet && !run.bare;
        const row = ui.el(`BEAST_row ZBM_tableRow${quiet ? ' ZBM_quiet' : ''}${opens ? ' ZBM_opens' : ''}`);
        const date = parkDateText(run.at, o.seasons) || '–';
        ui.add(row, h('open', opens ? ui.icon(ARROW, 'ZBM_caret') : null), h('date', ui.el(quiet ? '' : 'BEAST_strong', date)),
            h('kind', ui.el('BEAST_soft', KIND_WORDS[run.kind] || '')), h('state', ui.el('', stateOf(run, o.now).text.replace('took ', '').replace('under a minute', '<1 min'))));
        if (run.before || run.after) {
            const [b, a, trend] = bestOf(run);
            figuresOf(run).forEach(([, , before, after, good], i) => row.appendChild(i === 1 ? h('best', change(ui, b, a, good, trend)) : h(i < 1 ? 'figure' : 'count', change(ui, before, after, good))));
        }
        if (quiet && run.why) ui.addTip(row, capital(run.why));
        well.content.appendChild(ui.onClick(row, opens ? () => o.pick(run) : null));
    }
    return ui.add(pane, head, well.root);
}

// the card while a plan is being made (spec 4.7): "Planning…", how far it is, and Stop. -> { card, chip }
export function planCard(ui, job, o) {
    const chip = ui.el('ZBM_chip ZBM_chip_plan', planCard.words(job));
    const head = ui.add(ui.el('ZBM_row ZBM_cardHead'), ui.el('BEAST_title', parkDateText(o.months, o.seasons)), ui.el('BEAST_soft', KIND_WORDS[job.kind] || ''), chip,
        ui.el('ZBM_grow'), ui.button('Stop', { kind: 'negative', onClick: o.stop }));
    return { card: ui.add(ui.el('BEAST_pane ZBM_card'), head), chip };
}
planCard.words = job => `Planning… ${Math.round(Math.max(0, Math.min(1, job.progress || 0)) * 100)}%`;
