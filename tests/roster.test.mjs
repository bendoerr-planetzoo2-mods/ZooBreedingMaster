// node --test tests/roster.test.mjs
// The replay's zoo from a Helix roster (tests/helpers/roster.mjs, release
// 1 plan Z3), on a made-up roster and made-up mating rules: no owner data
// and no game data in the repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sex, buildKinModel } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kincore.js';
import { groupRule, planProgramme } from '../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/kinprogramme.js';
import { matingFacts, rosterZoos, speciesIdFor, zooFromRoster } from './helpers/roster.mjs';

const SPECIES = {
    Leopard_African: { adult: 2.5, sterile: 15, groupMin: 1, groupMax: 2, maxMales: 1, maxFemales: 1, interbirth: 1.73, mating: 'Promiscuous' },
    Oryx_Gemsbok: { adult: 2, sterile: null, groupMin: 5, groupMax: 10, maxMales: 1, maxFemales: 9, interbirth: 0.833, mating: 'Polygynous' },
    Dog_AfricanWild: { adult: 1.5, sterile: 10, groupMin: 2, groupMax: 27, maxMales: 26, maxFemales: 26, interbirth: 1, mating: 'Monogamous' },
    Gazelle_Thomsons: { adult: 2, sterile: null, groupMin: 3, groupMax: 36, maxMales: 1, maxFemales: 35, interbirth: 0.5, mating: 'Polygynous' },
};
// made-up mating rules (not the game's), in tools/mating_rules.py's shape
const rule = (male, female, mourn) => ({ MaleHasSingleMate: 0, FemaleHasSingleMate: 0, OnlyLeaderMaleCanMate: male, OnlyLeaderFemaleCanMate: female, MourningSeasons: mourn });
const MATING = {
    Oryx_Gemsbok: rule(1, 0, 0),
    Leopard_African: rule(0, 1, 0.0),
    Dog_AfricanWild: rule(1, 1, 6.0),
    Okapi: rule(1, 0, 2),
};
const st = (a, b) => ({ V: [a, b], L: [a, b], F: [a, b], I: [a, b] });
const ROSTER = {
    animals: [
        { id: 'g1', sp: 'Gemsbok', name: 'Abeo', sex: 'M', age: 5, status: 'Zoo A', hab: 'Plains 2', mo: 'g9', fa: '', st: st('AAAAAA', 'BBBBBB') },
        { id: 'g2', sp: 'Gemsbok', name: 'Adisa', sex: 'F', age: 4, status: 'Zoo A', hab: 'Plains 1', mo: '', fa: '', st: st('CCCCCC', 'DDDDDD') },
        { id: 'g3', sp: 'Gemsbok', name: 'Calf', sex: 'F', age: 1, status: 'Zoo A', hab: 'Plains 1', mo: 'g2', fa: 'g1', st: st('AAAAAA', 'CCCCCC') },
        { id: 'l1', sp: 'African Leopard', name: 'Old', sex: 'F', age: 16, status: 'Zoo A', hab: 'Leopard 01', mo: '', fa: '', st: st('AAAAAA', 'AAAAAA') },
        { id: 'x1', sp: 'Okapi', name: 'Odd', sex: 'M', age: 6, status: 'Zoo A', hab: 'Okapi 01', mo: '', fa: '', st: null },
        { id: 'g9', sp: 'Gemsbok', name: 'Gran', sex: 'F', age: 20, status: 'Ancestor only', hab: '', mo: 'g8', fa: '', st: null },
        { id: 'b1', sp: 'Gemsbok', name: 'Other', sex: 'M', age: 4, status: 'Zoo B', hab: 'Pen', mo: '', fa: '', st: null },
        { id: 'm1', sp: 'Gemsbok', name: 'Offer', sex: 'M', age: 4, status: 'Market offer', hab: '', mo: '', fa: '', st: null },
    ],
};

test('species ids by name: all the words, the fewest others', () => {
    assert.equal(speciesIdFor('Gemsbok', SPECIES), 'Oryx_Gemsbok');
    assert.equal(speciesIdFor('African Leopard', SPECIES), 'Leopard_African');
    assert.equal(speciesIdFor('African Wild Dog', SPECIES), 'Dog_AfricanWild');
    assert.equal(speciesIdFor("Thomson's Gazelle", SPECIES), 'Gazelle_Thomsons');
    assert.equal(speciesIdFor('Okapi', SPECIES), null);
});

test('a roster\'s zoos, and one zoo as a kin snapshot with species info and destinations', () => {
    assert.deepEqual(rosterZoos(ROSTER), ['Zoo A', 'Zoo B']);
    const z = zooFromRoster(ROSTER, 'Zoo A', SPECIES, MATING);
    assert.deepEqual(z.species, ['African Leopard', 'Gemsbok', 'Okapi']);
    assert.deepEqual(z.unknown, ['Okapi']);
    assert.deepEqual(z.snap.habitats.map(h => h.name), ['Leopard 01', 'Okapi 01', 'Plains 1', 'Plains 2']);
    const byId = Object.fromEntries(z.snap.animals.map(a => [a.id, a]));
    assert.equal(Object.keys(byId).length, 5, 'the zoo\'s own animals only');
    assert.equal(byId.g1.sex, Sex.Male);
    assert.equal(byId.g1.genes.S, 'AAAAAABBBBBB', 'Vitality from the roster\'s V strands');
    assert.deepEqual(byId.g3.par, ['g2', 'g1']);
    assert.equal(byId.g3.juv, true, 'under the species\' adult age');
    assert.equal(byId.l1.infertile, true, 'past the sterile age');
    assert.equal(byId.x1.genes, null);
    assert.deepEqual(z.snap.anc.g9, ['g8'], 'ancestors keep their parents');
    assert.deepEqual(z.info.Gemsbok.social, { min: 5, max: 10 });
    assert.equal(z.info.Gemsbok.mating, 'polygyny');
    assert.deepEqual(z.info.Gemsbok.fertilityAges, { maturity: 2, infertility: 999 });
    assert.deepEqual(Object.keys(z.dest.bySpecies.Gemsbok).sort(), [byId.g1.hab, byId.g2.hab].sort());
    const model = buildKinModel(z.snap);
    assert.ok(planProgramme(model, 'Gemsbok', z.info.Gemsbok, z.dest, {}), 'the planner takes it');
});

test('the game\'s mating rules by species id: leaders, mourning', () => {
    assert.deepEqual(matingFacts(rule(1, 0, 0)), { leaderMale: true, mourningSeasons: 0 }, 'a leader flag only when set, as PZ2QoL\'s Lua');
    assert.deepEqual(matingFacts(rule('1', 'true', 4.0)), { leaderMale: true, leaderFemale: true, mourningSeasons: 4 });
    assert.deepEqual(matingFacts({ OnlyLeaderMaleCanMate: 0 }), {}, 'no mourning seasons: none');
    const z = zooFromRoster(ROSTER, 'Zoo A', SPECIES, MATING);
    assert.deepEqual(z.noRules, []);
    assert.equal(z.info.Gemsbok.leaderMale, true);
    assert.equal('leaderFemale' in z.info.Gemsbok, false);
    assert.equal(z.info.Gemsbok.mourningSeasons, 0);
    assert.equal(z.info['African Leopard'].leaderFemale, true);
    assert.equal('leaderMale' in z.info['African Leopard'], false);
    assert.equal(z.info.Okapi.leaderMale, true, 'no Zoopedia facts: found in the mating rules by name');
    assert.equal(z.info.Okapi.mourningSeasons, 2);
    // the planner reads them: a harem (one breeding male per habitat)
    assert.deepEqual([groupRule(z.info.Gemsbok).m, groupRule(z.info.Gemsbok).f, groupRule(z.info.Gemsbok).source], [1, Infinity, 'game']);
    const dogs = zooFromRoster({ animals: [{ id: 'd1', sp: 'African Wild Dog', name: 'D', sex: 'M', age: 3, status: 'Z', hab: 'Den', st: null }] }, 'Z', SPECIES, MATING);
    assert.deepEqual(['leaderMale', 'leaderFemale', 'mourningSeasons'].map(k => dogs.info['African Wild Dog'][k]), [true, true, 6]);
    assert.equal(groupRule(dogs.info['African Wild Dog']).pack, true, 'only the leader pair breeds: a pack');
    // no rules for a species: none set, and named
    const bare = zooFromRoster(ROSTER, 'Zoo A', SPECIES, { Oryx_Gemsbok: rule(1, 0, 0) });
    assert.deepEqual(bare.noRules, ['African Leopard', 'Okapi']);
    assert.equal('leaderFemale' in bare.info['African Leopard'], false);
    assert.equal('mourningSeasons' in bare.info.Okapi, false);
    const none = zooFromRoster(ROSTER, 'Zoo A', SPECIES);
    assert.deepEqual(none.noRules, none.species, 'no mating table: no rules');
    assert.equal('leaderMale' in none.info.Gemsbok, false);
});

test('a roster with no zoo: no animal with a zoo and a habitat', () => {
    assert.deepEqual(rosterZoos({ animals: [] }), []);
    assert.deepEqual(rosterZoos({}), []);
    assert.deepEqual(rosterZoos({ animals: ROSTER.animals.map(a => Object.assign({}, a, { hab: '' })) }), []);
    assert.deepEqual(rosterZoos({ animals: ROSTER.animals.map(a => ({ id: a.id, sp: a.sp, where: a.status, hab: a.hab })) }), [], 'status under another name');
});
