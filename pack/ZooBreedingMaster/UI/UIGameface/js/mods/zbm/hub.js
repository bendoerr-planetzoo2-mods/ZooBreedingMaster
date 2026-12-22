// Zoo Breeding Master's script on BEAST's hub page: the visit to Animal Storage that brings animals to the zoo (spec 8.2;
// release 1 plan Z8). ZBM.Fetch (zbm.fetch.lua) opens Storage, knows which animals are wanted and presses the game's Send
// to Zoo; this page tells it which rows there are, once the list is there, and covers Storage with a card meanwhile.
// createVisit takes everything it needs, so Node tests it. And Find a habitat's button in Storage's panel (spec 8.5;
// storagesend.js), through BEAST's component hook.
//
//   Lua -> page  ZBM_Visit(id, "species=n,species=n")   Storage is being opened for these animals
//   page -> Lua  ZBM_VisitRows "id<TAB>slot,slot,..."   every row that could be sent
//   page -> Lua  ZBM_VisitOver "id"                     the list never came: back to the zoo
//   Lua -> page  ZBM_VisitEnd(id)                       sent, or given up: the card goes
//   page -> Lua  ZBM_VisitHello ""                      this page is ready (Lua tells a visit already begun)
import { createSpeciesNamer } from './speciesnamecore.js';
import { PANEL_ROOT, createSendButton } from './storagesend.js';

const NAME = 'ZooBreedingMaster';
// what the game's own Send to Zoo refuses or treats as a group: a shoal, one on its way, one listed on the Market
export const VISIT_FIELDS = Object.freeze(['isShoal', 'isMoving', 'auctionTimerSeconds']);
export const STEADY_MS = 1000;      // the list is read by Lua only when it has not changed for this long (spec 10.3)
export const GIVE_UP_MS = 15000;    // no list by then: back to the zoo
export const ROWS_SHOWN = 6;        // species named on the card; more are one line

const sendable = r => !r.values.isShoal && !r.values.isMoving && !(r.values.auctionTimerSeconds > 0);
const slotOf = r => String(r.context[r.context.length - 1]);

// env: { document, body, engine, subscribe(fields, fn) -> off, rows() -> { rows, complete }, species(id) -> its name,
// setTimeout, clearTimeout, report(status, text) }
export function createVisit(env) {
    let visit = null;       // { id, card, off, steady (timer), give (timer) }

    const el = (cls, text) => {
        const e = env.document.createElement('div');
        e.className = cls;
        if (text != null) e.textContent = String(text);
        return e;
    };
    const add = (to, ...kids) => {
        for (const k of kids) to.appendChild(k);
        return to;
    };

    function draw(what) {
        const list = what.split(',').map(s => s.split('=')).filter(p => p[0]).map(([id, n]) => ({ name: env.species(id), n: Number(n) || 0 }))
            .sort((a, b) => (a.name < b.name ? -1 : 1));
        const shown = list.length > ROWS_SHOWN ? [{ name: `${list.length} species`, n: list.reduce((s, x) => s + x.n, 0) }] : list;
        const icon = el('BEAST_pageIcon');
        icon.style.backgroundImage = 'url(/img/icons/Icon_Heart.svg)';
        const body = add(el('BEAST_pageBody ZBM_visitBody'), el('BEAST_title', 'From storage'));
        for (const x of shown) add(body, add(el('ZBM_fact'), el('ZBM_factName', x.name), el('BEAST_strong', x.n)));
        const cover = add(el('ZBM_visitCover'), el('BEAST_pageScrim'),
            add(el('BEAST_page ZBM_visit'), add(el('BEAST_pageHead'), el('BEAST_pageSplatter'), icon, el('BEAST_pageTitle', 'Zoo Breeding Master')), body));
        for (const ev of ['mousedown', 'click', 'wheel']) {
            cover.addEventListener(ev, e => {
                e.preventDefault();
                e.stopPropagation();
            });
        }
        env.body.appendChild(cover);
        return cover;
    }

    function end() {
        if (!visit) return;
        env.clearTimeout(visit.steady);
        env.clearTimeout(visit.give);
        if (visit.off) visit.off();
        if (visit.card.parentNode) visit.card.parentNode.removeChild(visit.card);
        visit = null;
    }

    // the list is there: told to Lua once it has stood still. An empty one is still coming: BEAST calls a list complete after
    // 3 s without rows, and before this visit it was closed
    function look() {
        const v = visit;
        env.clearTimeout(v.steady);
        v.steady = env.setTimeout(() => {
            env.engine.trigger('ZBM_VisitRows', `${v.id}\t${env.rows().rows.filter(sendable).map(slotOf).join(',')}`);
        }, STEADY_MS);
    }
    const listed = () => env.rows().complete && env.rows().rows.length > 0;

    env.engine.on('ZBM_Visit', (id, what) => {
        end();
        visit = { id: String(id), card: draw(String(what || '')), off: null, steady: null, give: null };
        const v = visit;
        v.give = env.setTimeout(() => {
            env.report('warn', 'Animal Storage showed no list: back to the zoo');
            env.engine.trigger('ZBM_VisitOver', v.id);
            end();
        }, GIVE_UP_MS);
        v.off = env.subscribe(VISIT_FIELDS, () => {
            if (visit !== v) return;
            if (listed()) look();
            else env.clearTimeout(v.steady);
        });
        if (listed()) look();
    });
    env.engine.on('ZBM_VisitEnd', id => {
        if (visit && visit.id === String(id)) end();
    });
    env.engine.trigger('ZBM_VisitHello', '');
    return { visiting: () => !!visit };
}

export async function start() {
    const [{ report }, { subscribe, rows }, Loc] = await Promise.all([import('/js/beast/beast.js'), import('/js/beast/data.js'), import('/js/common/core/Localisation.js')]);
    const tell = (status, text) => report(NAME, status, text);
    createVisit({
        document: globalThis.document, body: globalThis.document.body, engine: globalThis.engine,
        subscribe: (fields, fn) => subscribe('storage', fields, fn, NAME),
        rows: () => rows('storage'),
        species: createSpeciesNamer({ loc: { exists: id => Loc.doesTextSymbolExist(id), translate: s => Loc.translate(s) }, onFail: e => tell('warn', `species names: ${(e && e.message) || e}`) }),
        setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms), clearTimeout: t => globalThis.clearTimeout(t),
        report: tell,
    });
    // Find a habitat: the game's own Button under its Send to Zoo. Without the game's parts, no button; the visit still works
    try {
        const [{ addComponentHook }, preact, { Button }, { stringLiteral }, { currentGamemodeIs }, { GameMode }] = await Promise.all([import('/js/beast/hooks.js'),
            import('/js/common/lib/preact.js'), import('/js/project/components/Button.js'), import('/js/common/util/LocalisationUtil.js'),
            import('/js/project/data/SimulationDataModel.js'), import('/js/project/data/GameTypes.js')]);
        const button = createSendButton({ engine: globalThis.engine, h: preact.h, Button, stringLiteral, franchise: () => currentGamemodeIs(GameMode.Franchise),
            now: () => Date.now(), report: tell });
        addComponentHook({ mod: NAME, id: 'findHabitat', root: PANEL_ROOT, after: button.after });
    }
    catch (e) {
        tell('error', `"Find a habitat" is off: ${(e && e.message) || e}`);
    }
}
