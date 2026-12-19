// Zoo Breeding Master: the main page (spec 3; release 1 plan Z4): the species on the left, the timeline and the runs in
// the middle, the programme panel on the right. This file holds what is chosen and puts the parts together
// (specieslist.js, timeline.js, card.js, panel.js); park.js gives it BEAST's page and data. Each of the three columns is
// drawn again on its own, so typing in the search, or a list left open, survives new data.
// Manual runs are planned here and moved by runner.js; Auto's are auto.js's, and shown here. Thin out now goes the way of the
// species: looked over on a Manual one, at once on Auto (spec 9.1). No game imports, so Node tests it.
import { createUi, RECHECK_MS } from './ui.js';
import { cardRows, drawCard, drawHistory, drawLast, planCard } from './card.js';
import { ceilingOf, ceilingRem, drawCeiling } from './ceiling.js';
import { createRoom, drawAllPanel, drawMorePanel, drawSpeciesPanel } from './panel.js';
import { visitOf } from './fetch.js';
import { habRef } from './kinautoledger.js';
import { tuningCull } from './kinprogtune.js';
import { placeName } from './run.js';
import { drawSpeciesList } from './specieslist.js';
import { drawTimeline, timelineOf } from './timeline.js';
import { capital, historyOf, movedOf, onLane, runKey, seasonOf } from './words.js';

const NOWHERE = 'It lives in no habitat yet: pick one under Habitats';
export const DATE_MS = 10000;       // the park's date is asked again this often while the page shows
export const PROGRESS_MS = 400;
export const PRESS_MS = 1000;       // the longest a press holds back what new data draws
export const SAVE_MS = 1000;        // a change of settings is saved this long after the last one
const STRIP_REM = 6.4;                 // one species' lane and the gap under it
const SIDES_REM = 15 + 22 + 4 * 0.5555555556;

// env: { document, body (the page's), store (zoostore.js), herd, planner, settings() (null before the zoo's data is there),
// names: { species(id), seasons() }, watch(fn) -> off (fn on each new herd), stale(plan) -> why it no longer fits the zoo, or
// null; runner (runner.js), auto (auto.js), onRun(fn) (fn on each change of a run or of Auto), fetch (fetch.js), refresh() (a fresh read of the herd), now(), setTimeout,
// clearTimeout, report(status, text) }
export function createPage(env) {
    const ui = createUi(env);
    const S = { chosen: null, picked: null, more: false, advanced: false, back: 0, query: '', folded: false };
    const tops = {};                                // each scrolling box's place, by name
    const keep = name => ({ get: () => tops[name] || 0, set: t => { tops[name] = t; } });
    const plans = new Map();                        // species -> its plan (planner.js plan), until it is moved or discarded
    const whys = new Map();                         // species -> why its last plan gave none
    const stored = new Map();                       // species -> its adults in storage, as GUIDs
    let amiss = null;                               // what went wrong with the last Bring from storage: { view (S.chosen), words }
    let shown = false, off = null, timers = new Set(), saving = null, unsaved = false;
    let middleRem = 58, heightRem = 46;

    // ----- the page's frame: built once
    const root = ui.el('ZBM_main');
    const left = ui.el('ZBM_left'), middle = ui.el('ZBM_middle'), right = ui.el('ZBM_rightPanel');
    const room = createRoom(ui);
    env.body.appendChild(ui.add(root, left, middle, ui.add(ui.el('ZBM_right'), room.root, right)));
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
    // Thin out now is not a species' run in the schedule: its next run and its breeding season's wait are told as if it weren't there
    const wholeRun = sp => { const run = goingOf(sp); return run && run.kind !== 'thin' ? run : null; };
    // an Auto species' next run: the one due, never before now; while one goes on, the one after it
    const nextOf = sp => (months() == null ? null : wholeRun(sp) ? months() + env.settings().of(sp).every : Math.max(env.settings().of(sp).next || 0, months()));
    const seasonWord = m => seasons()[seasonOf(m)];
    const dateWord = m => `Y${Math.floor(m / 12)} ${seasonWord(m)}`;
    const { runner, auto } = env;
    // the breeding season a species' last run waits for (run.js until), over at that park month, or null
    const seasonWait = sp => { const run = historyOf(runs(), sp).find(r => r.kind !== 'thin'); return run && months() != null && run.until > months() ? { from: run.at, to: run.until, why: 'Breeding season' } : null; };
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
            const last = lastRun(s.species);
            let group = 'manual', status = last && last.at != null ? `last ${seasonWord(last.at)}` : 'no runs yet';
            if (live) {
                const { moved, of } = movedOf(live);
                group = 'running';
                status = `${moved} of ${of}`;
            } else if (isAuto(s.species)) {
                const now = auto.stateOf(s.species);
                group = 'auto';
                status = now ? (now.planning ? 'planning' : now.held ? `waits for ${now.held}` : 'waits its turn') : nextOf(s.species) == null ? '' : `next ${seasonWord(nextOf(s.species))}`;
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
        // the habitats it could go to, for the list on its panel, and the rules of who breeds, for its pane (ceiling.js)
        if (sp && ready()) env.planner.askSpecies(sp).then(() => { if (shown && S.chosen === sp) whenFree(drawMiddle); });
    }

    // ----- the middle
    function laneOf(sp) {
        return { species: sp, name: name(sp), next: nextOf(sp), wait: seasonWait(sp) };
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
    // the run whose card shows in All species: the picked one, else the running one, else Auto's latest that moved animals
    // (most runs of a settled herd move none), else its latest
    function allRun() {
        const list = runs().filter(r => onLane(r) && (r.kind !== 'thin' || isAuto(r.species))).reverse();
        return list.find(r => runKey(r) === S.picked) || running() || list.find(r => movedOf(r).moved) || list[0] || null;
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

    function drop(sp) {
        if (plans.has(sp)) runner.drop(plans.get(sp).run);
        plans.delete(sp);
    }
    function discard(sp) {
        drop(sp);
        draw();
    }
    function planAgain(sp) {
        const { kind } = plans.get(sp).run;
        drop(sp);
        plan(sp, kind);
    }
    // the plan's run starts, or waits for the one being made (spec 4.9); checked just before (4.8)
    function moveNow(sp) {
        const plan = plans.get(sp);
        if (!env.stale(plan)) {
            runner.start({ run: plan.run, todo: plan.todo, check: () => env.stale(plan), started() {
                if (plans.get(sp) === plan) plans.delete(sp);
                S.picked = null;
                S.folded = false;
            } });
        }
        draw();
    }
    env.onRun(() => {
        if (!shown || !ready()) return;
        whenFree(draw);
        progress();
    });

    let chip = null;        // the "Planning…" chip, its words changed as the search goes
    function drawMiddle() {
        ui.clear(middle);
        chip = null;
        if (!ready() || months() == null) {
            middle.appendChild(ui.add(ui.el('BEAST_pane ZBM_fill'), ui.el('BEAST_soft', 'Reading the zoo…')));
            return;
        }
        if (!S.chosen) {
            middle.appendChild(timeline(byName(env.settings().auto().filter(row)), true));
            const run = allRun();
            middle.appendChild(run ? drawCard(ui, run, cardOptions({ name: name(run.species), fill: true, buttons: stopButton(run), waits: runner.waitsFor(run), paused: runner.paused(run) }))
                : ui.add(ui.el('BEAST_pane ZBM_card ZBM_fill'), ui.el('BEAST_soft', 'No runs yet')));
            return;
        }
        const sp = S.chosen;
        if (isAuto(sp)) middle.appendChild(timeline([sp], false));
        let above = isAuto(sp) ? STRIP_REM : 0;
        if (row(sp)) {
            // the herd's figures, whatever its goal. Which of them breed takes the species' rules, which come a moment after it
            // was chosen
            const facts = env.planner.facts(sp);
            const { kin, tune } = env.settings().of(sp);
            const c = facts && facts.info ? ceilingOf(env.herd.model(kin), sp, facts.info, tuningCull(tune).kinRule) : null;
            middle.appendChild(drawCeiling(ui, c, middleRem - 1.2));
            above += ceilingRem(c);
        }
        const job = env.planner.job();
        const plan = plans.get(sp);
        const list = historyOf(runs(), sp);
        if (job && job.species === sp) {
            const c = planCard(ui, job, { seasons: seasons(), months: months(), stop: () => env.planner.stop() });
            chip = c.chip;
            middle.appendChild(c.card);
        } else if (plan) {
            const stale = env.stale(plan);
            const ahead = runner.ahead(plan.run);
            const buttons = [ui.button('Discard', { onClick: () => discard(sp) })];
            if (stale) buttons.push(ui.button('Plan again', { kind: '', disabled: !!job, onClick: () => planAgain(sp) }));
            else if (!ahead) buttons.push(ui.button('Move now', { kind: '', disabled: !plan.todo.length, onClick: () => moveNow(sp) }));
            middle.appendChild(drawCard(ui, plan.run, cardOptions({ fill: true, buttons, plan: { stale, after: ahead && name(ahead), estimates: plan.estimates } })));
            if (list.length) middle.appendChild(drawLast(ui, list[0], { seasons: seasons(), now: env.now() }));
            return;
        }
        const planning = !!job && job.species === sp;
        const lost = !!row(sp) && !env.settings().placesOf(sp, env.herd.model(), runner.sent()).ids.length;
        const words = planning ? null : lost ? NOWHERE : whys.get(sp);
        if (words) middle.appendChild(ui.add(ui.el('BEAST_pane ZBM_card'), ui.el('BEAST_soft', words)));
        const run = planning || S.folded ? null : speciesRun();
        const rest = list.filter(r => r !== run);
        if (run) {
            middle.appendChild(drawCard(ui, run, cardOptions({ fill: !rest.length, rows: cardRows(heightRem - above, rest.length), buttons: stopButton(run), waits: runner.waitsFor(run), paused: runner.paused(run),
                onFold: () => {
                    S.folded = true;
                    drawMiddle();
                } })));
        }
        if (rest.length) middle.appendChild(drawHistory(ui, rest, { seasons: seasons(), now: env.now(), keep: keep('history'), pick: pickRun }));
        else if (!run && !planning && !words) middle.appendChild(ui.add(ui.el('BEAST_pane ZBM_card ZBM_fill'), ui.el('BEAST_soft', 'No runs yet')));
    }

    // ----- the panel
    const changed = () => {
        save();
        draw();
    };
    function settingOptions(sp) {
        const settings = env.settings();
        const model = env.herd.model();
        const own = () => settings.placesOf(sp, model, runner.sent()).ids, at = own();
        // an empty one has its name in the herd's list of habitats only, or not yet there either
        const nameOf = id => habRef(model, id).n || placeName(model, id, (env.planner.facts(sp) || {}).destinations);
        // read as the list opens, as the game tells them a moment after the species was chosen: till then its own only. Its own
        // first, then the others it could go to; the order stays while the list is open
        const places = () => {
            const facts = env.planner.facts(sp), dest = facts && facts.destinations;
            const ok = (dest && dest.bySpecies && dest.bySpecies[sp]) || {};
            return (dest ? dest.habitats : at.map(id => ({ id, name: nameOf(id) }))).map(h => ({ id: h.id, name: nameOf(h.id), ok: ok[h.id] ? ok[h.id].ok : undefined, why: ok[h.id] ? ok[h.id].reason : null }))
                .sort((a, b) => at.includes(b.id) - at.includes(a.id) || (a.ok === false) - (b.ok === false) || (a.name < b.name ? -1 : 1));
        };
        const animals = Array.from(model.animals.values()).filter(a => a.species === sp).sort((a, b) => (a.name < b.name ? -1 : 1));
        return {
            settings, species: sp, name: name(sp), host: root, beside: right, model, places, animals, keep: keep('panel'),
            own, ownNames: at.map(nameOf).sort(),
            set: (key, value) => {
                settings.set(sp, key, value, months());
                changed();
            },
            toggleHabitat: id => {
                settings.toggleHabitat(sp, model, id, (places().find(p => p.id === id) || {}).name || '', runner.sent());
                if (isAuto(sp)) auto.turned(sp);        // it may have waited for one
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
            const list = env.settings().auto().filter(row);
            const live = running();
            const planning = live ? null : list.find(sp => (auto.stateOf(sp) || {}).planning);
            // the ones whose turn has come, in their order, then by date
            const turn = auto.due().filter(sp => !auto.thins(sp)), place = sp => (turn.includes(sp) ? turn.indexOf(sp) : turn.length);
            const next = months() == null ? [] : list.filter(sp => sp !== planning && !wholeRun(sp))
                .sort((a, b) => place(a) - place(b) || nextOf(a) - nextOf(b) || (name(a) < name(b) ? -1 : 1)).slice(0, 2);
            const waiting = byName(list).map(sp => ({ species: sp, name: name(sp), why: (auto.stateOf(sp) || {}).held || (seasonWait(sp) && 'breeding season') })).filter(x => x.why);
            const partners = env.herd.species().map(s => ({ species: s.species, name: name(s.species), count: partnersOf(s.species) })).filter(x => x.count > 0)
                .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
            const some = Array.from(stored.keys()).filter(sp => stored.get(sp).length);
            right.appendChild(drawAllPanel(ui, { keep: keep('panel'), pick: choose, partners, waiting, bring: bringing(some),
                running: live ? Object.assign({ species: live.species, name: name(live.species) }, movedOf(live)) : planning ? { species: planning, name: name(planning) } : null,
                next: next.map(sp => ({ species: sp, name: name(sp), when: turn.includes(sp) ? 'Now' : dateWord(nextOf(sp)) })),
                stored: stored.size ? { adults: animalsOf(some).length, species: some.length } : null }));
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
                const now = on ? auto.stateOf(sp) : null;
                const busy = !!goingOf(sp) || (on ? auto.wanted(sp) : !!env.planner.job() || plans.has(sp));
                right.appendChild(drawSpeciesPanel(ui, Object.assign(o, {
                    on, next: on && months() != null ? (now && !auto.thins(sp) ? 'Now' : dateWord(nextOf(sp))) : null, stored: stored.has(sp) ? stored.get(sp).length : null, partners: partnersOf(sp),
                    herd: s ? { adults: s.adults, young: s.young, habitats: s.habitats.length, trade: s.trade } : { adults: 0, young: 0, habitats: 0, trade: 0 },
                    run: { label: on ? 'Run now' : 'Run programme', disabled: busy || !s, onClick: () => (on ? auto.now(sp) : plan(sp)) },
                    thin: { label: 'Thin out now', disabled: busy || !s, onClick: () => (on ? auto.now(sp, 'thin') : plan(sp, 'thin')) },
                    // a plan to look over is a Manual run's (spec 4.2)
                    flipAuto: () => {
                        drop(sp);
                        if (env.planner.job() && env.planner.job().species === sp) env.planner.stop();
                        o.set('on', !on);
                        auto.turned(sp);
                    },
                    bring: bringing([sp]),
                    more: () => { S.more = true; tops.panel = 0; drawRight(); },
                })));
            }
        }
        if (amiss && amiss.view === S.chosen && !S.more) right.appendChild(ui.el('ZBM_unsaved BEAST_bad', amiss.words));
        else if (S.chosen && !S.more && isAuto(S.chosen) && env.planner.shut()) right.appendChild(ui.addTip(ui.el('ZBM_unsaved BEAST_bad', 'Auto leaves storage out'), `${env.planner.shut()}. Auto plans with stored animals again once a trip there works, or when the zoo is next loaded`));
        if (unsaved) right.appendChild(ui.el('ZBM_unsaved BEAST_bad', 'Not saved'));
    }

    function draw() {
        room.show(env.planner.zoo());
        drawLeft();
        drawMiddle();
        drawRight();
    }

    // ----- a plan
    const WHY_WORDS = { 'no answer': 'No answer from the game', 'no animals': 'No animals' };
    // the "Planning…" chip's words, while a plan is being made, the player's or Auto's; hide() stops it, show() starts it again
    let telling = false;
    function progress() {
        if (telling || !env.planner.job()) return;
        telling = true;
        later(() => {
            telling = false;
            if (chip && env.planner.job()) chip.textContent = planCard.words(env.planner.job());
            progress();
        }, PROGRESS_MS);
    }
    // a Manual run, or Thin out alone on a Manual species ('thin')
    async function plan(sp, kind = 'manual') {
        whys.delete(sp);
        const going = env.planner.plan(sp, kind);
        draw();
        progress();
        let r = null;
        try {
            r = await going;
        } catch (e) {
            env.report('error', `the plan failed: ${(e && e.stack) || e}`);
            r = { why: 'The plan failed' };
        }
        if (isAuto(sp)) {
            // turned on meanwhile: the next run is Auto's
        } else if (r.run) {
            plans.set(sp, r);
            env.report('info', `${sp}: planned ${r.run.moves.length} moves in ${((env.now() - r.run.start) / 1000).toFixed(1)} s`);
        } else if (r.why !== 'stopped' && r.why !== 'no habitat') {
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
        room.show(env.planner.zoo());
        whenFree(drawLeft);
        whenFree(drawMiddle);
        later(askDate, DATE_MS);
    }
    async function askStored() {
        const list = env.herd.species().map(s => s.species);
        const t = list.length ? await env.planner.askStored(list) : null;
        if (!t) return;
        stored.clear();
        for (const [sp, guids] of Object.entries(t)) stored.set(sp, guids);
        if (shown) whenFree(drawRight);
    }
    // the stored adults of these species, to the trade centre: there and back to Animal Storage (spec 8.2)
    const animalsOf = list => list.flatMap(species => stored.get(species).map(guid => ({ guid, species })));
    async function bring(list) {
        const animals = animalsOf(list), at = env.now();
        const view = S.chosen;
        amiss = null;
        const going = env.fetch.bring(animals);
        drawRight();
        const r = await going;
        if (r.here.size < animals.length) amiss = { view, words: r.again || !r.why ? `${r.here.size} of ${animals.length} came` : r.why };
        // brought by the player: Auto may use them, also one it had sent away
        if (visitOf(r) === 'made') env.planner.noVisit(null);
        const { leave, hist } = env.settings().ledger;
        for (const guid of r.here.keys()) {
            delete leave[guid];
            delete hist[guid];
        }
        if (r.here.size) save();
        env.report(r.why ? 'warn' : 'info', `from storage: ${r.here.size} of ${animals.length} in ${((env.now() - at) / 1000).toFixed(1)} s${r.why ? `: ${r.why}` : ''}`);
        env.refresh();
        await askStored();
        if (shown) whenFree(drawRight);
    }
    // the button's press, or null: nothing to bring, or a visit is being made
    const bringing = list => (list.some(sp => (stored.get(sp) || []).length) && !env.fetch.busy() ? () => bring(list) : null);

    return {
        // a run fetched some from storage
        brought() {
            if (shown) askStored();
        },
        show() {
            shown = true;
            showing += 1;
            measurePage();
            for (const ms of RECHECK_MS) later(() => { if (measurePage()) whenFree(draw); }, ms);
            let first = true;
            off = env.watch(() => {
                if (S.chosen && !row(S.chosen)) S.chosen = null;
                if (first) askStored();
                first = false;
                if (shown) whenFree(draw);
            });
            draw();
            askDate();
            progress();
        },
        hide() {
            shown = false;
            if (off) off();
            off = null;
            for (const id of timers) env.clearTimeout(id);
            timers = new Set();
            telling = false;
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
