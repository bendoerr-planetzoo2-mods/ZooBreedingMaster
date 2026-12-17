// Zoo Breeding Master: the programme panel on the page's right, with the storage's room above it (spec 3.4): all species (what runs, what's next, what
// waits, which breeders have no unrelated partner, what is in storage), one species (Auto, its settings up front, its
// herd), and its other settings (7.3, 7.4). No game imports, so Node tests it.
import { ADVANCED, MORE, UP_FRONT } from './settings.js';
import { portraitOf } from './specieslist.js';

const PANEL_REM = 22;
const ROOM_REM = PANEL_REM - 1.2;
const DROP_REM = 9;

// how much of the storage is used, above the panel: built once, as it changes while a button is held (spec 3.4).
// show(zoo): the planner's last answer about the zoo { mode, tcCount, tcMax }, or null
export function createRoom(ui) {
    const name = ui.el('BEAST_strong', 'Storage'), fill = ui.el('ZBM_roomFill'), value = ui.el('BEAST_strong', '–');
    let franchise = true;
    const root = ui.addTip(ui.add(ui.el('ZBM_room'), name, ui.add(ui.el('ZBM_roomTrack'), fill), value),
        () => `${franchise ? 'Animals in storage, from all your zoos' : 'Animals at the trade center'}. When it is full, no run can send one away`);
    return {
        root,
        show(zoo) {
            const { tcCount: n, tcMax: most } = zoo || {};
            if (zoo) franchise = zoo.mode === 'franchise';
            name.textContent = franchise ? 'Storage' : 'Trade center';
            if (typeof n !== 'number' || typeof most !== 'number') return;
            // 0: a zoo with no trade center
            value.textContent = most > 0 ? `${n}/${most}` : '–';
            fill.style.width = `${most > 0 ? Math.min(100, n / most * 100).toFixed(1) : 0}%`;
            root.classList[most > 0 && n >= most ? 'add' : 'remove']('ZBM_roomFull');
        },
    };
}

const heading = (ui, words) => ui.el('ZBM_section BEAST_label BEAST_soft', words);
function fact(ui, label, value, onClick = null) {
    const v = value == null ? '–' : String(value);
    return ui.onClick(ui.add(ui.el(`ZBM_fact${onClick ? ' ZBM_link' : ''}`), ui.text('ZBM_factName', label, ROOM_REM - 8), ui.el('BEAST_strong', v)), onClick);
}

// o: { running: { species, name, moved, of (neither: its plan is being made) } | null, next: [{ species, name, when }], waiting: [{ species, name, why }],
// partners: [{ species, name, count }], stored: { adults, species } | null, pick(species), bring (a click, or null) }
export function drawAllPanel(ui, o) {
    const pane = ui.el('BEAST_pane ZBM_panel');
    const well = ui.scroller('ZBM_panelWell', o.keep);
    const list = well.content;
    ui.add(list, ui.el('BEAST_title', 'All species'));
    ui.add(list, heading(ui, 'Running'));
    if (o.running) {
        const art = ui.el('ZBM_portrait');
        art.style.backgroundImage = `url(/${portraitOf(o.running.species)})`;
        ui.add(list, ui.onClick(ui.add(ui.el('ZBM_row ZBM_link'), art, ui.el('BEAST_strong', o.running.name), ui.el('ZBM_grow'), ui.el('BEAST_strong', o.running.of == null ? 'planning' : `${o.running.moved} of ${o.running.of}`)), () => o.pick(o.running.species)));
    } else {
        ui.add(list, ui.el('BEAST_faint', '–'));
    }
    for (const [title, rows, value] of [['Next', o.next, r => r.when], ['Waiting', o.waiting, r => r.why], ['Breeders with no unrelated partner', o.partners, r => r.count]]) {
        if (!rows.length) continue;
        list.appendChild(heading(ui, title));
        for (const r of rows) list.appendChild(fact(ui, r.name, value(r), () => o.pick(r.species)));
    }
    ui.add(pane, well.root, heading(ui, 'In storage'), fact(ui, 'Adults', o.stored ? o.stored.adults : null), fact(ui, 'Species', o.stored ? o.stored.species : null),
        ui.add(ui.el('ZBM_buttons'), ui.button('Bring all from storage', { disabled: !o.bring, onClick: o.bring })));
    return pane;
}

// a setting's control. o: { settings, species, set(key, value), host, model, places() -> [{ id, name, ok, why }], own() -> the ids
// of the habitats the species may go to, ownNames }
export function drawSetting(ui, s, o) {
    const value = s.kind === 'habitats' || s.kind === 'animals' ? null : o.settings.get(o.species, s.key);
    if (s.kind === 'switch') return ui.onOff(s.label, value === true, () => o.set(s.key, !value));
    if (s.kind === 'toggle') return ui.add(ui.el('ZBM_setting'), ui.el('BEAST_label', s.label), ui.toggle(s.choices, value, id => o.set(s.key, id)));
    if (s.kind === 'habitats') {
        const box = ui.dropdown({ host: o.host, value: o.ownNames.join(', ') || 'None: pick one', widthRem: ROOM_REM, cls: 'ZBM_dropWide', many: true, pick: id => o.toggleHabitat(id),
            rows: () => { const own = o.own(); return o.places().map(p => ({ id: p.id, label: p.name, on: own.includes(p.id), off: p.ok === false && !own.includes(p.id) ? p.why || 'Not suitable' : null })); } });
        return ui.add(ui.el('ZBM_setting'), ui.el('BEAST_label', s.label), o.ownNames.length > 1 ? ui.addTip(box, o.ownNames) : box);
    }
    const row = ui.add(ui.el('ZBM_inline'), ui.text('BEAST_strong ZBM_inlineName', s.label, ROOM_REM - DROP_REM - 0.4, { weight: 'bold' }));
    const drop = (words, rows, pick, many = false) => ui.add(row, ui.dropdown({ host: o.host, value: words, widthRem: DROP_REM, rows, pick, many }));
    if (s.kind === 'list') {
        return drop(s.choices.find(c => c.id === value).label, s.choices.map(c => ({ id: c.id, label: c.label, on: c.id === value })), id => o.set(s.key, id));
    }
    const pins = () => new Set(o.settings.pins(o.species, o.model).map(a => a.id));
    const n = pins().size;
    return drop(n ? String(n) : 'None', () => o.animals.map(a => ({ id: a.id, label: a.name, on: pins().has(a.id) })), id => o.togglePin(id), true);
}

// o: { species, name, on, next ("Y71 Summer"), run and thin: { label, disabled, onClick }, herd: { adults, young, habitats, trade },
// stored, partners, unsaved, more(), flipAuto(), bring, ... (drawSetting) }
export function drawSpeciesPanel(ui, o) {
    const pane = ui.el('BEAST_pane ZBM_panel');
    const well = ui.scroller('ZBM_panelWell', o.keep);
    const list = well.content;
    const art = ui.el('ZBM_portrait');
    art.style.backgroundImage = `url(/${portraitOf(o.species)})`;
    ui.add(list, ui.add(ui.el('ZBM_row ZBM_panelHead'), art, ui.text('BEAST_title', o.name, ROOM_REM - 2.6, { weight: 'bold', size: 1.1111 })), ui.onOff('Auto', o.on, o.flipAuto));
    if (o.on) list.appendChild(fact(ui, 'Next run', o.next));
    ui.add(list, ui.add(ui.el('ZBM_buttons'), ui.button(o.run.label, { kind: '', disabled: o.run.disabled, onClick: o.run.onClick })));
    for (const s of UP_FRONT) list.appendChild(drawSetting(ui, s, o));
    list.appendChild(heading(ui, 'Herd'));
    const facts = [['Adults', o.herd.adults], ['Growing up', o.herd.young], ['Habitats', o.herd.habitats], ['In the trade centre', o.herd.trade], ['In storage', o.stored], ['No unrelated partner', o.partners]];
    for (const [label, value] of facts) list.appendChild(fact(ui, label, value));
    const buttons = ui.el('ZBM_buttons');
    if (o.stored) buttons.appendChild(ui.button(`Bring ${o.stored} from storage`, { disabled: !o.bring, onClick: o.bring }));
    ui.add(buttons, ui.button(o.thin.label, { disabled: o.thin.disabled, onClick: o.thin.onClick }), ui.button('More settings', { onClick: o.more }));
    return ui.add(pane, well.root, buttons);
}

// More settings, then Advanced under its own heading, which folds
export function drawMorePanel(ui, o) {
    const pane = ui.el('BEAST_pane ZBM_panel');
    const back = ui.onClick(ui.addTip(ui.add(ui.el('BEAST_round ZBM_small'), ui.icon('img/icons/Icon_Arrow_Left.svg')), o.name), o.back);
    const well = ui.scroller('ZBM_panelWell', o.keep);
    const list = well.content;
    ui.add(pane, ui.add(ui.el('ZBM_row ZBM_panelHead'), back, ui.el('BEAST_title', 'More settings')), ui.el('BEAST_soft ZBM_panelSub', o.name));
    for (const s of MORE) list.appendChild(drawSetting(ui, s, o));
    list.appendChild(ui.el('BEAST_divider'));
    list.appendChild(ui.onClick(ui.add(ui.el('ZBM_row ZBM_link ZBM_foldHead'), ui.icon(o.advanced ? 'img/icons/Icon_Arrow_Down.svg' : 'img/icons/Icon_Arrow_Right.svg', 'ZBM_caret'), ui.el('BEAST_title', 'Advanced')), o.flipAdvanced));
    if (o.advanced) for (const s of ADVANCED) list.appendChild(drawSetting(ui, s, o));
    return ui.add(pane, well.root);
}
