# Zoo Breeding Master: player guide

Zoo Breeding Master plans each species' breeding groups across its habitats, and moves the animals when you say so or by itself. To install it, see the [README](../README.md#install).

[Planning](#planning) · [Runs](#runs) · [Auto](#auto) · [Herd figures](#herd-figures) · [Thin out](#thin-out) · [Animal Storage](#animal-storage) · [Settings](#settings)

Open it with the heart button in the zoo's left toolbar.

<img src="images/heart-button.png" width="260" alt="The heart button, labeled Zoo Breeding Master">

Pick a species on the left. Its runs are in the middle, its settings on the right. Exhibit animals and shoals aren't included.

<img src="images/species.png" width="860" alt="The Common Hippopotamus in Zoo Breeding Master: its Auto runs, herd figures, last run, earlier runs and settings">

## Planning

A run looks for the layout of a species whose pairs score highest. A pair's score is its offspring's expected gene average, times its chance of conception, times how long both can still breed. Moves and split mates lower the total. Close kin that could breed are kept apart.

| Breeding goal | Aims for |
|---|---|
| Push the ceiling (default) | The most offspring with 100% in all four genes. While no pair can have one, the highest average, keeping the only carriers of a needed gene with a mate |
| Average young | The highest expected average |

Groups follow the game's rules for the species, such as pairs, harems, or packs where only the leaders breed. **Make-up** overrides them.

## Runs

Press **Run program**. The plan's card shows every move. Nothing moves until you press **Move now**. **Discard** drops the plan.

<img src="images/run.png" width="760" alt="A run's card: seven hippos moved, with the reason for each">

| Figure | Meaning |
|---|---|
| Average young | Expected gene average of the offspring, over all breeding pairs |
| Best young possible | The highest average a pair's offspring can have. 1 in N is the best pair's chance of 100% in all four genes |
| Close-kin pairs | Breeding pairs that are close kin |
| Breeding pairs | Pairs that can breed and share a habitat |
| Why | The reason for the move. Point at it for the full text |

If the animals, habitats or settings in a plan have changed, **Plan again** replaces **Move now**.

Animals move one at a time, while the zoo is running. **Stop** ends the run after the current move and undoes nothing. **Earlier runs** keeps the species' history. The oldest runs lose their details first.

Breeders without a place in a group go to the trade center, except the last breeder of each sex and, under Push the ceiling, the animals a 100% offspring depends on. In a Franchise, animals there are in your Animal Storage. These are never moved:

- animals ticked in **Hands off**
- pregnant animals
- animals already being moved

Juveniles are never sent to the trade center. In species whose leaders breed in a season, runs keep the leaders together from a month before it until it ends, unless the group's females are all pregnant.

## Auto

**Auto** runs a species by itself, without review, also while the page is closed. The first run starts at once, or a minute after the zoo loads. The next one is due **Run every** after the last ended. Species take turns.

Auto leaves an animal alone for a year after a run moved it, except to meet the game's limit for a sex or to replace a leader too old to breed. **Run now** starts a run early.

<img src="images/auto-runs.png" width="760" alt="The Auto runs timeline for twelve species">

**All species** shows every species' Auto runs. Click a run for its card.

## Herd figures

<img src="images/herd-figures.png" width="760" alt="Full genes, Expected young, and Chance of a 100% young for the hippos">

The figures cover the herd as it is now, without close kin.

| Box | Meaning |
|---|---|
| Full genes | The share of the herd's Vitality and Longevity strands with six good letters. [Genes and strands](https://github.com/bendoerr-planetzoo2-mods/GeneLensMaster/blob/main/docs/player-guide.md#genes) explains them |
| Expected young | Expected gene average of the offspring: all pairs, the highest pair and the lowest |
| Chance of a 100% young | Up to five pairs, those most likely to have offspring with 100% in all four genes. Mutation isn't counted. It spoils about 1 in 5 |

## Thin out

Thin out sends surplus adults to the trade center, so that young have room. It runs before each plan while **Thin out first** is on, or alone with **Thin out now**. On Auto, **Thin out now** acts without review.

Adults leave when they exceed **Room kept for adults**, in this order:

1. adults that can't breed
2. males beyond the make-up
3. the weakest genes

These leave even when there is room: adults with 0% Fertility, adults beyond the game's limit for their sex, and pack members that will soon be too old to breed.

Each habitat keeps its best male and two best females, or its pack's leaders.

## Animal Storage

**Bring from storage** brings a species' stored adults to the zoo's trade center, where runs can use them. Your screen goes to Animal Storage and back. Animals on the Market stay. It works only in an online Franchise. Adults sent away since you opened the zoo aren't counted until you open it again.

<img src="images/find-a-habitat.png" width="360" alt="Find a habitat, under Send to Zoo in the storage panel">

**Find a habitat**, in Animal Storage, sends the selected animals to the zoo and moves each to the first of these that the game allows and a keeper can reach:

1. its own habitat
2. a habitat with a parent
3. a habitat with its species
4. any other habitat

It ignores the **Habitats** setting. An animal without a habitat stays in the trade center.

## Settings

Each species has its own settings in each zoo.

| Setting | Effect | Options | Default |
|---|---|---|---|
| Auto | See [Auto](#auto) | On, Off | Off |
| Habitats | The only habitats runs move animals into | Any | Where the species lives |
| Breeding goal | See [Planning](#planning) | Average young, Push the ceiling | Push the ceiling |
| Run every | Zoo time between Auto's runs | 1, 3 or 6 months, 1 year | 3 months |
| Room kept for adults | Share of the habitats' room for adults. The rest is for young | Core (best breeders only), Strict 55%, Lean 70%, Balanced 85%, Full 100% | Balanced |
| Trade center breeders | Runs may use breeders waiting there | On, Off | On |

**More settings**

| Setting | Effect | Options | Default |
|---|---|---|---|
| Make-up | Males to females in each group | The game's, 1:1 to 1:5, Harem, 2:1, 3:1, One female, Mixed | The game's |
| Hands off | Animals runs never move | Any | None |
| Moves | How much a move must gain | Fewest, Fewer, Balanced, Best genetics (any gain) | Best genetics |
| Thin out first | See [Thin out](#thin-out) | On, Off | On |

**Advanced**

| Setting | Effect | Options | Default |
|---|---|---|---|
| Split a bonded pair | How much splitting mates that would mourn counts against a plan. High and Never apply to Thin out too | Free, Low, Normal, High, Never | Normal |
| Who counts as related | Family tree: all close kin. Young's genes: parents, young and siblings, and other close kin only if their offspring would average under 50% in Fertility or Immunity | Family tree, Young's genes | Family tree |
| Close kin from | The most distant close kin: 1/4 siblings, 1/8 grandparents, aunts and uncles, 1/16 first cousins, 1/32 a first cousin's young | 1/4, 1/8, 1/16, 1/32 | 1/16 |
| Related pairs together | Whether close kin that could breed may share a habitat. Avoid: only for a large gain | Never, Avoid, Allow | Never |
| Spare adults | Adults that don't breed and exceed the make-up | Trade center, Leave them | Trade center |
| Join a settled group | How much adding an animal where its species already lives counts against a plan | As Moves, Free, Low, Medium, High | As Moves |
| Habitat room | Whether a plan may exceed a habitat's room. Soft: only for a large gain | Strict, Soft, Ignore | Strict |
| Group make-up limit | Whether a plan may exceed the make-up or the game's limit for a sex | Strict, Soft, Ignore | Strict |
| Mix of family lines | How much several family lines in a habitat count, for unrelated mates later | Off, Small, Medium, Large | Small |
| Strand bonus | How much the herd's best Vitality and Longevity strands count while rare | Off, Low, Medium, High | Off |
| Cost of a move | Replaces Moves with a fixed cost | As Moves, Free, Tiny, Low, Medium, High, Very high | As Moves |

The gear opens the settings for every zoo.

| Setting | Effect | Options | Default |
|---|---|---|---|
| Classic search | The longest a plan searches | Quick 1.5 s, Standard 6 s, Long 20 s, Very long 60 s | Standard |
| Optimizer for Manual runs | Deep searches longer for a better plan. Auto always uses Classic | Classic, Deep | Classic |
| Deep search | The longest a Deep plan searches | Quick 2 min, Standard 10, Thorough 20, Extreme 120, Marathon no limit, Custom | Standard |
| Custom: starts | Searches from a new start | 1 to 4096 | 16 |
| Custom: effort | Length of each search | 0.5 to 8 | 1 |
| Custom: repair | Improves each result exactly, part by part | Off, Light, Strong | Light |
| Custom: minutes | The time limit | 1 to 480, No limit | 30 |
| Custom: stop after rounds with no gain | Rounds of 4 starts without a better plan | Off, 1, 2, 4, 8 | Off |
| Advanced: plan with stored animals | Runs may fetch breeders from Animal Storage, Auto's too, for species with Trade center breeders on. Your screen goes there and back | On, Off | Off |
| Seconds between actions | The wait between moves. Shared by all BEAST mods | 1 to 10 | 1.5 |
