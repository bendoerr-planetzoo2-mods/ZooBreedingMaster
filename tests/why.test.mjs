// A run card's Why (spec 5.4): every reason the planner gives, in a few words for the row and in full for the tooltip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./gameface-loader.mjs', import.meta.url);
const load = name => import(new URL(`../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/${name}`, import.meta.url));
const { heldWhyOf, namesText, whyOf } = await load('why.js');
const { Sex } = await load('kincore.js');

const move = (why, over = {}) => Object.assign({ name: 'Zuri', sex: Sex.Female, from: 'Habitat 1', to: 'Habitat 2', why, offspring: null, top: null, chance: null, state: 'moved' }, over);
const say = (why, over, others = []) => { const m = move(why, over); const { row, full } = whyOf({ moves: [m].concat(others) }, m); return [row].concat(full || []); };
const pair = { offspring: 0.841, top: 0.96, chance: 0 };

test('to breed: the best mate named in the row, how good their young are and the other mates in the tooltip', () => {
    assert.deepEqual(say('To breed with Madu', pair), ['To breed with Madu', 'Madu is her mate in Habitat 2: their young average 84%, 96% at best']);
    assert.deepEqual(say('To breed with Madu or 2 others', { ...pair, sex: Sex.Male, mates: ['Madu', 'Nia', 'Zola'] }),
        ['To breed with Madu', 'Madu is his best mate in Habitat 2: their young average 84%, 96% at best', 'Other mates there: Nia and Zola']);
    // a young of 100%: its chance, as the Best young column has it
    assert.equal(say('To breed with Madu', { offspring: 0.9, top: 1, chance: 1 / 16 })[1], 'Madu is her mate in Habitat 2: their young average 90%, and 1 in 16 is 100%');
    assert.equal(say('To breed with Madu')[1], 'Madu is her mate in Habitat 2', 'genes not known');
    // the mate still too young: the other sex's word
    assert.deepEqual(say('To breed with Kafele or 1 other, from 2.5 years old', { ...pair, mates: ['Kafele', 'Madu'] }),
        ['To breed with Kafele', 'Kafele is still too young: he breeds from 2.5 years old', 'Their young will average 84%, 96% at best', 'Other mates there: Madu']);
    assert.equal(say('To breed with Kafele, from 2 years old', { sex: Sex.Male })[1], 'Kafele is still too young: she breeds from 2 years old');
    assert.equal(say('To breed with Koi 2, from 2 years old', { sex: Sex.Unisex })[1], 'Koi 2 is still too young: it breeds from 2 years old');
    assert.equal(namesText(['a', 'b', 'c', 'd', 'e', 'f']), 'a, b, c, d, e and f');
    assert.equal(namesText(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']), 'a, b, c, d, e, f and 2 more');
});

test('no mate where it goes: who comes to the habitat it leaves', () => {
    const come = name => move('breeding programme', { name, from: 'Habitat 3', to: 'Habitat 1' });
    assert.deepEqual(say('makes room in Habitat 1', {}, [come('Kito'), move('', { name: 'Nia' })]), ['Makes room in Habitat 1', 'She has no mate in Habitat 2', 'In this run Kito comes to Habitat 1']);
    assert.equal(say('makes room in Habitat 1', {}, ['a', 'b', 'c', 'd', 'e'].map(come))[2], 'In this run a, b, c, d and 1 more come to Habitat 1');
});

test('a pack: its new leader with the best mate there, the one who led it', () => {
    const lead = 'to lead a pack (only the leaders breed)';
    assert.deepEqual(say(lead, { ...pair, mates: ['Kito'] }), ['To lead a pack', 'Only a pack\'s leaders breed, and she is to lead the one in Habitat 2', 'Her mate there is Kito: their young average 84%, 96% at best']);
    assert.match(say(`from the trade centre ${lead}`, { ...pair, mates: ['Kito', 'Madu'] })[2], /^Her best mate there is Kito: /);
    assert.deepEqual(say(`${lead}, from 2 years old`, { ...pair, mates: ['Kito'] }).slice(2), ['Her mate there is Kito: their young will average 84%, 96% at best', 'One of the two is still too young: they breed from 2 years old']);
    assert.equal(say(lead).length, 2, 'no mate there yet');
    const led = 'it led its pack: a better pair leads now (only the leaders breed)';
    assert.deepEqual(say(`${led}, so it joins another`), ['A better pair leads', 'She led the pack in Habitat 1, and only a pack\'s leaders breed', 'A better pair leads it now, so she joins another']);
    assert.match(say(led, { to: 'Trade centre' })[2], /so she goes to the trade centre$/);
    assert.deepEqual(say('it would lead its pack (the eldest leads): a better pair leads instead', { sex: Sex.Male, to: 'Trade centre' }),
        ['A better pair leads', 'The eldest lead a pack, and in Habitat 1 he would be one of them', 'A better pair is to lead it, so he goes to the trade centre']);
});

test('thinned out for its genes: weaker only when they are; with little room kept, better ones go too', () => {
    const go = { to: 'Trade centre' };
    assert.deepEqual(say('Thin out: weaker genes than the rest of the herd (54; herd average 73)', go),
        ['Weaker genes: 54%', 'The herd had more adults than the room kept for them, and the weakest go first', 'Her four genes average 54%, the herd\'s 73%']);
    assert.deepEqual(say('Thin out: weaker genes than the rest of the herd (81; herd average 73)', go),
        ['Over the room for adults', 'The herd had more adults than the room kept for them', 'Her four genes average 81%, but the ones who stay have better genes or are needed']);
    assert.deepEqual(say('Thin out: weaker genes (58; best here 67)', go).slice(0, 3), ['Weaker genes: 58%', 'Habitat 1 had more adults than the room kept for them, and the weakest go first', 'Her four genes average 58%, the best there 67%']);
    assert.equal(say('Thin out: weaker genes (67; best here 67)', go)[0], 'Over the room for adults');
});

test('what became of a move comes first, in the row and in the tooltip', () => {
    assert.deepEqual(say('To breed with Madu', { ...pair, note: 'waits until Kito has left' }), ['Waits until Kito has left · To breed with Madu', 'Waits until Kito has left', 'Madu is her mate in Habitat 2: their young average 84%, 96% at best']);
    // a reason of some other version: as it is, and the tooltip only with a note
    assert.deepEqual([say('some reason'), say('some reason', { note: 'pregnant' })], [['Some reason'], ['Pregnant · Some reason', 'Pregnant', 'Some reason']]);
});

// Every reason written in the planner's files, with numbers and names filled in: none is left as the planner words it, the
// row's words fit the column at a normal Font Size (about 36 letters), and no tooltip repeats its row
const MOVES = ['breeding programme', 'from the trade centre into a breeding group', 'no place in a breeding group', 'over the group make-up (on contraception)', 'over the group make-up (not breeding)',
    'too young until 2 years', 'too old to breed, and it leads its group: only the leaders breed', 'young: back to its mother\'s habitat', 'young: back to its father\'s habitat', 'young: back to its habitat', 'young: back to a habitat'].concat(['too old to breed', 'infertile', 'an extra male (harem: one breeding male per habitat)',
    'an extra male (one breeding female here: room for 2 breeding males)', 'an extra male (1 ♂ : 3 ♀: room for 1 breeding male here)', 'an extra female (the game allows 2 adult females in a group of females only)', 'an extra male (the game allows 1 adult male in a mixed group)',
    'fertile for about 2 years more, and it does not lead its pack: it goes while it can still be traded', 'fertile for under a year more', 'related to 3 in this habitat', 'weaker genes (58; best here 67)', 'weaker genes than the rest of the herd (54; herd average 56)',
    '0% fertility genes', 'surplus', 'goes with its mate Kito (bonded pairs stay together)'].map(t => `Thin out: ${t}`));
const HELD = ['it left there lately', 'the trade centre is full', 'young: stays until grown up', 'the last breeder of its sex stays', 'carries the best Vitality strand (5/6)', 'the last carrier of the best Longevity strand (6/6)',
    'the best pair for a 100% young (Kito × Zuri, 1 in 16)', 'held: the only male whose young can be 100% in Longevity', 'held: brings the 6/6 Vitality strand the pairs lack', 'stays with its mother', 'its group breeds: the breeding season is on',
    'its group breeds: the breeding season starts within a month', 'its group breeds this season, and its change goes with Habitat 2\'s', 'its group breeds this season: its new leaders could not breed in it',
    'at most 2 groups change their breeding leaders in one run: the next run plans this again', 'Habitat 2 would hold more adult males than the game allows (2)'];

test('every reason the planner gives has its words, for each sex', () => {
    for (const sex of [Sex.Male, Sex.Female, Sex.Unisex]) {
        for (const [w, text] of MOVES.map(t => [whyOf({ moves: [] }, move(t, { sex, to: 'Trade centre' })), t]).concat(HELD.map(t => [heldWhyOf({ name: 'Zuri', sex, at: 'Habitat 1', why: t }), t]))) {
            assert.ok(w.full && w.full.length, `${text}: no tooltip`);
            assert.ok(w.row.length <= 36, `${w.row}: ${w.row.length} letters`);
            assert.ok(!w.full.includes(w.row), w.row);
            for (const line of w.full) assert.ok(/^[A-Z0-9]/.test(line) && !/undefined|null|\$|\.$/.test(line), line);
        }
    }
    assert.deepEqual(heldWhyOf({ name: 'Zuri', sex: Sex.Female, at: 'Habitat 1', why: HELD[3] }), { row: 'The last breeding female', full: ['She is the last breeding female in the habitats, so she isn\'t sent to the trade centre'] });
});

test('the reasons above are the ones in the planner\'s files', () => {
    const src = ['kinprogramme.js', 'kincull.js', 'kinautocore.js', 'kinstrands.js'].map(f => readFileSync(new URL(`../pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/${f}`, import.meta.url), 'utf8')).join('\n');
    for (const part of ['breeding programme', 'into a breeding group', 'no place in a breeding group', 'on contraception', 'not breeding', 'and it leads its group: only the leaders breed', 'too old to breed', 'infertile', 'harem: one breeding male per habitat', 'one breeding female here: room for', 'the game allows', 'does not lead its pack',
        'in this habitat', 'best here', 'weaker genes than the rest of the herd', '0% fertility genes', 'surplus', 'goes with its mate', 'it led its pack: a better pair leads now', 'it would lead its pack (the eldest leads)', 'to lead a pack (only the leaders breed)',
        'it left there lately', 'the trade centre is full', 'stays until grown up', 'the last breeder of its sex stays', 'carries the best', 'the last carrier of the best', 'the best pair for a 100% young', 'whose young can be 100% in', 'strand the pairs lack', 'stays with its mother',
        'the breeding season is on', 'the breeding season starts within a month', 'and its change goes with', 'its new leaders could not breed in it', 'groups change their breeding leaders in one run', 'than the game allows (']) assert.ok(src.includes(part), part);
});
