// Zoo Breeding Master: the pieces its page is made of, in the game's look (spec 3.1; BEAST DESIGN.md): BEAST's shared
// classes (fieldkit.css) where it has them, else the game's own forms as Trade Center Master draws them (its look.js and
// deskparts.js): the on/off toggle, the scrollbar, the search field, tooltips; and a choice from a list. Text is cut to its
// width here, as Gameface draws no "…": widths are in rem, text in em, and how many em a rem holds depends on the
// player's Font Size, so it is measured (emPerRem). No game imports, so Node tests it.
import { fitTextEm, gameSpelling, textEm } from './text.js';

export const RECHECK_MS = Object.freeze([0, 60, 250, 800]);    // when a box measures itself again after a draw
export const WHEEL_PX = 90;
export const THUMB_MIN = 0.2;
export const SEARCH_MS = 250;
const TIP_REM = 28;                                             // zbm.css .ZBM_tip
const SPARE_EM = 0.1;                                           // the font's table is within about 1%

// the scrollbar's thumb as shares of its track (the game's ScrollBar.js: never under a fifth)
export function thumbOf(view, total, top) {
    if (!(view > 0) || !(total > view + 1)) return { show: false, size: 1, at: 0 };
    const size = Math.max(THUMB_MIN, Math.min(1, view / total));
    return { show: true, size, at: Math.max(0, Math.min(1, (top || 0) / (total - view))) * (1 - size) };
}

// env: { document, setTimeout }
export function createUi(env) {
    const doc = env.document;

    function el(cls, text) {
        const e = doc.createElement('div');
        if (cls) e.className = cls;
        if (text != null) e.textContent = gameSpelling(text);
        return e;
    }
    function add(parent, ...children) {
        for (const c of children) if (c) parent.appendChild(c);
        return parent;
    }
    const clear = e => { while (e.firstChild) e.removeChild(e.firstChild); };
    const onClick = (e, fn) => { if (fn) e.addEventListener('click', fn); return e; };

    // src: 'img/icons/X.svg', the game's
    function icon(src, cls = '') {
        const i = el(`BEAST_icon${cls ? ` ${cls}` : ''}`);
        i.style.backgroundImage = `url(/${src})`;
        return i;
    }

    // ----- text cut to its room
    let remPx = 18;
    let emPerRem = 1;       // Font Size 100%; less room than any smaller size, so nothing is cut short of its edge
    // Two boxes, one 10rem wide and one 10em. They stay in the page (host): the game lays a new box out in a later frame,
    // so one measured as it is made reads 0 (S37). While they read 0 the last figures stand
    let probes = null;
    function measure(host) {
        if (!probes) {
            probes = [el('ZBM_probeRem'), el('ZBM_probeEm')];
            add(host, ...probes);
        }
        const [r, m] = probes.map(e => (e.getBoundingClientRect ? e.getBoundingClientRect().width : 0));
        if (r > 0 && m > 0) {
            emPerRem = r / m;
            remPx = r / 10;
        }
        return emPerRem;
    }
    // widthRem: the room; size: the text's own size in em of the page's
    const fit = (text, widthRem, weight = 'regular', size = 1) => fitTextEm(text, (widthRem * emPerRem) / size - SPARE_EM, weight);

    // a text's width in rem
    const widthOf = (text, weight = 'regular', size = 1) => (textEm(text, weight) * size) / emPerRem;

    // ----- tooltips: one, under what the mouse is over; over it in the page's lowest quarter. text: a text, a list of them (a
    // line each), or a function giving either. A long line wraps at TIP_REM. beside: the pane it stands to the left of
    // instead, level with the target, so it covers none of the pane's controls
    let tip = null;
    let tipOf = null;       // what it is of, while it shows
    const hideTip = () => {
        if (tip) tip.classList.remove('ZBM_tipOn');
        tipOf = null;
    };
    const onPage = e => { while (e && e !== doc.body) e = e.parentNode; return !!e; };
    function addTip(target, text, beside = null) {
        target.addEventListener('mouseenter', () => {
            const words = typeof text === 'function' ? text() : text;
            if (!words) return;
            if (!tip) {
                tip = el('ZBM_tip');
                doc.body.appendChild(tip);
                // what it is of was drawn anew under the mouse, and the mouse has left it since: no mouseleave came
                doc.body.addEventListener('mousemove', () => { if (tipOf && !onPage(tipOf)) hideTip(); });
            }
            const lines = Array.isArray(words) ? words : [words];
            clear(tip);
            for (const line of lines) tip.appendChild(el('', line));
            const r = target.getBoundingClientRect ? target.getBoundingClientRect() : null;
            const page = doc.body.getBoundingClientRect ? doc.body.getBoundingClientRect() : null;
            if (r && page) {
                const over = r.bottom > page.top + page.height * 0.75;
                tip.style.top = over ? 'auto' : `${Math.round(beside ? r.top : r.bottom + 4)}px`;
                tip.style.bottom = over ? `${Math.round(page.bottom - (beside ? r.bottom : r.top - 4))}px` : 'auto';
                tip.style.right = beside ? `${Math.round(page.right - beside.getBoundingClientRect().left + 4)}px` : 'auto';
                // a new tooltip's own box reads 0 (measure, above), so its width comes from its words
                const widthRem = Math.min(TIP_REM, Math.max(...lines.map(line => widthOf(gameSpelling(line)))) + 1.2);
                tip.style.left = beside ? 'auto' : `${Math.round(Math.max(page.left, Math.min(r.left, page.right - widthRem * remPx)))}px`;
            }
            tip.classList.add('ZBM_tipOn');
            tipOf = target;
        });
        target.addEventListener('mouseleave', hideTip);
        target.addEventListener('mousedown', hideTip);
        return target;
    }
    // a text in an element, cut to widthRem; the whole text in a tooltip when it is cut, or tipText when given
    function text(cls, words, widthRem, { weight = 'regular', size = 1, tipText = null } = {}) {
        const full = words == null ? '' : gameSpelling(words);
        const shown = fit(full, widthRem, weight, size);
        const e = el(cls, shown);
        if (tipText || shown !== full) addTip(e, tipText || full);
        return e;
    }

    // ----- controls
    // kind: '' (the game's green), 'secondary', 'negative'
    function button(label, { kind = 'secondary', disabled = false, cls = '', onClick: fn = null, tipText = null } = {}) {
        const b = el(`BEAST_button${kind ? ` BEAST_${kind}` : ''}${disabled ? ' BEAST_disabled' : ''}${cls ? ` ${cls}` : ''}`, label);
        if (tipText) addTip(b, tipText);
        return onClick(b, disabled ? null : fn);
    }
    // a choice of a few (the game's MultiToggle): choices [{ id, label, tip }]. beside: where their tooltips stand (addTip)
    function toggle(choices, value, pick, beside = null) {
        const t = el('BEAST_toggle ZBM_toggle');
        for (const c of choices) {
            const option = onClick(el(`BEAST_option${c.id === value ? ' BEAST_on' : ''}`, c.label), c.id === value ? null : () => pick(c.id));
            t.appendChild(c.tip ? addTip(option, c.tip, beside) : option);
        }
        return t;
    }
    // the game's on/off toggle (ToggleButton.css), its label before it
    function onOff(label, on, flip) {
        const row = el(`ZBM_switch${on ? ' ZBM_on' : ''}`);
        const box = el('ZBM_switchBox');
        add(box, el('ZBM_switchFrame'), el('ZBM_switchThumb'));
        add(row, el('ZBM_switchLabel BEAST_strong', label), box);
        return onClick(row, flip);
    }

    // ----- a choice from a list: a pill with the value and an arrow; a click opens the list under it (over it when there
    // is no room below), a click on a row picks it, a click anywhere else closes it. many: the rows are ticked, and the
    // list stays open. rows: [{ id, label, on, off (greyed, with why), tip }] or a function giving them. host: the page's root;
    // beside: where the rows' tooltips stand (addTip)
    let open = null;        // { list, shade }
    function closeList() {
        if (!open) return;
        for (const e of [open.list, open.shade]) if (e.parentNode) e.parentNode.removeChild(e);
        open = null;
    }
    function dropdown({ host, value, widthRem, rows, pick, many = false, cls = '', beside = null }) {
        const box = el(`ZBM_drop${cls ? ` ${cls}` : ''}`);
        add(box, el('ZBM_dropText', fit(value, widthRem - 2, 'bold', 0.8889)), icon('img/icons/Icon_Arrow_Down.svg', 'ZBM_dropArrow'));
        onClick(box, () => {
            const was = open && open.box === box;
            closeList();
            if (was) return;
            const shade = onClick(el('ZBM_shade'), closeList);
            const list = el('ZBM_list');
            open = { box, list, shade };
            let heightRem = 0, width = `${widthRem}rem`;
            const draw = () => {
                clear(list);
                const all = typeof rows === 'function' ? rows() : rows;
                const well = scroller('', { get: () => list.top || 0, set: t => { list.top = t; } });
                for (const r of all) {
                    const row = el(`ZBM_listRow${r.on ? ' ZBM_on' : ''}${r.off ? ' BEAST_disabled' : ''}`);
                    if (many) row.appendChild(el(`ZBM_tick${r.on ? ' ZBM_on' : ''}`));
                    row.appendChild(el('', fit(r.label, widthRem - (many ? 3 : 1.6), r.on ? 'bold' : 'regular')));
                    if (r.off || r.tip) addTip(row, r.off || r.tip, beside);
                    if (!r.off) onClick(row, () => {
                        pick(r.id);
                        if (many && open) draw();
                        else closeList();
                    });
                    well.content.appendChild(row);
                }
                heightRem = Math.min(12, all.length) * 1.7777777778 + 0.7777777778;
                list.style.width = width;
                list.style.height = `${heightRem}rem`;
                list.appendChild(well.root);
            };
            draw();
            add(host, shade, list);
            const at = box.getBoundingClientRect ? box.getBoundingClientRect() : null;
            const page = host.getBoundingClientRect ? host.getBoundingClientRect() : null;
            // the list's own size from its rem, not its box: a new box reads 0 (measure, above)
            if (at && page) {
                const h = heightRem * remPx;
                const below = at.bottom - page.top + 2;
                // as wide as the control, which is narrower than widthRem while its panel scrolls
                const wide = at.width || widthRem * remPx;
                list.style.width = width = `${Math.round(wide)}px`;
                list.style.left = `${Math.round(at.right - page.left - wide)}px`;
                list.style.top = `${Math.round(below + h > page.height ? Math.max(0, at.top - page.top - h - 2) : below)}px`;
            }
        });
        return box;
    }

    // ----- a box that scrolls by the wheel, the game's scrollbar at its right edge while its content is taller.
    // keep: { get(), set(top) }, its place for the next draw. -> { root, content, update }
    function scroller(cls, keep) {
        const root = el(`ZBM_scroll ${cls}`);
        const view = el('ZBM_view'), content = el('ZBM_content');
        const bar = el('ZBM_bar'), thumb = el('ZBM_thumb');
        add(root, add(view, content), add(bar, thumb));
        const height = () => (view.getBoundingClientRect ? view.getBoundingClientRect().height : 0);
        function update() {
            const t = thumbOf(height(), view.scrollHeight || 0, view.scrollTop || 0);
            bar.classList[t.show ? 'add' : 'remove']('ZBM_barOn');
            root.classList[t.show ? 'add' : 'remove']('ZBM_scrolls');
            thumb.style.top = `${(t.at * 100).toFixed(2)}%`;
            thumb.style.height = `${(t.size * 100).toFixed(2)}%`;
        }
        view.addEventListener('wheel', e => {
            e.preventDefault();
            e.stopPropagation();
            hideTip();
            const max = Math.max(0, (view.scrollHeight || 0) - height());
            view.scrollTop = Math.max(0, Math.min(max, (view.scrollTop || 0) + (e.deltaY > 0 ? WHEEL_PX : -WHEEL_PX)));
            keep.set(view.scrollTop);
            update();
        });
        // the game lays a new box out a little later: at once it can read 0 high
        const recheck = () => {
            view.scrollTop = keep.get();
            update();
        };
        for (const ms of RECHECK_MS) env.setTimeout(recheck, ms);
        return { root, content, update };
    }

    // the game's search field (InputField.css): get() and set(text) hold its text; set runs SEARCH_MS after the last key.
    // Enter and Esc take the caret out and keep the text, as the game's do (InputFieldBase.js onWindowKeyDown); the page's
    // own Esc doesn't come while the caret is in (S37)
    function search(prompt, get, set) {
        const root = el('ZBM_search');
        const input = doc.createElement('input');
        input.className = 'ZBM_searchInput';
        input.type = 'text';
        input.value = get();
        input.maxLength = 40;
        const wipe = el('ZBM_searchClear');
        add(root, el('ZBM_searchFill'), el('ZBM_searchFrame'), el('ZBM_searchIcon'), el('ZBM_searchPrompt', prompt), input, wipe);
        const mark = () => root.classList[input.value ? 'add' : 'remove']('ZBM_hasText');
        let seq = 0;
        const apply = () => {
            seq += 1;
            mark();
            if (input.value !== get()) set(input.value);
        };
        input.addEventListener('input', () => {
            mark();
            seq += 1;
            const mine = seq;
            env.setTimeout(() => { if (mine === seq) apply(); }, SEARCH_MS);
        });
        input.addEventListener('keydown', e => {
            const enter = e.key === 'Enter' || e.keyCode === 13;
            if (!enter && e.key !== 'Escape' && e.keyCode !== 27) return;
            e.stopPropagation();
            if (enter) apply();
            input.blur();
        });
        input.addEventListener('focus', () => root.classList.add('ZBM_focused'));
        input.addEventListener('blur', () => root.classList.remove('ZBM_focused'));
        onClick(wipe, () => {
            input.value = '';
            apply();
        });
        mark();
        return root;
    }

    return { el, add, clear, onClick, icon, measure, remPx: () => remPx, emPerRem: () => emPerRem, fit, widthOf, addTip, hideTip, text, button, toggle, onOff, dropdown, closeList, listOpen: () => !!open, scroller, search };
}
