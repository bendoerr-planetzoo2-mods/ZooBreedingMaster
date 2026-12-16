// Zoo Breeding Master: the species on the page's left (spec 3.2): Species Search, All species, then Moving animals, On
// Auto and Manual. A row is the game's Zoopedia list's (AnimalListButton), as Trade Center Master's Market Insights draws
// it: a white pill, the species' picture at its left end, the name bold, its status under it, its animals at the right.
// No game imports, so Node tests it.

// the species' picture by the game's naming: the adult in the usual coat (Trade Center Master's specieslist.js, S36)
export const portraitOf = id => `img/AnimalThumbnails/Textures/thumbnail_${id}_m_normal.png`;
const WORDS_REM = 8.6;              // the row's width less its picture, its ends and the count's margin (zbm.css .ZBM_spInner)

// rows: [{ species, name, status, animals, group: 'running' | 'auto' | 'manual' }]; o: { all: { status, animals },
// chosen (a species, null: All species), pick(species | null), query }
export function groupsOf(rows, query = '') {
    const q = query.trim().toLowerCase();
    const list = rows.filter(r => !q || r.name.toLowerCase().includes(q)).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    return [['Moving animals', 'running'], ['On Auto', 'auto'], ['Manual', 'manual']]
        .map(([title, group]) => ({ title, rows: list.filter(r => r.group === group) })).filter(g => g.rows.length);
}

export function drawSpeciesRow(ui, o) {
    const row = ui.el(`ZBM_sp${o.on ? ' ZBM_on' : ''}${o.live ? ' ZBM_live' : ''}`);
    const portrait = ui.el('ZBM_spPortrait');
    const sticker = ui.add(ui.el('ZBM_spSticker'), ui.el('ZBM_spShape'));
    const art = ui.el(o.species ? 'ZBM_spArt' : 'ZBM_spAll');
    art.style.backgroundImage = `url(/${o.species ? portraitOf(o.species) : 'img/icons/IconAnimals.svg'})`;
    ui.add(portrait, sticker, art);
    const count = String(o.animals);
    const room = WORDS_REM - ui.widthOf(count, 'bold');
    const words = ui.add(ui.el('ZBM_spWords'), ui.text('ZBM_spName', o.name, room, { weight: 'bold' }), ui.text('ZBM_spStatus', o.status, room, { weight: o.live ? 'bold' : 'regular' }));
    ui.add(row, ui.el('ZBM_spPill'), portrait, ui.add(ui.el('ZBM_spInner'), words, ui.el('ZBM_spCount', count)));
    return ui.onClick(row, o.pick);
}

// the well's content
export function drawSpeciesList(ui, content, { all, rows, chosen, pick, query }) {
    ui.clear(content);
    if (!query.trim()) content.appendChild(drawSpeciesRow(ui, { name: 'All species', status: all.status, animals: all.animals, on: chosen == null, pick: () => pick(null) }));
    const groups = groupsOf(rows, query);
    for (const g of groups) {
        content.appendChild(ui.el('ZBM_group', g.title));
        for (const r of g.rows) {
            content.appendChild(drawSpeciesRow(ui, { species: r.species, name: r.name, status: r.status, animals: r.animals, on: chosen === r.species, live: r.group === 'running', pick: () => pick(r.species) }));
        }
    }
    if (!groups.length && query.trim()) content.appendChild(ui.el('ZBM_group', 'No species match'));
}
