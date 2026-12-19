// Zoo Breeding Master: what the settings and the figures mean, in tooltips (spec 3.5). As brief as it can be and still exact:
// nothing the name already says, so a choice that speaks for itself has none. Pure (Node tests).
import { FILL_STEPS } from './kincull.js';

const ROOM = Object.fromEntries(FILL_STEPS.map(f => [f.id, f.fill ? `${Math.round(f.fill * 100)}% of the room` : 'Only each habitat\'s best breeders']));

// whom Thin out sends away from a habitat with room too (kincull.js): on Auto no plan shows it first
const THIN_ALWAYS = 'Even with room: 0% Fertility, too many of a sex, pack members soon too old to breed';

// a setting, by its key (settings.js); a list: a line each
export const SETTING_TIPS = Object.freeze({
    on: 'Runs the program by itself, also with this page closed',
    habitats: ['Runs move animals only into these', 'Until you change the list, it follows where they live'],
    every: 'Park time between Auto\'s runs',
    fill: 'Thin out sends adults beyond this share of the habitats\' room to the trade center. The rest is for young',
    trade: 'Runs may bring in breeders waiting at the trade center',
    ratio: 'Males to females in each breeding group',
    pins: 'Runs never move the animals ticked here',
    step: 'How much a move must gain to be made',
    thin: ['Each run first sends adults beyond Room kept for adults to the trade center', THIN_ALWAYS],
    'tune.bondBreakCost': 'How much splitting mates who would mourn counts against a plan',
    'tune.kinRule': 'Which pairs a plan keeps apart',
    kin: 'The most distant relation that counts as close kin',
    'tune.relatedPenalty': 'Whether close kin that could breed may share a habitat',
    'tune.spareOut': 'What happens to adults that don\'t breed and exceed the make-up',
    'tune.outsiderCost': 'How much adding an animal where its species already lives counts against a plan',
    'tune.overCapacityPenalty': 'Whether a plan may put more adults in a habitat than it has room for',
    'tune.structurePenalty': 'Whether a plan may exceed the make-up or the game\'s limit for a sex',
    'tune.lineBonus': 'How much a plan favors several family lines in a habitat, for more unrelated mates later',
    'tune.strandBonus': 'How much a plan favors young with the herd\'s best Vitality and Longevity genes while those are rare',
    'tune.moveCost': 'How much a move must gain to be made, whatever Moves says',
});

// a setting's choices, by their ids
export const CHOICE_TIPS = Object.freeze({
    'tune.goal': {
        default: 'Pairs for the highest four-gene average in the young',
        ceiling: ['Pairs for the most young with 100% in all four genes', 'While no pair can have one, pairs for the average and keeps a needed gene\'s only carriers with a mate'],
    },
    fill: ROOM,
    ratio: {
        auto: 'What the game gives for the species',
        '1:*': 'One male, any number of females',
        '*:1': 'One female, any number of males',
        mixed: 'Any number of each; a female breeds with her best unrelated male',
    },
    step: { 0: 'Only large gains', 1: 'Only clear gains', 2: 'All but small gains', 3: 'Any gain' },
    'tune.bondBreakCost': { high: 'Thin out also sends unpaired animals first', never: 'Thin out also sends mates only together' },
    'tune.kinRule': {
        default: 'All close kin',
        genes: ['Parents, young and siblings always', 'Other close kin only if their young would average under 50% in Fertility or Immunity'],
    },
    kin: {
        0.25: 'Parents, young and siblings',
        0.125: 'Also grandparents, aunts and uncles',
        0.0625: 'Also first cousins',
        0.03125: 'Also a first cousin\'s young',
    },
    'tune.relatedPenalty': { avoid: 'Only for a large gain' },
    'tune.outsiderCost': { default: 'Free at Best genetics, else Low' },
    'tune.overCapacityPenalty': { soft: 'Only for a large gain' },
    'tune.structurePenalty': { soft: 'Only for a large gain' },
});

export const THIN_TIP = ['Sends adults beyond Room kept for adults to the trade center', THIN_ALWAYS];
export const PARTNER_TIP = 'Breeders without a mate in the last plan';

// a run's figures (card.js figuresOf), and a move's
export const FIGURE_TIPS = Object.freeze({
    'Average young': 'Expected four-gene average in the young, over all breeding pairs',
    'Best young possible': ['Highest four-gene average a pair\'s young can have', '1 in N: the best pair\'s chance of a young with 100% in all four'],
    'Close-kin pairs': 'Breeding pairs that are close kin',
    'Breeding pairs': 'Pairs that can breed and share a habitat',
});
// which pairs the pane above a species' runs counts (ceiling.js pairsOf)
const PAIRS_TIP = 'Pairs that share a habitat, not close kin; bonded mates only with each other';
// the pane above a species' runs (ceiling.js). of: how many of the herd have both genes full, one, none; null: not known yet
export const CEILING_TIPS = Object.freeze({
    full: (label, of) => [`Share of the herd's ${label.replace('Full ', '')} genes that are full; each animal has two`]
        .concat(of ? `Both full (100%): ${of.both} · one: ${of.one} · none: ${of.none}` : []),
    pairs: ['100% in all four genes, the likeliest pairs first', PAIRS_TIP],
    out: ['Ruled out: none of the pair\'s young can be 100% in that gene', 'Counted among the pairs with genes known', 'Fertility and Immunity: the young\'s two genes must differ at all six places'],
});
// the pane's Expected young rows (ceiling.js), by name. Average: of how many pairs with genes (null: not known yet); the
// others: the pair, { names, place } or null
const pairWords = p => (p ? [`${p.names}, ${p.place}`] : []);
export const YOUNG_TIPS = Object.freeze({
    Average: n => [`Expected four-gene average in the young, over ${n == null ? 'the' : n} pair${n === 1 ? '' : 's'} with genes known`, PAIRS_TIP],
    Highest: p => pairWords(p).concat('The pair with the highest expected four-gene average in its young'),
    Lowest: p => pairWords(p).concat('The pair with the lowest expected four-gene average in its young'),
});
export const MOVE_TIPS = Object.freeze({
    average: 'Expected four-gene average in the young with its best mate there',
    best: ['Highest four-gene average those young can have', '1 in N: the chance of a young with 100% in all four'],
});
