// Zoo Breeding Master: "Find a habitat" (spec 8.5): Animal Storage -> the zoo -> a habitat for each animal. PZ2QoL's
// storagesend.js at d9e56bf, its button and its run, on ZBM's Lua: zbm.fetch.lua hands the animals over, zbm.facts.lua's
// place ask gives one animal's facts, zbm.moves.lua makes one move. The pure parts are storagesendcore.js, PZ2QoL's as it
// is. No game imports here, so Node tests it (tests/storagesend_page.test.mjs).
//
// Hub page (Animal Storage): a button under the game's own Send to Zoo, for the current selection (select all too). One
// click:
//   1. tells Lua how many animals are coming (ZBM_SendArm "n");
//   2. presses the game's own Send to Zoo for the selection (the panel's own handler, so exactly the game's action: one
//      Send to Zoo, then the game goes back to the zoo).
// The button goes in through BEAST's component hook on the panel (its root class AnimalStorageInfoPanel_root): the first
// time the hook sees the panel, its actions (onGetActionsContent) are wrapped as PZ2QoL wrapped them, so the button is the
// game's own Button, drawn by the game's preact right under Send to Zoo. The game's own Send to Zoo or Return to Zoo
// pressed without it: the arm is dropped (ZBM_SendDisarm), so it never takes those animals.
//
// Zoo page: Lua hands the animals over (ZBM_SendArrived(seq, ids)), and they are placed ONE at a time (runPlacement): the
// game's facts for one animal, the best habitat it allows, the game's own Move for that one animal, the game's
// confirmation, BEAST's pause between actions, next. Failures are skipped and the run carries on; only Stop ends it.
// A card at the top of the screen shows it, as PZ2QoL's did: progress and Stop, then the summary.
import { blockedReason, parseIdList, runPlacement, sendButtonLabel, summarize, summaryText } from './storagesendcore.js';

export const PANEL_ROOT = 'AnimalStorageInfoPanel_root';
export const SEND_LABEL = '[AnimalExchange_SendToZoo]';
export const ICON = 'img/icons/IconHabitatPin.svg';
export const TOOLTIP = 'Sends the selection to the zoo, then puts each animal in the best habitat the game allows for it, one at a time.';
export const OWN_SEND_MS = 1000;    // the game's Send to Zoo this soon after the button's press is the button's
export const AGAIN_MS = 5000;       // a move the zoo wasn't ready for is asked again after this (runner.js AGAIN_MS)
export const TRIES = 120;           // and given up after this many in a row, but while the zoo is paused (runner.js TRIES)
const WRAPPED = '__zbmFindHabitat';
const MAX_FAILURES = 3;

// ------------------------------------------------------------- hub: the button

// a node of the game's vnode tree for which pred holds, within depth: its children and vnode-valued attributes (PZ2QoL's
// kinhooks.js findVNode)
export function findVNode(v, pred, depth = 12) {
    if (!v || typeof v !== 'object' || depth < 0) return null;
    if (pred(v)) return v;
    const kids = [];
    const walk = c => {
        if (Array.isArray(c)) c.forEach(walk);
        else if (c && typeof c === 'object' && 'nodeName' in c) kids.push(c);
    };
    walk(v.children);
    for (const c of kids) {
        const hit = findVNode(c, pred, depth - 1);
        if (hit) return hit;
    }
    const a = v.attributes;
    if (a) {
        for (const k in a) {
            const x = a[k];
            if (x && typeof x === 'object' && 'nodeName' in x) {
                const hit = findVNode(x, pred, depth - 1);
                if (hit) return hit;
            }
        }
    }
    return null;
}

// where the Send to Zoo row sits in the panel's actions: { arr, index }
export function findSendRow(arr, depth = 0) {
    if (!Array.isArray(arr) || depth > 4) return null;
    for (let i = 0; i < arr.length; i++) {
        const item = arr[i];
        if (Array.isArray(item)) {
            const hit = findSendRow(item, depth + 1);
            if (hit) return hit;
        }
        else if (item && typeof item === 'object' && findVNode(item, v => v.attributes && v.attributes.label === SEND_LABEL, 4)) {
            return { arr, index: i };
        }
    }
    return null;
}

// env: { engine, h (the game's preact.h), Button (the game's), stringLiteral (the game's), franchise() (a Franchise hub),
// now(), report(status, text) }
export function createSendButton(env) {
    let ourSendAt = 0;
    const patch = { failures: 0, off: false };

    function startSend(inst, keys) {
        if (!keys.length) return;
        // the count first, so Lua knows these animals before the game sends them
        env.engine.trigger('ZBM_SendArm', String(keys.length));
        ourSendAt = env.now();
        // the game's own Send to Zoo button handler for this selection
        if (inst && typeof inst.onSelectSendToZoo === 'function') inst.onSelectSendToZoo();
        else env.engine.trigger('AnimalStorage_SendToZoo', keys);
    }

    // the row under Send to Zoo: the game's Button, and why it can't be pressed now
    function sendRowVNode(inst, state) {
        const keys = state && Array.isArray(state.selectedAnimalIDs) ? state.selectedAnimalIDs.slice() : [];
        // PZ2QoL took the press as the player's yes in Franchise too (allowOnline, on for good)
        const reason = blockedReason({ count: keys.length, sendAllowed: !state || state.sendToZooAllowed !== false, franchise: !!env.franchise(), allowOnline: true, moving: !!(state && state.isMovingAnAnimal) });
        const button = env.h(env.Button, { modifiers: 'stretch', icon: ICON, label: env.stringLiteral(sendButtonLabel(keys.length)), disabled: !!reason,
            tooltip: env.stringLiteral(reason || TOOLTIP), onSelect: () => startSend(inst, keys) });
        const kids = [button];
        if (reason && keys.length) kids.push(env.h('div', { className: 'ZBM_sendNote' }, reason));
        return env.h('div', { className: 'ZBM_sendRow' }, kids);
    }

    function wrapActions(inst) {
        const original = inst.onGetActionsContent;
        const wrapped = function (state) {
            const out = original.apply(this, arguments);
            if (patch.off) return out;
            try {
                const hit = findSendRow(out);
                if (hit) hit.arr.splice(hit.index + 1, 0, sendRowVNode(inst, state || inst.state));
                patch.failures = 0;
            }
            catch (e) {
                if (++patch.failures >= MAX_FAILURES) {
                    patch.off = true;
                    env.report('error', `"Find a habitat" is off: ${(e && e.message) || e}`);
                }
            }
            return out;
        };
        wrapped[WRAPPED] = true;
        inst.onGetActionsContent = wrapped;
    }

    // the game's own Send to Zoo / Return to Zoo pressed without the button: never let an earlier arm take those animals
    env.engine.on('AnimalStorage_SendToZoo', () => {
        if (env.now() - ourSendAt > OWN_SEND_MS) env.engine.trigger('ZBM_SendDisarm', '');
    });
    env.engine.on('AnimalStorage_ReturnToZoo', () => env.engine.trigger('ZBM_SendDisarm', ''));

    return {
        // BEAST's after(el, component) on the panel's root: the first time, its actions are wrapped and drawn again. Other
        // components on that root element (its decorator, the info panel it draws) have no actions of their own
        after(el, component) {
            if (!component || typeof component.onGetActionsContent !== 'function' || component.onGetActionsContent[WRAPPED]) return;
            wrapActions(component);
            if (typeof component.setState === 'function') component.setState({});
        },
        off: () => patch.off,
    };
}

// ------------------------------------------------------------- zoo: the run

// env: { document, body, engine, ask(kind, ...parts) -> Promise (asks.js), move(todo) -> Promise (moves.js), pauseMs()
// (BEAST's pause between actions), species(id) -> its name, openMain() (ZBM's page), refresh() (a fresh read of the herd),
// setTimeout, clearTimeout, now, report(status, text) }
export function createSendRun(env) {
    let run = null;         // { seq, state, stopping, ids, paused }
    let lastSeq = null;
    let card = null;
    const guids = new Map();    // entity id -> GUID, from its facts, for the move
    const known = new Map();    // entity id -> its last facts
    const confirmed = new Set(); // entity ids whose move zbm.moves.lua confirmed

    const el = (cls, text) => {
        const e = env.document.createElement('div');
        e.className = cls;
        if (text != null) e.textContent = String(text);
        return e;
    };
    const add = (to, ...kids) => {
        for (const k of kids) if (k) to.appendChild(k);
        return to;
    };

    function sleepUnlessStopped(ms) {
        return new Promise(resolve => {
            const end = env.now() + ms;
            const tick = () => {
                if ((run && run.stopping) || env.now() >= end) return resolve();
                env.setTimeout(tick, Math.min(100, Math.max(0, end - env.now())));
            };
            tick();
        });
    }

    function stop() {
        if (run && run.state.running) {
            run.stopping = true;
            render();
        }
    }

    function closeCard() {
        if (card && card.parentNode) card.parentNode.removeChild(card);
        card = null;
        if (run && !run.state.running) run = null;
    }

    function button(label, fn, kind = 'secondary') {
        const b = el(`BEAST_button BEAST_${kind}`, label);
        b.addEventListener('click', () => {
            try {
                fn();
            }
            catch (e) {
                env.report('error', `"${label}" failed: ${(e && e.message) || e}`);
            }
        });
        return b;
    }

    function render() {
        if (!run) return;
        if (!card) {
            card = el('BEAST_page ZBM_sendCard');
            env.body.appendChild(card);
        }
        while (card.firstChild) card.removeChild(card.firstChild);
        const icon = el('BEAST_pageIcon');
        icon.style.backgroundImage = 'url(/img/icons/Icon_Heart.svg)';
        add(card, add(el('BEAST_pageHead'), el('BEAST_pageSplatter'), icon, el('BEAST_pageTitle', 'Find a habitat')));
        const body = add(el('BEAST_pageBody ZBM_sendBody'));
        card.appendChild(body);
        const s = run.state;
        const sum = summarize(s.log, s.total);
        body.appendChild(el('BEAST_soft', `${s.total} animal${s.total === 1 ? '' : 's'} from storage`));
        const fill = el('ZBM_sendFill');
        fill.style.width = `${s.total ? Math.round(((sum.sent + sum.skipped) / s.total) * 100) : 0}%`;
        add(body, add(el('ZBM_sendTrack'), fill));
        add(body, add(el('ZBM_row ZBM_sendCounts'), el('BEAST_strong BEAST_good', `Sent ${sum.sent}`), el('BEAST_strong BEAST_bad', `Skipped ${sum.skipped}`),
            el('ZBM_grow'), el('BEAST_strong', `${sum.sent + sum.skipped} / ${s.total}`)));
        if (s.running) {
            const c = s.current;
            const text = run.stopping ? 'Stopping after this animal…'
                : run.paused ? 'The zoo is paused: the next move waits for it'
                    : c && c.habitat ? `${c.name || 'Animal ' + c.id}${c.species ? ' (' + env.species(c.species) + ')' : ''} → ${c.habitat}, ${c.why}`
                        : `Checking animal ${s.index} of ${s.total}…`;
            body.appendChild(el('BEAST_text ZBM_sendLine', text));
            add(body, add(el('ZBM_row ZBM_sendButtons'), el('ZBM_grow'), run.stopping ? el('BEAST_button BEAST_negative BEAST_disabled', 'Stopping…') : button('Stop', stop, 'negative')));
            return;
        }
        body.appendChild(el('BEAST_text BEAST_strong ZBM_sendLine', `${summaryText(sum)}.`));
        const list = el('ZBM_sendList');
        sum.habitats.slice(0, 5).forEach(x => list.appendChild(el('BEAST_text BEAST_good', `${x.n} → ${x.name}`)));
        sum.reasons.slice(0, 5).forEach(x => list.appendChild(el('BEAST_text BEAST_bad', `${x.n} skipped: ${x.text}`)));
        if (list.firstChild) body.appendChild(list);
        add(body, add(el('ZBM_row ZBM_sendButtons'), el('ZBM_grow'), button('Zoo Breeding Master', env.openMain), button('Close', closeCard)));
    }

    // the game's facts for one animal (zbm.facts.lua place), with the species' name for a skip reason; its GUID kept for
    // the move. zbm.moves.lua answers "moved" only once the game has the animal on its way or there (its taken()), the
    // check moveConfirmed makes: the core's look after such a move is that answer, not a new ask that could wait behind
    // others in the queue past the 12 s
    async function facts(id) {
        const key = String(id);
        if (confirmed.delete(key) && known.has(key)) return Object.assign({}, known.get(key), { moving: true });
        const v = await env.ask('place', key);
        // a step that failed leaves the habitats cut short (asks.js logs why): a skip, as PZ2QoL's missing answer was
        if (v && v.errors) return { id: key, error: 'the game\'s answer was incomplete' };
        if (v && v.species) v.speciesName = env.species(v.species);
        if (v && v.guid) guids.set(key, String(v.guid));
        if (v) known.set(key, v);
        return v;
    }

    // ONE move (zbm.moves.lua): -> { ok, detail }. A zoo that isn't ready for it is asked again, as a run's move: while it
    // is paused for as long as it is (nothing was begun), else up to TRIES times; asked again, an animal already on its
    // way there was moved by the first ask
    async function move(id, habId) {
        let tries = 0;
        for (;;) {
            let r;
            try {
                r = await env.move({ id: String(id), guid: guids.get(String(id)) || '', to: String(habId) });
            }
            catch (e) {
                r = { moved: false, why: `The move failed: ${(e && e.message) || e}` };
            }
            if (tries && !r.moved && ['It is already there', 'Already being moved'].includes(r.why)) r = { moved: true, why: '' };
            if (run) run.paused = !!(r.again && r.paused);
            if (!r.again) {
                if (r.moved === true) confirmed.add(String(id));
                return { ok: r.moved === true, detail: r.why };
            }
            if (!r.paused) tries += 1;
            if (tries >= TRIES) return { ok: false, detail: 'No answer from the game' };
            if (run && run.stopping) return { ok: false, detail: 'Stopped before the move' };
            render();
            await sleepUnlessStopped(AGAIN_MS);
            if (run) run.paused = false;
        }
    }

    async function startRun(seq, csv) {
        const ids = parseIdList(csv);
        if (!ids.length) return;
        if (run && run.state.running) {
            // one run at a time. Hard to reach: another hand-over needs a visit to Animal Storage
            env.report('warn', `Find a habitat: ${ids.length} more animal${ids.length === 1 ? '' : 's'} came during a run and stay at the trade centre`);
            return;
        }
        if (card) closeCard();
        run = { seq, stopping: false, paused: false, ids, state: { running: true, total: ids.length, index: 0, current: null, log: [], finished: false } };
        render();
        env.report('info', `Find a habitat: ${ids.length} animal${ids.length === 1 ? '' : 's'} from storage`);
        const first = await facts(ids[0]);
        const online = !first || first.mode !== 'offline';
        const final = await runPlacement(ids, {
            facts,
            move,
            sleep: sleepUnlessStopped,
            paceMs: () => env.pauseMs(),
            online,
            now: env.now,
            isStopped: () => !!(run && run.stopping),
            onUpdate: st => {
                if (!run) return;
                run.state = st;
                render();
            },
        });
        if (run) {
            run.state = final;
            run.stopping = false;
            run.paused = false;
        }
        render();
        const sum = summarize(final.log, final.total);
        env.report('info', `Find a habitat: ${summaryText(sum)}`);
        // ZBM's page: read the zoo again
        env.refresh();
    }

    env.engine.on('ZBM_SendArrived', (seq, csv) => {
        try {
            env.engine.trigger('ZBM_SendAck', String(seq));
        }
        catch (e) {
            // Lua sends them again on the next hello
        }
        if (seq === lastSeq) return;
        lastSeq = seq;
        startRun(seq, csv).catch(e => env.report('error', `"Find a habitat" run failed: ${(e && e.message) || e}`));
    });
    // a page that starts again picks up animals that arrived meanwhile
    env.engine.trigger('ZBM_SendHello', '');
    return {
        stop,
        running: () => !!(run && run.state.running),
        state: () => (run ? Object.assign({}, run.state, { stopping: run.stopping, paused: run.paused }) : null),
        card: () => card,
    };
}
