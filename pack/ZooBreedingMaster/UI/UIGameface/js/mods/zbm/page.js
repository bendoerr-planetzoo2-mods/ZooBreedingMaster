// Zoo Breeding Master: the main page (spec 3; release 1 plan Z4): the species on the left, the timeline and the runs in
// the middle, the programme panel on the right. This file holds what is chosen and puts the parts together
// (specieslist.js, timeline.js, card.js, panel.js); park.js gives it BEAST's page and data. Each of the three columns is
// drawn again on its own, so typing in the search, or a list left open, survives new data.
// Runs are planned here and moved by runner.js; Auto's runs come with Z6, Thin out now and storage with Z7 and Z8 (actions:
// null until then, and their buttons disabled). No game imports, so Node tests it.
import { createUi, RECHECK_MS } from './ui.js';
import { cardRows, drawCard, drawHistory, drawLast, planCard } from './card.js';
import { drawAllPanel, drawMorePanel, drawSpeciesPanel } from './panel.js';
import { drawSpeciesList } from './specieslist.js';
import { drawTimeline, timelineOf } from './timeline.js';
import { staleWhy } from './plancheck.js';
import { settleRuns } from './runner.js';
import { capital, historyOf, movedOf, runKey, seasonOf } from './words.js';

export const DATE_MS = 10000;       // the park's date is asked again this often while the page shows
export const PROGRESS_MS = 400;
export const PRESS_MS = 1000;       // the longest a press holds back what new data draws
export const SAVE_MS = 1000;        // a change of settings is saved this long after the last one
const STRIP_REM = 6.4;                 // one species' lane and the gap under it
const SIDES_REM = 15 + 22 + 4 * 0.5555555556;

// env: { document, body (the page's), store (zoostore.js), herd, planner, settings() (null before the zoo's data is there),
// names: { species(id), seasons() }, subscribe(fn) -> off (BEAST's park data), runner (runner.js), onRun(fn) (fn on each change
// of a run), now(), setTimeout, clearTimeout, report(status, text), actions: { bring, thin } }
export function createPage(env) {
    const ui = createUi(env);
    const actions = Object.assign({ bring: null, thin: null }, env.actions);
    const S = { chosen: null, picked: null, more: false, advanced: false, back: 0, query: '', folded: false };
    const tops = {};                                // each scrolling box's place, by name
    const keep = name => ({ get: () => tops[name] || 0, set: t => { tops[name] = t; } });
    const plans = new Map();                        // species -> its plan (planner.js plan), until it is moved or discarded
    const whys = new Map();                         // species -> why its last plan gave none
    const stored = new Map();                       // species -> adults in storage
    let shown = false, off = null, timers = new Set(), saving = null, unsaved = false;
    let middleRem = 58, heightRem = 46;

    // ----- the page's frame: built once
    const root = ui.el('ZBM_main');
    const left = ui.el('ZBM_left'), middle = ui.el('ZBM_middle'), right = ui.el('ZBM_right');
    env.body.appendChild(ui.add(root, left, middle, right));
    left.appendChild(ui.search('Species Search', () => S.query, t => {
        S.query = t;
        tops.species = 0;
        drawLeft();
    }));
    const speciesWell = ui.scroller('ZBM_speciesWell', keep('species'));
    left.appendChild(speciesWell.root);

    // the player's Font Size and the page's room; true when a figure changed. At once after the page shows its boxes read 0
    // (the game lays them out in a later frame), so show() measures again at RECHECK_MS
    function measurePage() {
        const figures = () => [ui.emPerRem(), ui.remPx(), middleRem, heightRem].map(n => n.toFixed(3)).join(' ');
        const was = figures();
        ui.measure(root);
        const box = root.getBoundingClientRect ? root.getBoundingClientRect() : { width: 0, height: 0 };
        if (box.width / ui.remPx() > SIDES_REM) middleRem = box.width / ui.remPx() - SIDES_REM;
        if (box.height > 0) heightRem = box.height / ui.remPx() - 1.1111111111;
        return figures() !== was;
    }

    const data = () => env.store.data();
    const runs = () => (data() && Array.isArray(data().runs) ? data().runs : []);
    const months = () => env.planner.months();
    const seasons = () => env.names.seasons();
    const name = sp => env.names.species(sp);
    const row = sp => env.herd.of(sp);
    const ready = () => !!(data() && env.settings() && env.herd.known());
    const isAuto = sp => env.settings().of(sp).on;
    // an Auto species' next run: the one due, never before now
    const nextOf = sp => (months() == null ? null : Math.max(env.settings().of(sp).next || 0, months()));
    const seasonWord = m => seasons()[seasonOf(m)];
    const dateWord = m => `Y${Math.floor(m / 12)} ${seasonWord(m)}`;
    const { runner } = env;
    // the runs moving animals; the first is the one whose moves are being made, the others wait for animals to leave or arrive
    const going = () => runner.going().slice().sort((a, b) => !!runner.waitsFor(a) - !!runner.waitsFor(b));
    const running = () => going()[0] || null;
    const goingOf = sp => going().find(r => r.species === sp) || null;
    const lastRun = sp => { const l = historyOf(runs(), sp); return l.length ? l[0] : null; };
    // breeders with no unrelated partner, from the species' last plan (spec 3.6); null: no plan yet
    function partnersOf(sp) {
        const from = [plans.has(sp) ? plans.get(sp).run : null].concat(historyOf(runs(), sp)).find(r => r && typeof r.idle === 'number');
        return from ? from.idle : null;
    }

    function later(fn, ms) {
        const id = env.setTimeout(() => {
            timers.delete(id);
            fn();
        }, ms);
        timers.add(id);
    }

    // ----- what new data draws, an answer or a finished plan: never while the mouse button is down, as the press would lose
    // the button under it (S37: Run programme did nothing). What the player does draws at once
    let press = null;                               // the timer that ends a press, while the button is down
    const held = new Set();
    function whenFree(fn) {
        if (press === null) fn();
        else held.add(fn);
    }
    function release() {
        if (press === null) return;
        env.clearTimeout(press);
        press = null;
        const fns = Array.from(held);
        held.clear();
        if (shown) for (const fn of fns) fn();
    }
    root.addEventListener('mousedown', () => {
        if (press !== null) env.clearTimeout(press);
        press = env.setTimeout(release, PRESS_MS);
    });
    // after the click that follows the button's release
    root.addEventListener('mouseup', () => env.setTimeout(release, 0));

    // ----- saving: once, a moment after the last change
    function save() {
        if (saving !== null) env.clearTimeout(saving);
        saving = env.setTimeout(() => {
            saving = null;
            env.store.save().then(() => { unsaved = false; }, e => {
                unsaved = true;
                env.report('error', `not saved: ${(e && e.message) || e}`);
            }).then(() => { if (shown) whenFree(drawRight); });
        }, SAVE_MS);
    }

    // ----- the species
    function speciesRows() {
        return env.herd.species().map(s => {
            const live = goingOf(s.species);
            const auto = isAuto(s.species);
            const last = lastRun(s.species);
            let group = 'manual', status = last && last.at != null ? `last ${seasonWord(last.at)}` : 'no runs yet';
            if (live) {
                const { moved, of } = movedOf(live);
                group = 'running';
                status = `moving ${moved} of ${of}`;
            } else if (auto) {
                group = 'auto';
                status = nextOf(s.species) == null ? '' : `next ${seasonWord(nextOf(s.species))}`;
            }
            return { species: s.species, name: name(s.species), status, animals: s.animals, group };
        });
    }
    function drawLeft() {
        if (!ready()) {
            ui.clear(speciesWell.content);
            return;
        }
        const rows = speciesRows();
        drawSpeciesList(ui, speciesWell.content, { rows, query: S.query, chosen: S.chosen, pick: choose,
            all: { status: `${env.settings().auto().length} on Auto`, animals: rows.reduce((n, r) => n + r.animals, 0) } });
        speciesWell.update();
    }
    function choose(sp) {
        if (S.chosen === sp && !S.more) return;
        Object.assign(S, { chosen: sp, picked: null, more: false, back: 0, folded: false });
        for (const k of ['card', 'history', 'panel']) tops[k] = 0;
        ui.closeList();
        ui.hideTip();
        draw();
        // its habitats, for More settings: the planner keeps the answer a minute
        if (sp && ready()) {
            env.planner.askSpecies(sp).then(v => {
                if (v && shown && S.chosen === sp && S.more) whenFree(drawRight);
            });
        }
    }

    // ----- the middle
    function laneOf(sp) {
        return { species: sp, name: name(sp), next: nextOf(sp), wait: null };
    }
    function timeline(species, names) {
        const t = timelineOf({ runs: runs(), lanes: species.map(laneOf), now: months(), back: S.back, seasons: seasons() });
        return drawTimeline(ui, t, { names, picked: shownKey(), widthRem: middleRem - 1.2, keep: keep('lanes'), pick: pickRun, pickSpecies: choose,
            shift: n => {
                S.back = Math.max(0, S.back + n);
                drawMiddle();
            } });
    }
    const byName = list => list.slice().sort((a, b) => (name(a) < name(b) ? -1 : 1));
    // the run whose card shows in All species: the picked one, else the running one, else Auto's latest
    function allRun() {
        const list = runs().filter(r => r.kind === 'auto' || r.kind === 'now');
        return list.find(r => runKey(r) === S.picked) || running() || list[list.length - 1] || null;
    }
    function speciesRun() {
        const list = historyOf(runs(), S.chosen);
        return list.find(r => runKey(r) === S.picked) || list[0] || null;
    }
    const shownKey = () => { const r = S.chosen ? speciesRun() : allRun(); return r ? runKey(r) : null; };
    function pickRun(run) {
        S.picked = runKey(run);
        S.folded = false;
        tops.card = 0;
        ui.hideTip();
        drawMiddle();
    }
    const cardOptions = over => Object.assign({ seasons: seasons(), now: env.now(), keep: keep('card'), widthRem: middleRem - 1.2, buttons: [] }, over);
    const stopButton = run => (run && !run.ended ? [ui.button('Stop', { kind: 'negative', disabled: runner.stopping(run), onClick: e => {
        if (e && e.stopPropagation) e.stopPropagation();       // the card's head, under it, folds the card (S38)
        runner.stop(run);
    } })] : []);

    // what has changed in the zoo since a plan was made, in words, or null (spec 4.8)
    function changedSince(plan) {
        const sp = plan.run.species, model = env.herd.model();
        return staleWhy(plan.uses, model, env.settings().planPrint(sp, model), { species: name, place: plan.place }, runner.sent());
    }
    function discard(sp) {
        runner.drop(plans.get(sp).run);
        plans.delete(sp);
        draw();
    }
    function planAgain(sp) {
        const { run } = plans.get(sp);
        runner.drop(run);
        plans.delete(sp);
        plan(sp, run.kind);
    }
    // the plan's run starts, or waits for the one being made (spec 4.9); checked just before (4.8)
    function moveNow(sp) {
        const plan = plans.get(sp);
        if (!changedSince(plan)) {
            runner.start({ run: plan.run, todo: plan.todo, check: () => changedSince(plan), started() {
                if (plans.get(sp) === plan) plans.delete(sp);
                S.picked = null;
                S.folded = false;
            } });
        }
        draw();
    }
    env.onRun(() => { if (shown && ready()) whenFree(draw); });

    let chip = null;        // the "Planning…" chip, its words changed as the search goes
    function drawMiddle() {
        ui.clear(middle);
        chip = null;
        if (!ready() || months() == null) {
            middle.appendChild(ui.add(ui.el('BEAST_pane ZBM_fill'), ui.el('BEAST_soft', 'Reading the zoo…')));
            return;
        }
        if (!S.chosen) {
            const auto = byName(env.settings().auto().filter(row));
            middle.appendChild(timeline(auto, true));
            const run = allRun();
            middle.appendChild(run ? drawCard(ui, run, cardOptions({ name: name(run.species), fill: true, buttons: stopButton(run), waits: runner.waitsFor(run) }))
                : ui.add(ui.el('BEAST_pane ZBM_card ZBM_fill'), ui.el('BEAST_soft', 'No runs yet')));
            return;
        }
        const sp = S.chosen;
        if (isAuto(sp)) middle.appendChild(timeline([sp], false));
        const job = env.planner.job();
        const plan = plans.get(sp);
        const list = historyOf(runs(), sp);
        if (job && job.species === sp) {
            const c = planCard(ui, job, { seasons: seasons(), months: months(), stop: () => env.planner.stop() });
            chip = c.chip;
            middle.appendChild(c.card);
        } else if (plan) {
            const stale = changedSince(plan);
            const ahead = runner.ahead(plan.run);
            const buttons = [ui.button('Discard', { onClick: () => discard(sp) })];
            if (stale) buttons.push(ui.button('Plan again', { kind: '', disabled: !!job, onClick: () => planAgain(sp) }));
            else if (!ahead) buttons.push(ui.button('Move now', { kind: '', disabled: !plan.todo.length, onClick: () => moveNow(sp) }));
            middle.appendChild(drawCard(ui, plan.run, cardOptions({ fill: true, buttons, plan: { stale, after: ahead && name(ahead), estimates: plan.estimates } })));
            if (list.length) middle.appendChild(drawLast(ui, list[0], { seasons: seasons(), now: env.now() }));
            return;
        } else if (whys.has(sp)) {
            middle.appendChild(ui.add(ui.el('BEAST_pane ZBM_card'), ui.el('BEAST_soft', whys.get(sp))));
        }
        const planning = !!job && job.species === sp;
        const run = planning || S.folded ? null : speciesRun();
        const rest = list.filter(r => r !== run);
        if (run) {
            middle.appendChild(drawCard(ui, run, cardOptions({ fill: !rest.length, rows: cardRows(heightRem - (isAuto(sp) ? STRIP_REM : 0), rest.length), buttons: stopButton(run), waits: runner.waitsFor(run),
                onFold: () => {
                    S.folded = true;
                    drawMiddle();
                } })));
        }
        if (rest.length) middle.appendChild(drawHistory(ui, rest, { seasons: seasons(), now: env.now(), keep: keep('history'), pick: pickRun }));
        else if (!run && !planning && !whys.has(sp)) middle.appendChild(ui.add(ui.el('BEAST_pane ZBM_card ZBM_fill'), ui.el('BEAST_soft', 'No runs yet')));
    }

    // ----- the panel
    const changed = () => {
        save();
        draw();
    };
    function settingOptions(sp) {
        const settings = env.settings();
        const model = env.herd.model();
        const facts = env.planner.facts(sp);
        const dest = facts && facts.destinations;
        const ok = (dest && dest.bySpecies && dest.bySpecies[sp]) || {};
        const places = (dest ? dest.habitats : []).map(h => ({ id: h.id, name: h.name, ok: ok[h.id] ? ok[h.id].ok : undefined, why: ok[h.id] ? ok[h.id].reason : null }))
            .sort((a, b) => (a.ok === false) - (b.ok === false) || (a.name < b.name ? -1 : 1));
        const animals = Array.from(model.animals.values()).filter(a => a.species === sp).sort((a, b) => (a.name < b.name ? -1 : 1));
        return {
            settings, species: sp, name: name(sp), host: root, model, places, animals, keep: keep('panel'),
            set: (key, value) => {
                settings.set(sp, key, value, months());
                changed();
            },
            toggleHabitat: id => {
                settings.toggleHabitat(sp, model, id, (places.find(p => p.id === id) || {}).name || '');
                changed();
            },
            togglePin: id => {
                settings.togglePin(model, id);
                changed();
            },
        };
    }
    function drawRight() {
        ui.clear(right);
        if (!ready()) return;
        if (!S.chosen) {
            const auto = env.settings().auto().filter(row);
            const live = running();
            const next = months() == null ? [] : auto.filter(sp => !live || live.species !== sp).sort((a, b) => nextOf(a) - nextOf(b) || (name(a) < name(b) ? -1 : 1)).slice(0, 2);
            const partners = env.herd.species().map(s => ({ species: s.species, name: name(s.species), count: partnersOf(s.species) })).filter(x => x.count > 0)
                .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
            const some = Array.from(stored.values()).filter(n => n > 0);
            right.appendChild(drawAllPanel(ui, { keep: keep('panel'), pick: choose, partners, waiting: [], bring: actions.bring,
                running: live ? Object.assign({ species: live.species, name: name(live.species) }, movedOf(live)) : null,
                next: next.map(sp => ({ species: sp, name: name(sp), when: dateWord(nextOf(sp)) })),
                stored: stored.size ? { adults: some.reduce((a, b) => a + b, 0), species: some.length } : null }));
        } else {
            const sp = S.chosen;
            const o = settingOptions(sp);
            if (S.more) {
                right.appendChild(drawMorePanel(ui, Object.assign(o, { advanced: S.advanced,
                    back: () => { S.more = false; tops.panel = 0; ui.closeList(); drawRight(); },
                    flipAdvanced: () => { S.advanced = !S.advanced; drawRight(); } })));
            } else {
                const s = row(sp);
                const on = isAuto(sp);
                const busy = !!env.planner.job() || !!goingOf(sp);
                right.appendChild(drawSpeciesPanel(ui, Object.assign(o, {
                    on, next: on && months() != null ? dateWord(nextOf(sp)) : null, stored: stored.has(sp) ? stored.get(sp) : null, partners: partnersOf(sp),
                    herd: s ? { adults: s.adults, young: s.young, habitats: s.habitats.length, trade: s.trade } : { adults: 0, young: 0, habitats: 0, trade: 0 },
                    run: { label: on ? 'Run now' : 'Run programme', disabled: busy || plans.has(sp) || !s, onClick: () => plan(sp, on ? 'now' : 'manual') },
                    flipAuto: () => o.set('on', !on),
                    bring: actions.bring, thin: actions.thin,
                    more: () => { S.more = true; tops.panel = 0; drawRight(); },
                })));
            }
        }
        if (unsaved) right.appendChild(ui.el('ZBM_unsaved BEAST_bad', 'Not saved'));
    }

    function draw() {
        drawLeft();
        drawMiddle();
        drawRight();
    }

    // ----- a plan
    const WHY_WORDS = { 'no answer': 'No answer from the game', 'no animals': 'No animals' };
    // the "Planning…" chip's words, while a plan is being made; hide() stops it, show() starts it again
    function progress() {
        if (!env.planner.job()) return;
        if (chip && shown) chip.textContent = planCard.words(env.planner.job());
        later(progress, PROGRESS_MS);
    }
    async function plan(sp, kind) {
        whys.delete(sp);
        const going = env.planner.plan(sp, kind);
        draw();
        later(progress, PROGRESS_MS);
        let r = null;
        try {
            r = await going;
        } catch (e) {
            env.report('error', `the plan failed: ${(e && e.stack) || e}`);
            r = { why: 'The plan failed' };
        }
        if (r.run) {
            plans.set(sp, r);
            env.report('info', `${sp}: planned ${r.run.moves.length} moves in ${((env.now() - r.run.start) / 1000).toFixed(1)} s`);
        } else if (r.why !== 'stopped') {
            whys.set(sp, WHY_WORDS[r.why] || capital(r.why));
        }
        if (shown) whenFree(draw);
        return r;
    }

    // ----- what the page asks the game while it shows
    // the page's showings: an answer to an ask of an earlier one starts no second round of asks
    let showing = 0;
    async function askDate() {
        const mine = showing;
        await env.planner.askZoo();
        if (!shown || mine !== showing) return;
        whenFree(drawLeft);
        whenFree(drawMiddle);
        later(askDate, DATE_MS);
    }
    async function askStored() {
        const list = env.herd.species().map(s => s.species);
        const t = list.length ? await env.planner.askStored(list) : null;
        if (!t) return;
        stored.clear();
        for (const [sp, n] of Object.entries(t)) stored.set(sp, n);
        if (shown) whenFree(drawRight);
    }

    return {
        show() {
            shown = true;
            showing += 1;
            measurePage();
            for (const ms of RECHECK_MS) later(() => { if (measurePage()) whenFree(draw); }, ms);
            let first = true;
            off = env.subscribe(({ snapshot }) => {
                env.herd.take(snapshot);
                if (S.chosen && !row(S.chosen)) S.chosen = null;
                env.store.onReady(() => {
                    if (first) {
                        first = false;
                        env.settings().rekey(env.herd.model());
                        if (settleRuns(runs(), env.herd.model(), runner.going())) save();
                        askStored();
                    }
                    if (shown) whenFree(draw);
                });
            });
            draw();
            askDate();
            if (env.planner.job()) later(progress, PROGRESS_MS);
        },
        hide() {
            shown = false;
            if (off) off();
            off = null;
            for (const id of timers) env.clearTimeout(id);
            timers = new Set();
            ui.closeList();
            ui.hideTip();
        },
        // the zoo closes: what is being planned belongs to it
        close() {
            env.planner.cancel();
            plans.clear();
        },
        choose,
        plan,
        draw,
        state: () => Object.assign({}, S, { shown, plans: new Map(plans), unsaved }),
    };
}
