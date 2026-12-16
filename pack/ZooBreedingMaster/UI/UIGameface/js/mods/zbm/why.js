// Zoo Breeding Master: a run card's Why (spec 5.4): each reason in a few words for the row, and in full for its tooltip.
// Pure (Node tests). The reasons are the planner's own and stay as they are in the run's record (kinprogramme.js, kincull.js,
// kinautocore.js, kinstrands.js, explain.js); this reads them, with what the record has of the move: the mates, their young,
// who else the run moves. A reason it doesn't know is shown as the planner words it.
import { Sex } from './kincore.js';
import { chanceText } from './kinstrands.js';
import { capital } from './words.js';

const pct = v => `${Math.round(v * 100)}%`;
const PRONOUNS = {
    [Sex.Male]: { he: 'he', him: 'him', his: 'his', one: 'male', many: 'males' },
    [Sex.Female]: { he: 'she', him: 'her', his: 'her', one: 'female', many: 'females' },
};
const IT = { he: 'it', him: 'it', his: 'its', one: 'animal', many: 'adults' };
const wordsFor = sex => PRONOUNS[sex] || IT;
const mateOf = sex => wordsFor(sex === Sex.Male ? Sex.Female : sex === Sex.Female ? Sex.Male : null);
const count = (n, one, many = `${one}s`) => `${n} ${String(n) === '1' ? one : many}`;

// "Zaid, Yonas and Bakari", "Zaid, Yonas and 3 more": at most `most` of them
export function namesText(names, most = 6) {
    const some = names.length > most ? names.slice(0, most).concat(`${names.length - most} more`) : names;
    return some.length > 1 ? `${some.slice(0, -1).join(', ')} and ${some[some.length - 1]}` : some[0] || '';
}

// a move's pair's young, or '': "their young average 84%, 96% at best", "their young average 84%, and 1 in 16 is 100%"
const youngOf = (m, verb = 'average') => (m.offspring == null ? ''
    : `their young ${verb} ${pct(m.offspring)}, ${m.chance > 0 ? `and ${chanceText(m.chance)} is 100%` : `${pct(m.top)} at best`}`);
const after = (text, more) => (more ? `${text}: ${more}` : text);

const HERD = 'The move is for the herd as a whole: its family lines, the make-up of its groups and their room';
const full = place => `${place} had more adults than the room kept for them`;        // the setting "Room kept for adults"
const FIRST = 'Thin out sends the old and the infertile away first, so that there is room for breeders and young';

// thinned out for its genes. The planner says "weaker" of every one it ranks by them; with little room kept, those above the
// herd's average go too
const weaker = (place, p, own, than, whose) => (Number(own) < Number(than)
    ? [`Weaker genes: ${own}%`, [`${full(place)}, and the weakest go first`, `${capital(p.his)} four genes average ${own}%, ${whose} ${than}%`]]
    : ['Over the room for adults', [full(place), `${capital(p.his)} four genes average ${own}%, but the ones who stay have better genes or are needed`]]);

// [what the planner says, (x, its match) -> [the row's words, the tooltip's sentences]]. x: { p (the animal's pronouns), He, to,
// from, there (what it does instead of staying), m (the move), run }
const MOVES = [
    [/^To breed with (.+?)(?: or \d+ others?)?(?:, from ([\d.]+) years old)?$/, ({ p, to, m }, [, name, from]) => {
        const others = (m.mates || []).slice(1);
        return [`To breed with ${name}`, (from ? [`${name} is still too young: ${mateOf(m.sex).he} breeds from ${from} years old`, capital(youngOf(m, 'will average'))]
            : [after(`${name} is ${p.his} ${others.length ? 'best ' : ''}mate in ${to}`, youngOf(m))]).concat(others.length ? `Other mates there: ${namesText(others)}` : [])];
    }],
    [/^too young until ([\d.]+) years$/, ({ He }, [text, from]) => [text, [`${He} breeds from ${from} years old`, 'The plan settles an animal in its group up to half a year before that']]],
    [/^makes room in (.+)$/, ({ He, to, from, run }, [text]) => {
        const come = run.moves.filter(x => x.to === from).map(x => x.name);
        return [text, [`${He} has no mate in ${to}`, `In this run ${namesText(come, 4) || 'others'} ${come.length === 1 ? 'comes' : 'come'} to ${from}`]];
    }],
    [/^breeding programme$/, ({ He, to }, [text]) => [text, [`${He} has no mate in ${to} yet`, HERD]]],
    [/^from the trade centre into a breeding group$/, ({ He, to }) => ['Into a breeding group', [`${He} waited at the trade centre, and has no mate in ${to} yet`, HERD]]],
    [/to lead a pack \(only the leaders breed\)(?:, from ([\d.]+) years old)?$/, ({ p, to, m }, [, from]) => ['To lead a pack', [`Only a pack's leaders breed, and ${p.he} is to lead the one in ${to}`,
        m.mates && after(`${capital(p.his)} ${m.mates.length > 1 ? 'best ' : ''}mate there is ${m.mates[0]}`, youngOf(m, from ? 'will average' : 'average')),
        from && `One of the two is still too young: they breed from ${from} years old`]]],
    [/^it led its pack: a better pair leads now/, ({ He, p, from, there }) => ['A better pair leads', [`${He} led the pack in ${from}, and only a pack's leaders breed`, `A better pair leads it now, so ${p.he} ${there}`]]],
    [/^it would lead its pack \(the eldest leads\)/, ({ p, from, there }) => ['A better pair leads', [`The eldest lead a pack, and in ${from} ${p.he} would be one of them`, `A better pair is to lead it, so ${p.he} ${there}`]]],
    [/^no place in a breeding group$/, ({ p }, [text]) => [text, [`The plan found no group that gains from ${p.him}: they are full, have enough ${p.many}, or hold ${p.his} close kin`]]],
    [/^over the group make-up \((on contraception|not breeding)\)$/, ({ He, p, from }, [, how]) => ['Over the group make-up',
        [`${He} ${how === 'not breeding' ? 'doesn\'t breed' : 'is on contraception'}`, `Beside its breeders the group in ${from} has no place for ${p.him}`]]],
    [/^young: back to its (mother|father)'s habitat$/, ({ He, p }, [, parent]) => [`Back to ${p.his} ${parent}`, [`${He} is young and was at the trade centre`, `${He} goes to the habitat ${p.his} ${parent} lives in`]]],
    [/^young: back to its habitat$/, ({ He, p }) => [`Back to ${p.his} habitat`, [`${He} is young and was at the trade centre`, `${He} goes back to the habitat ${p.he} came from`]]],
    [/^young: back to a habitat$/, ({ He }) => ['Back to a habitat', [`${He} is young and was at the trade centre`, `${He} goes to the habitat with the most room`]]],
    [/^too old to breed, and it leads its group/, ({ He, p, from }) => ['Too old to breed', [`${He} is too old to breed, and leads the group in ${from}`, `Only the leaders breed, so ${p.he} keeps the others from it`]]],
    // Thin out
    [/^Thin out: too old to breed$/, () => ['Too old to breed', [FIRST]]],
    [/^Thin out: infertile$/, () => ['Infertile', [FIRST]]],
    [/^Thin out: an extra male \(harem: one breeding male per habitat\)$/, ({ from }) => ['An extra male', ['A harem has one breeding male in a habitat', `A better one stays in ${from}`]]],
    [/^Thin out: an extra male \((?:one breeding female here|\S+ ♂ : \S+ ♀): room for (\d+) breeding/, ({ from }, [, n]) => ['An extra male',
        [`Its make-up gives ${from} room for ${count(n, 'breeding male')}`, n === '1' ? 'A better one stays' : 'Better ones stay']]],
    [/^Thin out: an extra (male|female) \(the game allows (\d+) adult \S+ in (.+)\)$/, ({ from }, [, sex, n, group]) => [`An extra ${sex}`, [`The game allows ${count(n, `adult ${sex}`)} in ${group}, and ${from} had more`]]],
    [/^Thin out: (fertile for .+ more), and it does not lead its pack/, ({ He, p }, [, text]) => [text, [`${He} doesn't lead ${p.his} pack, so ${p.he} doesn't breed in it, and is ${text}`, `${He} goes while ${p.he} can still be traded`]]],
    [/^Thin out: (fertile for .+ more)$/, ({ p, from }, [, text]) => [text, [`${full(from)}, and ${p.his} breeding years end soon`]]],
    [/^Thin out: related to (\d+) in this habitat$/, ({ He, from }, [, n]) => [`Related to ${count(n, 'other')}`, [full(from), `${He} is close kin to ${count(n, 'other')} there`]]],
    [/^Thin out: weaker genes \((\d+); best here (\d+)\)$/, ({ from, p }, [, own, best]) => weaker(from, p, own, best, 'the best there')],
    [/^Thin out: weaker genes than the rest of the herd \((\d+); herd average (\d+)\)$/, ({ p }, [, own, herd]) => weaker('The herd', p, own, herd, 'the herd\'s')],
    [/^Thin out: (0% fertility genes)$/, (x, [, text]) => [text, ['Thin out sends those away from every habitat, full or not']]],
    [/^Thin out: surplus$/, ({ from }) => ['Over the habitat\'s room', [full(from)]]],
    [/^Thin out: goes with its mate (.+) \(bonded pairs stay together\)$/, (x, [, name]) => [`Goes with ${name}`, [`${name} goes too, and bonded pairs stay together`]]],
];

// the same for an animal held back; at: where it stays
const HELD = [
    [/^it left there lately$/, ({ p }) => ['Left there lately', [`The plan had ${p.him} go back to a habitat ${p.he} left less than a year ago`]]],
    [/^the trade centre is full$/, ({ He }, [text]) => [text, [`${He} was to go to the trade centre, which has no room`, 'The next run plans it again']]],
    [/^young: stays until grown up$/, ({ p }) => ['Stays until grown up', [`The plan has no place for ${p.him} in a group, but the young are never sent to the trade centre`]]],
    [/^the last breeder of its sex stays$/, ({ He, p }) => [`The last breeding ${p.one}`, [`${He} is the last breeding ${p.one} in the habitats, so ${p.he} isn't sent to the trade centre`]]],
    [/^carries the best (\w+) strand \((\d)\/6\)$/, ({ He, p }, [, gene, n]) => [`Carries the best ${gene} strand`, [`Parents pass their strands on whole, and the herd's best for ${gene} is ${n} out of 6`, `${He} is one of two kept for it, so ${p.he} isn't sent to the trade centre`]]],
    [/^the last carrier of the best (\w+) strand \((\d)\/6\)$/, ({ He, p }, [, gene, n]) => [`Last with the best ${gene} strand`, [`Parents pass their strands on whole, and the herd's best for ${gene} is ${n} out of 6`, `${He} is the last to carry it, and without ${p.him} it would be gone`]]],
    [/^the best pair for a 100% young \((.+) × (.+), (1 in .+)\)$/, (x, [, a, b, chance]) => ['Best pair for a 100% young', [`${a} and ${b} have the best chance of a young with 100% in all four genes: ${chance}`, 'Neither is sent to the trade centre']]],
    [/^held: the only (male|female) whose young can be 100% in (\w+)$/, (x, [, sex, gene]) => [`Needed for 100% ${gene}`, [`Only one ${sex}'s young can be 100% in ${gene}`, `${sex === 'male' ? 'He and his' : 'She and her'} mate stay until a young of theirs carries it on`]]],
    [/^held: brings the 6\/6 (\w+) strand the pairs lack$/, ({ He, p }, [, gene]) => [`Needed for 100% ${gene}`, [`${He} or ${p.his} mate carries a ${gene} strand of 6 out of 6, which the other pairs lack`, 'The two stay until a young of theirs carries it on']]],
    [/^stays with its mother$/, ({ p }) => [`Stays with ${p.his} mother`, [`${capital(p.he)} was to go along with ${p.his} mother, who stays`]]],
    [/^its group breeds: the breeding season is on$/, ({ at }) => ['Breeding season', [`The group in ${at} breeds now, and stays together until the breeding season is over`]]],
    [/^its group breeds: the breeding season starts within a month$/, ({ at }) => ['Breeding season soon', [`The breeding season starts within a month, and the group in ${at} stays together until it is over`]]],
    [/^its group breeds this season, and its change goes with (.+)'s$/, (x, [, where]) => ['Breeding season', [`The move goes with a change in ${where}, whose group breeds this season`, 'Both wait until the season is over']]],
    [/^its group breeds this season: its new leaders could not breed in it$/, ({ at }) => ['Breeding season', [`The group in ${at} breeds this season, and new leaders couldn't breed in it`, 'It changes once the season is over']]],
    [/^at most (\d+) groups? change/, ({ p }, [, n]) => ['Left for the next run', [`At most ${count(n, 'group changes', 'groups change')} breeding leaders in one run`, `The next run plans ${p.his} move again`]]],
    [/^(.+) would hold more adult (males|females) than the game allows \((\d+)\)$/, ({ p }, [, where, sex, n]) => [`Too many ${sex} in ${where}`, [`With ${p.him}, ${where} would hold more adult ${sex} than the game allows (${n})`]]],
];

// note: what became of the move, told first
function read(rules, why, x, note = '') {
    const text = String(why || '');
    let row = text, sentences = [];
    for (const [pattern, say] of rules) {
        const match = text.match(pattern);
        if (!match) continue;
        [row, sentences] = say(x, match);
        break;
    }
    row = capital(row);
    const lines = (note ? [capital(note)] : []).concat(sentences.filter(Boolean));
    if (note && !sentences.length) lines.push(row);
    return { row: note ? `${capital(note)} · ${row}` : row, full: lines.length ? lines : null };
}

// a move's reason: { row, full: [sentence] (null: the row says it all) }
export function whyOf(run, m) {
    const p = wordsFor(m.sex);
    return read(MOVES, m.why, { p, He: capital(p.he), to: m.to, from: m.from, there: m.to === 'Trade centre' ? 'goes to the trade centre' : 'joins another', m, run }, m.note);
}
export function heldWhyOf(h) {
    const p = wordsFor(h.sex);
    return read(HELD, h.why, { p, He: capital(p.he), at: h.at });
}
