// node --test tests/options.test.mjs
// Zoo Breeding Master's options (spec 7; release 1 plan Z1): the removed
// ones fixed at the owner's values (7.6), the global ones apart from the
// species' own (7.5), a species' starting tuning (7.1); the settings and
// log modules the carried kinprogdeep.js reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { FIXED_OPTIONS, GLOBAL_TUNING_KEYS, PROGRAMME_TUNING, START_TUNING, applyTuning, globalTuning, normalizeTuning, runTuning, speciesTuning, tuningGoal } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinprogtune.js';
import { PROGRAMME_DEFAULTS } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinprogramme.js';
import { _resetGlobalsForTests, getPref, onPrefs, setPref } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/globals.js';
import { _resetLogForTests, breadcrumb, dlog, logEntries, onLog, reportError } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/log.js';

register('./gameface-loader.mjs', import.meta.url);

test('removed options are not in the tuning and are fixed at the owner\'s values (spec 7.6)', () => {
    const keys = PROGRAMME_TUNING.map(t => t.key);
    assert.equal(keys.includes('defaultCapacity'), false, 'Room when the game gives none');
    assert.equal(keys.includes('exactLimit'), false, 'Try every layout up to');
    assert.deepEqual(FIXED_OPTIONS, { defaultCapacity: 4 });
    assert.equal(PROGRAMME_DEFAULTS.exactLimit, 20000, 'Try every layout up to: the programme\'s own default is the owner\'s');
    assert.deepEqual(normalizeTuning({ defaultCapacity: '12', exactLimit: '500k' }), {}, 'old choices are dropped');
    const o = applyTuning({}, { defaultCapacity: '24', exactLimit: '5k' });
    assert.equal(o.defaultCapacity, 4);
    assert.equal('exactLimit' in o, false);
});

test('the tuning ZBM keeps: per species, and Classic search global (spec 7.4, 7.5)', () => {
    assert.deepEqual(PROGRAMME_TUNING.map(t => t.key), ['goal', 'strandBonus', 'moveCost', 'outsiderCost', 'bondBreakCost', 'relatedPenalty', 'kinRule', 'overCapacityPenalty', 'structurePenalty', 'lineBonus', 'spareOut', 'search']);
    assert.deepEqual(GLOBAL_TUNING_KEYS, ['search']);
    const species = { goal: 'ceiling', relatedPenalty: 'avoid', search: 'long' };
    assert.deepEqual(speciesTuning(species), { goal: 'ceiling', relatedPenalty: 'avoid' }, 'a species can\'t set the global search');
    assert.deepEqual(globalTuning({ search: 'quick', goal: 'ceiling' }), { search: 'quick' });
    assert.deepEqual(runTuning(species, { search: 'quick' }), { goal: 'ceiling', relatedPenalty: 'avoid', search: 'quick' }, 'the run: the species\' own and the global search');
    assert.deepEqual(runTuning(null, null), {});
    const o = applyTuning({ maxEvaluations: 3000000, timeBudgetMs: 6000 }, runTuning(species, { search: 'quick' }));
    assert.equal(o.maxEvaluations, 600000);
    assert.equal(o.relatedPenalty, 0.5);
});

test('a species starts at Push the ceiling (spec 7.1)', () => {
    assert.deepEqual(START_TUNING, { goal: 'ceiling' });
    assert.equal(tuningGoal(START_TUNING), 'ceiling');
    assert.equal(applyTuning({}, START_TUNING).goal, 'ceiling');
});

test('CPU use is fixed at Normal; the optimiser is a global setting (spec 7.5, 7.6)', async () => {
    _resetGlobalsForTests();
    const deep = await import('/js/mods/zbm/kinprogdeep.js');
    assert.equal(deep.normalizeOptimiser({ cpu: 'full' }).cpu, 'normal');
    assert.equal(deep.normalizeOptimiser({ cpu: 'gentle', engine: 'deep' }).cpu, 'normal');
    assert.equal(deep.cpuOf(deep.normalizeOptimiser({ cpu: 'full' })), deep.CPU_STEPS.normal);
    assert.deepEqual(deep.getOptimiser(), { engine: 'classic', preset: 'standard', cpu: 'normal' }, 'the defaults');
    const globals = await import('/js/mods/zbm/globals.js');
    deep.setOptimiser({ engine: 'deep', preset: 'quick', cpu: 'full' });
    assert.deepEqual(globals.getPref('progOpt'), { engine: 'deep', preset: 'quick', cpu: 'normal' }, 'kept by globals.js');
    assert.equal(deep.getOptimiser().engine, 'deep');
});

test('globals.js keeps values and tells listeners', () => {
    _resetGlobalsForTests();
    const seen = [];
    const off = onPrefs((k, v) => seen.push([k, v]));
    assert.equal(getPref('x'), undefined);
    setPref('x', 1);
    assert.equal(getPref('x'), 1);
    off();
    setPref('x', 2);
    assert.deepEqual(seen, [['x', 1]]);
    onPrefs(() => { throw new Error('a bad listener'); });
    setPref('y', 3);
    assert.equal(getPref('y'), 3, 'a listener\'s error stops nothing');
    _resetGlobalsForTests();
});

test('log.js keeps the last entries and tells listeners', () => {
    _resetLogForTests();
    const seen = [];
    onLog(e => seen.push(e.kind));
    breadcrumb('a');
    reportError('ui', 'it failed', new Error('boom'), { silent: true });
    dlog('kin', 'done', { n: 1 });
    assert.deepEqual(seen, ['breadcrumb', 'error', 'debug']);
    assert.deepEqual(logEntries()[1], { kind: 'error', where: 'ui', text: 'it failed', error: 'boom', silent: true });
    for (let i = 0; i < 250; i++) breadcrumb(String(i));
    assert.equal(logEntries().length, 200);
    assert.equal(logEntries()[199].name, '249');
    _resetLogForTests();
});
