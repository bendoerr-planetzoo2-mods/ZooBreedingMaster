# Zoo Breeding Master: spec (2026-12-15)

Status: draft 14: Find a habitat for animals sent from Animal Storage, PZ2QoL's as it is (8.5). Draft 13 was the herd's figures for every species in the game's management look (6.6), draft 12 how near a species is to young with 100% in all four genes (6.6), draft 11 tooltips that say what the settings and figures mean (3.5), draft 10 a species keeping to the habitats it lives in, and its habitats up front (7.2), draft 9 planning with stored animals in full (8.4), draft 8 how stored animals are brought (8.2), draft 7 Thin out now (9.1), draft 6 how Auto runs (4.12), its fixed rules (7.7), what the timeline's waits are (6.3), a reason in full on hover (5.4). Draft 5 was a plan that goes out of date (4.8), no quarantine step (7.6) and the moves in ZBM itself (11.1). Draft 4 was the main page's agreed look (3.4, 5.2 to 5.4, 6.3, 6.5). Every question is answered (section 15). Built from the owner's ideas and answers of 2026-12-14 and 2026-12-15 (notes `2026-12-14_zbm-ideas.md`), the design brief and its decisions (`2026-12-14_zbm-design-brief.md`), the audit of every PZ2QoL breeding option (`2026-12-14_zbm-options-audit.md`) and the mock-ups (section 16).

## 1. Bottom line

1.1. Zoo Breeding Master (ZBM) is the breeding mod for BEAST. It keeps PZ2QoL's breeding algorithm, which the owner tuned, and gives it a new UI. It replaces PZ2QoL's Species board and Breeding window; with it, PZ2QoL can be retired (phase 4 plan, part C).

1.2. **What it is for:** see at a glance what Auto mode is doing, has done and will do, and why, across all species; set each species up; run the programme by hand for a species that isn't on Auto.

1.3. **Pieces:**

| Piece | What it does | Where | From PZ2QoL |
|---|---|---|---|
| The way in | Opens the main page | A button in the zoo's left toolbar | The launcher |
| Main page, All species | A timeline of Auto runs across species; the picked run's card | A BEAST page in the zoo | New |
| Main page, one species | Its runs as cards, newest first | The same page | New |
| Run card | One run: before and after figures, every move with its reason | Both views | New (data from Auto mode's run output) |
| Programme panel | All species: what runs, what's next, what waits. One species: its Auto, settings, Bring from storage, Thin out | The page's right side | Replaces the Species board's toolbar and the Breeding window's settings |
| The breeding algorithm | Plans, Auto mode, Thin out, strands | Unchanged | Kept as it is (section 10) |
| Find a habitat | Sends the selection from Animal Storage to the zoo and puts each animal in the best habitat for it, one at a time | A button under the game's Send to Zoo; a card in the zoo | Kept as it is (8.5) |

1.4. **Dropped:** the Species board's habitat columns and drag and drop, moving animals by hand, the Kin planner, kin badges, inbreeding alerts and their mutes, Find a mate, Compare Mates, Genealogy, Market picks, Thin out's extra board choices (9.3), and options that don't change plans (7.6). PZ2QoL's saved data is not imported: ZBM starts fresh in every zoo.

1.5. **Judged by what the owner chases:** every run shows the average young and the best young possible, with "1 in N" when that is 100%. An average alone hides the top young. The chance of a 100% young isn't a figure of its own: in 10 of the 13 species of the owner's largest zoo no pair can make one, so it would read "none".

## 2. The way in

2.1. A button in the zoo's left toolbar, where the game keeps its own tools and PZ2QoL kept its launcher. It opens the main page on All species.

2.2. ZBM works only in a zoo: the herd and moves exist only there. Animal Trading & Storage is the hub, where the zoo's calls stop. Bring from storage (8.2) passes through the hub and back; Find a habitat (8.5) starts there.

2.3. Reading stored animals needs an online Franchise (8.4).

## 3. Main page

3.1. **Layout:** a BEAST page, at most 98rem wide, in Trade Center Master's look ("The Keeper's Ledger", BEAST `DESIGN.md`).

| Region | Width | Holds |
|---|---|---|
| Species list | 15rem | Market Insights' species list component: search, All species, then the groups below |
| Middle | The rest | All species: the timeline (6), then the picked run's card (5). One species: a one-lane strip (6.5), then its run cards, newest first |
| Programme panel | 22rem | 3.4 |

3.2. **Species list groups,** each row the species' picture, name, status and herd size:

| Group | Species | Status line |
|---|---|---|
| Moving animals | The species whose run is moving animals now, Auto or Manual (4.5) | "22 of 43" |
| On Auto | Species with Auto on | "next Summer"; when its turn has come, "waits its turn", "waits for Kito" (an animal on the move) or "planning" |
| Manual | Species in the zoo with Auto off | "last Autumn", or "no runs yet" |

3.3. All species is the first row: how many are on Auto, and the zoo's animals. The list shows only species with animals in this zoo, and not those kept as one group (shoals).

3.4. **Programme panel,** under how much of the storage is used: a bar and "219/250", in every view, red once full, as no run can send an animal away then. Outside Franchise it is the trade centre's. The game is asked every 10 s.

| View | Holds |
|---|---|
| All species | Running (species, n of N, or "planning"; Stop is on its card); Next (the next two runs, "Now" when their turn has come); Waiting (the species and the animal on the move, or the breeding season); Breeders with no unrelated partner (3.6); In storage (adults, species); Bring all from storage |
| One species on Auto | Auto switch and the next run's date; Run now; the settings up front (7.2); herd facts (adults, growing up, habitats, in the trade centre, in storage, no unrelated partner); Bring N from storage; Thin out now; More settings |
| One Manual species | Auto switch; Run programme; the settings up front; herd facts; Bring N from storage; Thin out now; More settings |
| More settings | In the panel's place, with a back button: 7.3, then 7.4 under Advanced |

3.5. Text on screen is data and labels only: no explanations or narration (BEAST `DESIGN.md`). What a name can't say is in its tooltip (`tips.js`):

| Rule | |
|---|---|
| What has one | Each setting and each of its choices, Thin out now, No unrelated partner, a run's figures and the same columns |
| The words | As brief as possible and still exact, at most two lines. Nothing the name, or another tooltip, already says: "1 month" has none |
| Where | Left of the panel, level with the control, so it covers none of the choices. Elsewhere under what it is of |

3.5a. **Spelling:** the page has the game's US English, "program" and "center", whatever the planner's reasons and older runs say.

3.6. **Breeders with no unrelated partner:** per species, how many breeders have nobody to breed with in the zoo but close kin: the planner's own count, from the species' last plan. These are the species that need new animals.

## 4. Runs

4.1. **A run** is one pass of the programme for one species: Thin out first when the species' setting says so, then the programme, then the moves. Four kinds:

| Kind | Started by | Review before moves |
|---|---|---|
| Auto run | Auto mode's schedule (Run every, 7.2) | No |
| Run now | The player, on a species on Auto: Auto's next run, started early | No |
| Manual run | The player, on a Manual species: Run programme | Yes: the card shows "Planned, nothing moved yet" with Move now and Discard |
| Thin out | The player, on any species: Thin out now, Thin out without the programme (9.1) | As the species: none on Auto, the plan first on a Manual one |

4.2. **Auto and Manual don't mix:** a species on Auto has no Run programme, only Run now. Turning Auto on drops a plan waiting for Move now. Turning it off ends its run after the move in hand, and keeps the species' runs and settings.

4.3. **A run's record** (kept per zoo, 12):
- species, kind, park date (season and year), wall-clock start and end;
- the figures before and after (5.2);
- every move: animal, from, to, stage (Thin out or programme), reason (5.4), and whether it moved, failed or was stopped;
- every held animal and why (the planner's `held`);
- the planner's notes and waits (leader changes, the season hold);
- how it ended: done, done with no moves, stopped, refused by the game.

4.4. **Length:** a run's length is wall-clock time, start to end, shown on its card ("took 6 min", "4 min so far"). Park time is not used for it. A run lasts about a day of park time, too short to show as a width on a year-long timeline, so its length is never drawn there.

4.5. **One run at a time across species,** as in PZ2QoL. Others wait their turn; the panel shows the order.

4.6. **Stop** ends that run after the move in hand; a species on Auto stays on it, and its next run comes at its usual time. The moves not made stay on the card as not made. An animal already on its way arrives.

4.7. **Manual run:** Run programme shows "Planning…" while the search runs (up to about 6 s, the Standard search), then the plan as a run card marked "Planned, nothing moved yet", how many moves, with Move now and Discard. Discard keeps nothing. Move now runs the moves as any run.

4.8. **A plan goes out of date** when something it uses changes: an animal it moves has moved, gone, or become pregnant; a habitat it moves animals into has gained or lost adults, or another species has come into it; for Thin out, the same of a habitat it takes animals from; or the species' settings have changed. Its card then says what changed, and Plan again takes the place of Move now. Other changes in the zoo leave it as it is. Each species keeps its own plan, so several can wait.

4.9. **Move now while another run is moving animals:** the plan waits its turn, and its card says for which species. When its turn comes it is checked once more (4.8).

4.10. **Estimates:** a plan made without one of the game's facts (the species' rules, its conception table, the room of a habitat the species lives in or goes to, the age of a stored animal it fetches, which animals are in storage) says on its card which, as PZ2QoL's panel did.

4.11. **A move the game refuses** is marked on its row with the game's reason, and the run goes on. A run whose every move was refused ends as refused.

4.12. **Auto never asks.** It is there so that the player needn't think about it: no plan to look over, no notice, no warning, no state that waits for a press. What it did is told afterwards, on the timeline and the run cards.

| Rule | What happens |
|---|---|
| Auto is turned on | Its first run starts at once, or a minute after the zoo loaded (the game is still measuring the habitats) |
| A run ends | The next comes one Run every later, by the park's calendar |
| Several are due | One at a time: a species Run now was pressed for first, then the earliest date. A Manual run with moves to make goes before them |
| An animal of the species is on the move | The species keeps its turn and the next one goes first |
| The zoo changes while the plan is made | It is planned again |
| The game refuses a move | It is on its row (4.11); the next run plans afresh |
| The zoo is left, the game quits, or it gives no answer for 10 minutes, mid-run | The run ends as stopped, and the species is due again. The animals it had moved stay where they are, as after any run (7.7) |
| An older save is loaded | What is kept is the player's, not the save's, so it can be ahead of the zoo. A next run further off than one Run every is due, and a move dated later than the zoo holds no animal |
| Auto is turned off and on again | A run at once, whatever was going on |
| The zoo is paused | The run waits, and its card says so (4.13) |
| The page is closed | Auto goes on |

4.13. **A paused zoo:** no run moves an animal while the zoo is paused, Auto's or Manual. It waits however long that is, its card says "the zoo is paused", and it goes on by itself. The game would take a send to the trade center then, but makes it only once time runs again. A move the game took just before the pause counts as made.

## 5. The run card

5.1. One component in both views. In All species it also shows the species' picture and name.

5.2. **Header and figures:** the park date, the kind, the state ("6 of 14 · 4 min so far", "4 moved · took 1 min", "stopped, 3 of 9 moved"), Stop while running. Then, before and after:

| Figure | Meaning |
|---|---|
| Average young | The mean, over the breeding pairs, of the expected average of the four genes in their young (PZ2QoL's `predictOffspring`) |
| Best young possible | The highest, over the breeding pairs, of the best average of the four genes their young can have (`predictOffspring`'s four maxima). At 100%, with the best pair's chance of such a young beside it, "1 in N" (PZ2QoL's `perfectChance`) |
| Close-kin pairs | Pairs able to breed that are related at or above the close-kin line, sharing a habitat |
| Breeding pairs | Pairs able to breed |

"Before" is the herd as the run found it; "after" is the planned layout. The numbers are in the text's ink. Between them stands the game's trend arrow, up or down for the way the figure went, in the player's good colour when that is better and the borderline colour when it is worse; a plain arrow when it is the same, and for Breeding pairs, which is neither. Coloured numbers would be too faint on cream (2.2:1 and 3.1:1).

5.3. **Moves table,** in Trade Center Master's table look (cream rows with the game's raised edge, bold headings with a line beneath, BEAST `fieldkit.css`):

| Column | Shows |
|---|---|
| State | A tick when moved; the move icon on the one moving now |
| Sex | The sex's icon in its colour |
| Animal | The name; the full name on hover when cut |
| From | Habitat, trade centre or storage |
| To | Habitat or trade centre; "stays" for a held animal |
| Why | 5.4: a few words, the whole reason on hover |
| Average | For a move that makes a pair: the average young of its best pair; otherwise "–" |
| Best young | The best young possible of that pair, or its "1 in N" when that is 100%; otherwise "–" |

Held animals follow the moves, "stays" in To.

5.4. **Why** is the planner's own reason, never a made-up summary, told twice: in a few words that fit the row, and in full on hover, a line a sentence. Every row has both, the held animals' too. What became of a move ("Waits until Kito has left", the game's refusal) comes first in each.

| The planner's reason | The row | On hover |
|---|---|---|
| Only "breeding programme", or "from the trade centre into a breeding group" | "To breed with Madu": the best mate in the animal's new group | How good the young of the two are, and the other mates there |
| The same, the mate still too young | "To breed with Kafele" | The age the mate breeds from, and how good their young will be |
| The same, the animal itself too young | "Too young until 2 years" | That the plan settles it up to half a year early (7.7) |
| The same, with no mate there, and others of the run come to the habitat it leaves | "Makes room in Gazelle 01" | Who comes |
| The same, and none of these | "Breeding program" | That the move is for the herd as a whole |
| A pack's new leader | "To lead a pack" | That only the leaders breed, who the mate is, and how good their young are |
| A pack's leader replaced | "A better pair leads" | That this animal led, or would have, and where it goes |
| Not in a group | "No place in a breeding group", "Over the group make-up" | Why no group gains from it |
| Thin out's (`kincull.js`) | "Too old to breed", "An extra male", "Related to 3 others", "Weaker genes: 58%", "Over the room for adults" (its genes are no weaker than the herd's, but little room is kept) | What the habitat or the herd was over, and what the others have |
| Held back | "Breeding season", "Left for the next run", "Carries the best Longevity strand", "The trade center is full" | What it waits for, or why it may not go |

5.4a. **The mates and their figures** are ZBM's addition, found with the planner's functions on the planned layout; they don't change the plan. The best mate is the one of the pair with the highest chance of a 100% young, then the best young possible, then the average young.

## 6. The timeline (All species)

6.1. **Span:** the past park year and the year ahead, seasons across the top; scroll back through every run kept (12.2).

6.2. **Lanes:** one per species on Auto. Manual species and Manual runs are not on it; Thin out now's runs are.

6.3. **Marks:**

| Mark | Meaning |
|---|---|
| Filled brown, a number | A run done, and how many animals it moved |
| A small brown dot | A run with nothing to move |
| Filled in the player's good colour, a number | The run moving animals now, and how many it will move |
| Hollow | The next run |
| Amber bar | The breeding season: the last run left some groups their leaders until it is over (the planner's season hold) |
| A line | Now |

The picked run's mark is ringed in pink (pink means selected).

6.4. Picking a mark shows its run's card below. On opening, the running run is picked, else the latest that moved animals (most runs of a settled herd move none), else the latest.

6.5. **One species:** the same lane, alone. Below it the latest run's card (or the picked one's), then Earlier runs: a table, a row a run, with its date, kind, how many moved and how long it took, and the card's four figures before and after. A row opens into the run's card. A run that moved nothing is a quiet line, "nothing to move", its reason in the tooltip. A run kept without its figures (12.2) shows its date, kind and how many moved. A Manual species has no lane.

6.6. **The herd's figures:** every species has a pane under its lane, whatever its goal and whether or not it is on Auto. It is of the herd as it is now, by the planner's own measures (`kinstrands.js`, `explain.js`). It looks like the game's management screens (its Overview and Education screens): three boxes side by side, each a heading over cream rows.

| Box | Rows |
|---|---|
| Full genes | Vitality and Longevity: how many of the herd's genes for it are full (6 good letters of 6), as the game's gene pill, rounded down. Each animal has two and passes one on; with both full it shows 100%. The animals in habitats that can still breed or will, the young too. On hover: how many have both, one, none |
| Expected young | Average: the expected four-gene average of the pairs' young, over the pairs whose genes are known (its tooltip says how many). Highest, Lowest: the pair with the highest and the lowest; its names and habitat on hover. Gene pills, rounded as the run card's Average young |
| Chance of a 100% young | How many of the pairs have any, and the best five: the two, their habitat, "1 in 16". Long names end in "…", whole on hover |
| No pair has any | In the pairs' place, a row a gene that rules them out and for how many of the pairs whose genes are known, the most first: "Fertility rules out 2 of 2". A gene rules a pair out when no young of theirs can be 100% in it (`kinstrands.js` `perfectWays`); for Fertility and Immunity its two genes must differ at all six places, so full genes alone don't show it |

The pairs are those sharing a habitat, without close kin by the species' own settings (7.4): the planner doesn't pair them, and the next run parts them. Bonded mates living together pair only with each other. So Average can differ from the run card's Average young, which counts every breeding pair at the run.

In Earlier runs, Best young is the best pair's "1 in N" once it is 100%, as in the moves table (5.3): there a run that raises the chance would else show as "100%, 100%".

## 7. Settings

7.1. **Where they live:** per species and per zoo, in ZBM's store (12), except the global ones (7.5). All start at PZ2QoL's defaults, except Breeding goal, which starts at Push the ceiling; nothing is imported.

7.2. **Up front** on the species' panel (the ones the owner varies between species):

| Setting | Choices (default in bold) | PZ2QoL's |
|---|---|---|
| Auto | On, **Off** | Auto mode on/off |
| Habitats | Any the game allows; **the ones its animals live in** | Habitats set aside (there none meant every habitat the game allows) |
| Breeding goal | Average young, **Push the ceiling** | Breeding goal, player-wide in PZ2QoL; per species here |
| Run every | 1 month, **3 months**, 6 months, 1 year | How often |
| Room kept for adults | Core 0%, Strict 55%, Lean 70%, **Balanced 85%**, Full 100% | Fill level |
| Use breeders from the trade centre | **On**, Off | Bring breeders from the trade centre (Auto) and Use breeders at the trade centre (Breeding window); one setting here. Off also stops Auto sending a too-old leader away, as in PZ2QoL |

**Habitats:** a run moves a species' animals only into these. The control names them; its list has them ticked and first, the others below.

| Case | What happens |
|---|---|
| Nothing picked by the player | They are the habitats the species' animals are in now, or on their way to. It follows the animals |
| An empty habitat | Never taken by itself: the player ticks it |
| A run moves the last one out | The habitat stays the species', as the run would otherwise leave it less room each time. That ends once any animal lives there, when the player picks it for another species, or when it is the player who empties it: from then on it is an empty habitat like any other |
| The player ticks or unticks one | The others stay as they were, and from then on the list is the player's: it no longer follows the animals, also when the player puts some elsewhere by hand. A run moves nobody into an unticked one; one unticked while a run goes on counts for the moves not made yet |
| The last one is unticked | Back to where the animals are |
| It lives nowhere yet (all at the trade centre) | No plan: the card asks to pick one. On Auto it is planned as soon as one is picked |
| The player renames one in the game | The list has the new name with the next reading of the herd, and a restart finds the habitat by it |

7.3. **More settings** (per species):

| Setting | Choices (default in bold) | PZ2QoL's |
|---|---|---|
| Make-up | **The game's**, 1:1, 1:2, 1:3, 1:4, 1:5, harem, 2:1, 3:1, one female per habitat, mixed | Make-up |
| Fewer moves ↔ Best genetics | Fewest moves, Fewer moves, Balanced, **Best genetics** | The slider and Auto's programme step, one setting here |
| Thin out before the programme | **On**, Off | First thin out habitats over their room |
| Hands off | Per animal, from the run card's row | Hands off |

7.4. **Advanced** (per species, per zoo, under its own heading): options with no clear reason to change, kept as they are:

| Setting | Choices (default in bold) | Note |
|---|---|---|
| Splitting a bonded pair | Free, Low, **Normal**, High, Never | Any choice but Normal turns off Auto's pack mourning cost, as in PZ2QoL |
| Who counts as related | **Family tree**, By the young's genes | |
| Close kin from | 1/4, 1/8, **1/16**, 1/32 | |
| Related pairs together | **Never**, Avoid, Allow | Allow works against avoiding inbreeding |
| Spare adults | **To the trade centre**, Leave them | |
| Joining a settled group | **Slider**, Free, Low, Medium, High | |
| Habitat room | **Strict**, Soft, Ignore | |
| Group make-up limit | **Strict**, Soft, Ignore | |
| Mix of family lines | Off, **Small**, Medium, Large | |
| Strand bonus | **Off**, Low, Medium, High | Failed its own test in PZ2QoL |
| Cost of a move | **Slider**, Free, Tiny, Low, Medium, High, Very high | Overrides Fewer moves ↔ Best genetics when set |

These are player-wide in PZ2QoL; ZBM keeps them per species, per zoo.

7.5. **Global settings** (BEAST's settings page, E4):

| Setting | Choices (default in bold) | Note |
|---|---|---|
| Plan with stored animals | On, **Off** | "Advanced: plan with stored animals", the last on the page. Lets a run go to Animal Storage and back for a stored animal it picked, Auto's too (8.4). The player's own Bring from storage buttons (8.2) work either way |
| Classic search | Quick, **Standard**, Long, Very long | How hard the planner searches: about the computer, not the animals. Auto always plans with Classic |
| Optimiser, Deep search and its custom numbers | **Classic**, Deep | For Manual runs only; Auto never uses Deep |

Everything else is per species, per zoo.

7.6. **Removed, each fixed at the value the owner runs today:**

| Option | Fixed at | Why removed |
|---|---|---|
| Room when the game gives none | 4 | No clear reason; rarely reached |
| Try every layout up to | 20,000 | Same plans at every choice in 120 test zoos |
| CPU use | Normal | Speed only |
| Quarantine sick animals first | (gone) | Sick animals are rare in a well-run zoo. One is sent like any other, as the game's own Send to Trade Centre does; the Market won't list it until it is treated |
| Market picks | (gone) | Marks Market listings, changes no plan; it may come back in Gene Lens Master |
| `allowPlansOnline` | (gone) | Nothing reads it |

7.7. **Fixed rules,** from PZ2QoL (`kinautocore.js`): Auto leaves an animal where it is for a year after a run moved it, Manual runs and runs cut off included, unless the game's own limit for the habitat or a leader too old to breed sends it to the trade centre; a Manual plan may move it, as the player looks it over; young count as breeders half a year before maturity; pairs are kept together from a month before the breeding season; at most two packs or harems change leaders per run; pack mourning cost on; the cooldown waiver and the interbirth allowance off; no strand bonus in Auto. Never moved: pregnant females, animals on the move, hands-off animals. Hands off stays with an animal that is out of the zoo for a while, in storage.

7.8. **PZ2QoL's two rules that stopped Auto by itself are dropped:** a species stopped, until the player handed it back, once two runs in a year had moves back to where the animals came from; and a move the game had refused three times was never tried again. Neither came up in 46 copies of the owner's saves (October to December 2026), and each needs a state that waits for the player (4.12). The year's hold already keeps nearly every animal from going back.

## 8. The trade centre and storage

8.1. **One pool in Franchise:** the trade centre's capacity is the whole account's storage, and the game shows every stored animal as "In trade centre". An animal sent there this session still has its body in the zoo and can be moved like any trade-centre animal; after the zoo is left it is a record in storage only. Opening Trading & Storage doesn't leave the zoo: the animals sent this session are still in it afterwards, listed ones too. Moving a trade-centre animal into a habitat frees its storage slot at once.

8.2. **Bring from storage:** a button for one species ("Bring N from storage") and one for all the zoo's species ("Bring all from storage"). The park has no call to take an animal out of storage, so a press goes there and back by itself: ZBM opens Animal Storage, presses the game's own Send to Zoo for the animals, and the game returns to the zoo, where they are in the trade centre.

| Rule | What happens |
|---|---|
| Which animals | Adults: the zoo isn't told of stored young, and they can't breed. Not those already in this zoo (8.1), nor those listed on the Market. The count on the button is these |
| On the way | A card covers Animal Storage: the species and how many. It asks nothing |
| The player's filters in Animal Storage | Off for the visit, as they could hide one of the animals, and back for the player's next |
| Something goes wrong (no trade centre, an animal no longer there, no list) | Back to the zoo, and the panel says what ("2 of 3 came"). Those that came are in the trade centre, the others still count on the button |

8.3. **Listed animals:** just before each move, ZBM asks the game whether the animal is listed on the Market; if it is, the move isn't made and its row says "Listed on the Market". The call is the one the zoo's own animal list uses (`GetRelocatePreventers`, its `bListed`). Trade Center Master needs no change, and the two mods never talk to each other. PZ2QoL never checked this. A listed animal can be in the zoo: one sent to the trade centre since the zoo was opened (8.1).

8.4. **Plan with stored animals** (global, off by default): on, a stored breeder is planned with exactly as one waiting at the trade centre. Off, stored animals are counted in the panel but never planned with.

| Rule | What happens |
|---|---|
| Which runs | Those that may use breeders from the trade centre: Auto's, Run now and Run programme, with the species' setting on (7.2). Not Thin out alone |
| Which animals | The species' stored adults that breed and could be brought (8.2), at most 150, read from the zoo with their genes and parents, in an online Franchise only |
| Their age | The game tells a stage of life, not an age: a young adult counts as a quarter through the years its species breeds, an adult as half, an elderly one as 85% (4.10) |
| On the card | From says "Storage" |
| When the run's moves begin | All it picked are fetched first, in one visit (8.2), then it goes on as ever. Auto does it by itself: the player's screen goes to Animal Storage and back, whatever they were doing. As with a move, not while the zoo is paused (4.13) |
| One doesn't come | The run ends with nothing moved, as others were to leave only because it comes; its row says why. Those that came wait at the trade centre for the next plan. Auto's plans leave that one out until the zoo is loaded again |
| The trip can't be made (no trade centre, Animal Storage doesn't open) | The run ends the same way. Auto plans without stored animals until a trip works again or the zoo is next loaded, and the species' panel says so |
| The player goes back (Esc) before anything is sent | The run ends the same way, and that is all: the next one may fetch again |
| Stop | During the visit: nothing is moved; what was fetched stays in the trade centre |
| What Auto sent away | Stays away, as at the trade centre, and a year's hold holds there too (7.7). An animal the player brings (8.2) Auto may use again; one sent with the game's own Send to Zoo it leaves alone as before |

8.5. **Find a habitat:** PZ2QoL's, as it is, for the young the player keeps in storage and any other stored animal. In Animal Storage, under the game's Send to Zoo, a button "Find a habitat (N)" for the selection, select all included. One press sends the selection to the zoo with the game's own Send to Zoo. Back in the zoo, each animal goes to the best habitat the game allows for it, one at a time.

| Rule | What happens |
|---|---|
| The button | The game's own button, with its habitat pin icon. Greyed out, and why under it, when nothing is selected or the game greys out its Send to Zoo. Not there while the selection is on its way: the game shows Cancel then |
| Franchise | Works there too: the press is the player's yes, as in PZ2QoL |
| Back in the zoo | The game would open its Move Animals screen for all of them, with one destination. ZBM takes them instead. The game's screen opens as ever without ZBM's zoo page, for more animals than were sent, and for exhibit animals. The game's own Send to Zoo or Return to Zoo, or Trading & Storage opened again, drops a press; one older than 10 minutes counts for nothing |
| The best habitat | Of those the game allows and a keeper can reach: its own habitat, then one where a parent lives, then one with its species (the largest group first), then any other (the least crowded first). One the game calls too crowded comes after the others of its kind |
| Skipped, and the run goes on | No longer in the zoo or alive, already on its way, already in a habitat, no finished habitat, no habitat takes the species, no keeper can reach one, the game refused the move (also listed, pregnant or at the vet: 8.3), the game didn't confirm it within 12 s, the game's answer about it came incomplete |
| One at a time | Each move is the game's own Move for one animal, confirmed by the game: on its way, or there. Then BEAST's pause (11.2), at least 8 s after a refusal in a Franchise zoo. While the zoo is paused the next move waits; while the game waits on the Franchise server, up to 10 s |
| The card | At the top of the zoo's screen, in the middle, as PZ2QoL's: how many came, a bar, Sent and Skipped, the animal, where it goes and why ("with a parent"), and Stop. At the end: "Sent N of M to a habitat", where they went and why others were skipped (five lines of each at most), Zoo Breeding Master (the main page) and Close |
| Stop | The animal in hand is finished; the rest stay at the trade centre. A move waiting for a paused zoo isn't made: the card lists that animal as skipped |
| Another hand-over during a run | Its animals stay at the trade centre, and the log says so. It needs a second visit to Animal Storage mid-run, so it is hard to reach |
| Afterwards | The herd is read again |
| Proof | PZ2QoL's: proven, the owner's own play. ZBM's: proven in one session (2026-12-21, Kalahari Cradle #2, build 316c8d0). The button showed under Send to Zoo, read "Find a habitat (14)" with select all, and showed its tooltip. Two stored juveniles came back without the Move Animals screen (Lua: "2 animals to the zoo's page"). Both were placed in 14 s: a Thomson's Gazelle to Gazelle 01 "with its species", a Gemsbok to Wild Dog 06+, a Gemsbok habitat. The card's buttons worked. Not yet seen in the game: a skip, Stop, a paused zoo |
| Auto at the same time | Auto plans with animals waiting at the trade centre (Trade center breeders, 7.2), so the same arrival can be in both. Seen 2026-12-21: 10 s after the hand-over, Gemsbok's Auto planned the same juvenile to "the habitat with the most room". Find a habitat moved her first, and Auto's move was refused ("Already being moved"). Whichever moves first places the animal; the other skips it |

## 9. Thin out

9.1. **Thin out now** on a species' panel runs Thin out alone, with the species' settings, as a run of its own (a card, kind "Thin out").

| Rule | What happens |
|---|---|
| The species is on Auto | It starts at once, as Run now does: first in turn, nothing to look over. The species' next run stays on its date |
| The species is Manual | The plan first, with Move now and Discard, as a Manual run |
| Which animals | The ones the species' own run would thin out now, whether or not Thin out first is on. The year's hold counts on Auto (7.7); hands off always does |
| Nobody to send away | The card says why: no habitat has more adults than the room kept for them, or one has and none to spare, with how many there were moved within the year (7.7) |
| A quit in the middle | The run ends as stopped, and nothing is due: the next run thins out anyway |


9.2. Auto's Thin out is PZ2QoL's: 0% fertility genes on, poor genes off, too old off, young off, the species' Room kept for adults.

9.3. PZ2QoL's board's other Thin out choices (poor genes, too old, young too, keep or send per animal) are dropped. Thin out now uses exactly Auto's choices (9.2).

## 10. Kept from PZ2QoL

10.1. **The breeding algorithm, as it is** (PZ2QoL fork `d9e56bf`). ZBM takes this code over and changes only where it reads its inputs and writes its results:

| Code | What it does |
|---|---|
| `kinprogramme.js` | The programme: pair worth, Classic and Deep search, group make-up, packs and leaders, young back to their mothers |
| `kinautocore.js` | Auto mode: the run's steps, cooldowns, the season hold, holds and waits |
| `kincull.js` | Thin out |
| `kinstrands.js` | Strands and Push the ceiling |
| `kincore.js` | The kinship core: predicted offspring, relatedness, fertility, own grades |
| `kinboardcore.js` | The logic Auto uses: the trade centre, habitats set aside, hands off, plan simulation |
| `kinprogtune.js` | The option values (section 7) |
| `kin.lua` | The park side: the move engine (`Kin.Move`, without its quarantine step, 7.6), species info (group and mating rules), the park-world guard |
| `kinmoves.js` | Running a plan's moves, Stop, destinations |
| `storagefetch.lua`, `storagesend.lua`, `tradejump.lua` | The game's calls for Bring from storage (8.2) and Find a habitat's hand-over (8.5); the code is ZBM's own |
| `storagesendcore.js` | Find a habitat (8.5): the ranking, the skip reasons, the confirmation, the pacing, Stop and the summary, as they are |
| `storagesend.js` | Find a habitat's button and card, on ZBM's own Lua and BEAST's component hook |

10.2. **Parity:** PZ2QoL's own breeding tests (about 8,000 lines: `kinprogramme`, `kinauto*`, `kincull`, `kinstrands`, `kin`) come with the code and must pass unchanged. A replay test runs ZBM's planner and PZ2QoL's at `d9e56bf` on the same inputs, the test suite's generated zoos and rosters from the owner's saves, and requires the same moves. Any difference is a bug until the owner says otherwise. Find a habitat's core is PZ2QoL's word for word (`tests/storagesend_parity.test.mjs`), and its facts for one animal are those of PZ2QoL's `StorageSend.Facts` on the same stand-in game (`tests/lua/test_facts.lua`).

10.3. **Crash guards** stay as PZ2QoL has them (phase 4 plan 6.3): park calls only while the park world ticks and never during the start screen or a world switch; storage reads at most 40 at a time, not within 1 s of a change, 10 s quiet after the game's own quick trade and release.

## 11. What ZBM needs from BEAST

11.1. From the phase 4 catalogue (plan 5d) and beyond:

| Part | For | State |
|---|---|---|
| **E1 mod pages in the zoo** | The main page | **New:** E1 builds hub pages only today (`beast.modpages.lua`: `where = "hub"`). ZBM needs `where = "park"` |
| E4 settings | The global setting (7.5) | Built |
| E5 park animal fetching | The herd: animals, genes, parents, places | Designed, not built |
| E6 per-zoo store areas | Not needed: ZBM splits its own slot by zoo (12.1) | Not built |
| E8 component hooks | The left-toolbar button; Find a habitat's button in Animal Storage's panel (8.5) | Built |
| E9 park moves | Not needed: ZBM moves the animals itself, one at a time, each confirmed by the game, on BEAST's park tick. It is the only mod that does; the code can go to BEAST if another needs it | Not built |
| E10 the UI mode | Not needed: the park tick says when the park isn't live, and the game answers each move itself (release 1 plan 9.16) | Designed, not built |
| The park tick | Auto's schedule and the move engine | Built (phase 2) |

11.2. **Pause between moves:** BEAST's global action pause (Trade Center Master spec 8.2: 1.5 s by default, never under 1 s), shared with every mod. ZBM has no pause of its own.

## 12. Stored data

12.1. Per zoo, in ZBM's own BEAST slot, which ZBM splits by zoo: each species' settings (7.2 to 7.4), the habitats picked and the ones its runs emptied, hands-off animals, Auto's ledger (next run, the one-year holds) and the run records (4.3).

12.2. **Run history is kept as far back as it fits; the oldest runs go.** Settings and Auto's ledger are never dropped for it.
- A run that moved nothing is kept as one line: its date, its kind and why nothing moved.
- A run that moved animals is kept whole (4.3).
- The history's room is a third of what everything else leaves of ZBM's 262,144 characters (BEAST spec 4.12b), at least 24,000. Past it, the oldest runs lose their move tables, then everything but their mark on the timeline (species, kind, date, ending, how many moved), then go. The newest keep their detail.
- When the other zoos fill the space all the same, the zoo saved longest ago gives up its oldest runs first. A zoo the player has left can't stop another from saving.

12.3. **How far it reaches:** with 16 species on Auto every 3 months (64 runs a park year), a zoo alone keeps about 9 park years, the last 15 to 20 runs of 12 moves whole; at the least room, about 3 park years. Keeping every run isn't possible: even one line a run fills a zoo's room in 7 to 10 park years.

12.4. Nothing goes into park saves or online saves. Nothing is imported from PZ2QoL.

## 13. Speed

13.1. Within the phase 4 budgets (plan 3.8, P3): BEAST and all mods under 0.5 ms a frame in steady play; 2 ms a game frame for all ticks, the park fetch included.

13.2. The search runs on the page in slices, as PZ2QoL's at CPU use Normal, so a 6 s Standard search never takes one frame.

## 14. Sessions

14.1. Testing in Franchise is fine, any action (phase 4 plan D5). Reading stored animals needs an online Franchise.

14.2. Retirement (phase 4 plan 5c): after a stretch of daily play the owner sets, PZ2QoL is removed. PZ2Guardian stays: 1.3.0 loads through BEAST (bendoerr/PZ2Guardian#1). No offline parks are played, so the offline-park check (plan 6.4) does not apply.

## 15. Open

15.1. Answered:

| # | Question | Answer |
|---|---|---|
| a | Thin out's board choices | Dropped (9.3) |
| b | Global settings | Plan with stored animals and the search's effort; everything else per species, per zoo (7.4, 7.5) |
| c | Run history | Kept as far back as it fits; the oldest runs go (12.2) |
| d | Pause between moves | BEAST's global pause (11.2) |
| e | Market picks | Dropped; it may come back in Gene Lens Master (7.6) |
| f | Listed animals | ZBM asks the game just before each move; Trade Center Master unchanged (8.3) |
| g | A plan whose zoo has changed | It goes out of date, says why, and offers Plan again (4.8); one plan a species, several at once |
| h | Sick animals | No rule: sent like any other (7.6) |
| i | Where the moves' code lives | In ZBM (11.1) |
| j | Does Auto show a plan first | Never: not for Run now, nor the first run (4.12) |
| k | PZ2QoL's rules that stop Auto by itself | Dropped (7.8) |

15.2. Nothing is open.

## 16. Sources

| Source | Where |
|---|---|
| The owner's ideas and answers | Notes folder `2026-12-14_zbm-ideas.md` |
| Design brief and decisions | Notes folder `2026-12-14_zbm-design-brief.md` (sections 9, 10) |
| Options audit | Notes folder `2026-12-14_zbm-options-audit.md` |
| Mock-ups | `BEAST\.impeccable\mocks\zbm-all-species.html`, `zbm-species.html`; the agreed look: five screens on the planner's own plans for the owner's largest zoo (notes folder, design brief section 11; they hold the game's pictures, so they are not in a repo) |
| PZ2QoL | bendoerr/planet-zoo-2-mods, `main` `d9e56bf` |
| BEAST | bendoerr/BEAST: `docs/2026-12-05 Phase 4 plan.md` (5c, 5d, 6.2, 6.3), `DESIGN.md`, `packs/BEAST/Main/beast.modpages.lua` |
| Trade Center Master | bendoerr/TradeCenterMaster: `docs/2026-12-07 Trade Center Master spec.md` (8.2, the global pause) |
