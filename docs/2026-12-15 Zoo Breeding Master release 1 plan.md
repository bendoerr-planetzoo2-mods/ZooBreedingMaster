# Zoo Breeding Master: release 1 plan (2026-12-15)

Status: draft 1, for the owner's corrections. Builds release 1 of the [spec](2026-12-15%20Zoo%20Breeding%20Master%20spec.md) (draft 6) and the BEAST parts it needs, in one plan, the way Trade Center Master's release 1 was built: each BEAST part just before its first use. It is BEAST phase 4 part C up to retirement (BEAST `docs/2026-12-05 Phase 4 plan.md` 5c).

## 1. Bottom line

1.1. Release 1 is the whole spec: the main page (timeline, run cards, programme panel), Manual runs, Auto, Thin out now, Bring from storage and Plan with stored animals. After it, a stretch of the owner's daily play, then PZ2QoL is retired.

1.2. ZBM needs four BEAST parts (spec 11.1): zoo pages (E1 with `where = "park"`), a button in the zoo's left toolbar (E8 in the zoo), park animal fetching (E5), and the global pause between moves (built for TCM). ZBM moves the animals itself (3.11), not E9, and keeps its data per zoo itself (3.8), not E6. Auto needs no gate of its own (3.5), so no E10.

1.3. Four stages, each ending in a check:

| Stage | Builds | Check |
|---|---|---|
| 1 | The algorithm carried over, with its tests and a replay against PZ2QoL; the run's explanations and figures | Tests and replay only; nothing in the game |
| 2 | Zoo pages, the toolbar button, park fetching, per-zoo store; the main page with plans that move nothing | S37: the page in the zoo, real herds planned |
| 3 | Manual runs, then Auto | S38: animals moved by a Manual run; S38b: by Auto |
| 4 | Thin out now; Bring from storage; Plan with stored animals | S39: release 1 whole |

1.4. **Deviation clause:** if the codebase or the game contradicts a step, stop, record the deviation and its reason in section 9, then continue.

## 2. Approach

2.1. **Carried over, not rewritten.** The breeding algorithm is PZ2QoL's (spec 1.1, 10.1). ZBM takes its code as it is and changes it only where it reads its inputs (the herd, the species' rules, the settings) and writes its results (moves, holds, notes). Everything around it, the screens, the run records and the explanations, is new.

2.2. **Parity guards the carry-over.** PZ2QoL's own breeding tests come with the code and must pass unchanged. A replay test runs ZBM's planner and PZ2QoL's on the same inputs and requires the same moves (3.3).

## 3. Decisions

| # | Decision | Reason |
|---|---|---|
| 3.1 | Each BEAST part in its own BEAST PR, with a test mod in `lab/p4/`, just before its first use | As Trade Center Master (its plan 3.1): a part built ahead may go unused |
| 3.2 | ZBM carries PZ2QoL's breeding code over as it is (2.1). Its module names stay, under `js/mods/zbm/` | The owner tuned this algorithm over many rounds; rewriting it risks new bugs. Same names keep the replay simple |
| 3.3 | **Parity** is tested against a local clone of PZ2QoL named by `PZ2QOL`, at `d9e56bf`. Without one the test is skipped with a counted line ("0 of N compared"); at another commit it fails. Each PR says whether parity ran, at which commit, on how many cases | As Trade Center Master's plan 3.10: CI has no clone, so a silent skip would look like a pass |
| 3.4 | **Zoo pages are panels in BEAST's park page,** as hub pages are panels in the hub page | Separate views crashed at quit in BEAST's lab (BEAST spec 2.62, 2.63); panels work daily for TCM |
| 3.5 | **Auto has no gate of its own:** the moves run on BEAST's park tick, which stands still when the park isn't live, and the game answers each move. No E10 | 9.16 |
| 3.6 | Layout as Trade Center Master's: `pack/ZooBreedingMaster/`, Lua `Main/zbm.*`, page code `js/mods/zbm/` | One pattern across the owner's mods |
| 3.7 | CI as BEAST's: Lua 5.3 compile and tests, Node 22 and 24, the bare-global check | Every PR runs both suites |
| 3.8 | **The store:** ZBM splits its own BEAST slot by zoo; BEAST isn't changed (no E6). The slot holds one text a zoo under the zoo's key, and a save carries the other zoos' texts along unread. The whole is within BEAST's most for one mod, 262,144 characters (`beast.store.lua` `MAX_BUDGET`); a zoo's history may take a third of what everything else leaves, at least 24,000. A save makes the history fit as spec 12.2 says, oldest first, and when the slot is full the zoo saved longest ago gives up its oldest runs, this zoo last | ZBM is the only mod that needs it, and E6 would rework the code that saves every mod's data. The limit is the same either way. The cost: a save writes every zoo's text, and a damaged slot sets every zoo's data aside (BEAST keeps the copy). The data isn't critical |
| 3.9 | Moves pause by BEAST's global pause (spec 11.2), never their own | One pause for every mod |
| 3.10 | One PR per step, squash-merged on the owner's word; reviews are welcome but don't hold a merge | As the owner's other mods |
| 3.11 | **The moves are ZBM's own Lua,** `zbm.moves.lua`, on BEAST's park tick; no E9, no test mod | ZBM is the only mod that moves animals in the zoo (3.1). It runs under BEAST's park guard and pause all the same. The code can go to BEAST if another mod needs it |
| 3.12 | **A move is confirmed in Lua,** by looking at that one animal, not by a new fetch of the herd as PZ2QoL did | A fetch of 500 animals takes seconds and BEAST starts one at most every 5 s; the look is a few calls |

## 4. Traceability

| Spec | Requirement | Steps |
|---|---|---|
| 10.1, 10.2 | The algorithm carried over; its tests; parity | Z1, Z3 |
| 5.2, 5.4, 4.3 | The card's figures; Why for every move; the run record | Z2 |
| 12 | Per-zoo store; history as far back as it fits; compaction | Z4a, Z2, Z4 |
| 2, 11.1 E8 | The left-toolbar button | B7, Z4 |
| 3, 6, 11.1 E1 | The main page: species list, timeline, run cards, panel | B6, Z4 |
| 7, 11.1 E4 | Settings: up front, More, Advanced per species per zoo; the global ones | Z4 |
| 11.1 E5 | The herd from the zoo | B8, Z4 |
| 4.1-4.11, 11.2 | Runs: Manual with review, Move now, Stop, one at a time; a plan out of date; the global pause | Z5 |
| 4.1, 4.2, 4.5, 4.12, 6.3, 7.7 | Auto: Run every, Run now, one run at a time, the year's hold, the breeding season's wait | Z6 |
| 8.3 | A listed animal is never moved | Z5; checked in S38 |
| 9 | Thin out now | Z7 |
| 8.1, 8.2 | Bring from storage | Z8 |
| 8.4, 7.5 | Plan with stored animals (global, off) | Z9 |
| 13 | Speed budgets | S37, S38, S39 |
| 14.2 | Retirement | After S39 |

## 5. Steps

5.1. One PR per step: B in `bendoerr/BEAST`, Z here. Every pack builds and every test passes after each. PZ2QoL references are at `d9e56bf`: page code in `mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol/`, Lua in `mods/PZ2QoL/Main/`. Steps run in order. Each session writes a report in BEAST's `docs/experiments/`. The game build is 1.0.15.1072384.

5.2. **Stage 1: the algorithm**

| # | Step | Files | Verify |
|---|---|---|---|
| Z0 | Scaffold: registration (`AddBEASTMod`, `ZooBreedingMaster`), CI, `AGENTS.md`, `ACKNOWLEDGMENTS.md` crediting PZ2QoL | `Manifest.xml`, `Main/database.zoobreedingmasterluadatabase.lua`, `.github/workflows/ci.yml` | CI green; the pack builds (BEAST `tools/build_pack.py`); BEAST accepts the registration |
| Z1 | The algorithm carried over: `kinprogramme.js`, `kinautocore.js`, `kincull.js`, `kinstrands.js`, `kincore.js`, the logic of `kinboardcore.js`, `kinprogtune.js` and `kinprogdeep.js`, with their tests. Options trimmed as spec 7: removed ones fixed at the owner's values (7.6), the global ones read once (7.5), the rest per species | `js/mods/zbm/`, `tests/` | PZ2QoL's breeding tests pass unchanged, except where an option the spec removes is tested at a value it no longer takes, each listed in the PR. Replay on the test suite's generated zoos (`kinprogrammedeep.test.mjs` `makeZoo`): the same moves as PZ2QoL at `d9e56bf` (3.3) |
| Z2 | The run: its record (spec 4.3); the card's figures before and after (5.2: expected offspring genes, chance of a 100% young as 1 in N, best pair, close-kin pairs, breeding pairs); Why for every move (5.4), naming the mate and the pair's figures where PZ2QoL's reason is only "breeding programme"; compaction (12.2) | `js/mods/zbm/run.js`, `explain.js` | Node: fixed plans give their figures and reasons; a plan's moves are unchanged by explaining them; compaction cuts the oldest runs first, within a set budget (reworked in Z4a, 9.6) |
| Z3 | Replay on the owner's herds: rosters from the owner's saves (Helix's roster data and PZ2QoL's Auto replay kit) through both planners | `tests/replay.test.mjs` (local only) | The same moves for every species and zoo replayed; skipped in CI with a counted line (3.3) |

5.3. **Stage 2: seeing it in the zoo**

| # | Step | Files | Verify |
|---|---|---|---|
| B6 | E1 zoo pages: `where = "park"` pages as panels in BEAST's park page (3.4): `Show`, `Hide`, `Send`; X and Esc close the page only; pages removed at world end | `beast.modpages.lua`, `js/beast/pages.js`; `lab/p4/PageTest` | Lua and Node tests; PageTest in the zoo: Esc, X, a quit with the page open |
| B7 | E8 in the zoo: a mod's button in the zoo's left toolbar, each mod's code in its own try and catch, off after repeated errors | `js/beast/hooks.js`; `lab/p4/ToolbarTest` | Two buttons; a failing one off, the other kept |
| B8 | E5 park animal fetching (phase 4 plan 5d): fields a mod asks for (list data, genes, parents, place); sliced at about 1.2 ms a frame; starts on ask or change, merged to once every 5 s; the park guard | `beast.parkfetch.lua`, `js/beast/data.js`; `lab/p4/ParkFetchTest` | Lua tests: slices, merged changes, a close mid-read, a world switch mid-read, Exit to Main Menu mid-fetch. In game: a zoo's animals counted against the game's, no frame's fetch over 1.2 ms |
| Z4a | ZBM's data per zoo (3.8): the zoo key as PZ2QoL's (hub and zoo GUIDs; an offline park by its name), found on the park tick; this zoo's data read and saved on the page; the history kept within its room, the oldest runs dropped (spec 12.2) | `Main/zbm.zoo.lua`, `js/mods/zbm/zoostore.js`, `slottext.js`, `run.js`, `park.js`; the registration | Lua tests: the key, a switch of zoo, with BEAST's own code too. Node tests: two zoos apart, a refused save, a text that doesn't read (one copy kept), 20 zoos opened once and left with none refused, a full slot within BEAST's own budget. In game: S37 |
| Z4 | The main page (spec 2, 3, 6, 7): the toolbar button; species list (Market Insights' component); the timeline; run cards; the programme panel; settings stored per species per zoo; the global settings on BEAST's settings page. The herd from E5 into the planner's inputs, the same fields PZ2QoL's scan gave. The run's figures and Why as the agreed look has them (spec 5.2 to 5.4, 9.8). Plans are made and shown as "Planned"; nothing moves yet: Move now, Stop, Thin out now and Bring from storage are drawn and disabled until their steps, and an Auto species' next run is shown but doesn't start | `js/mods/zbm/page.js`, `specieslist.js`, `timeline.js`, `card.js`, `panel.js`, `ui.js`, `text.js`, `words.js`; `asks.js`, `herd.js`, `settings.js`, `planner.js`; `css/mods/zbm.css`; `Main/zbm.facts.lua` | Lua: the species' rules and places as PZ2QoL's, on a fake game. Node: the herd's figures for fixed rows; settings to the planner's options; the page's views on fixed runs. The agreed screens as the look |
| S37 | In the zoo: the button, the page, Esc and X, a quit with the page open; every species planned; a planned run's figures and reasons read against the herd; the listed check: whether the game says an animal in the trade centre is listed (spec 8.3); two zoos' data apart and back after a restart, and the hitch of a save with a full slot (Z4a); A-B frame timing with the page open and shut | | The report |

5.4. **Stage 3: moving animals**

| # | Step | Files | Verify |
|---|---|---|---|
| Z5 | Manual runs (spec 4.1, 4.3, 4.6 to 4.11, 8.3): Move now, Stop, Discard; the moves; a plan out of date; the run stored. In detail: 5.4a | `Main/zbm.moves.lua`, `js/mods/zbm/runner.js`, `plancheck.js`; `page.js`, `card.js`, `planner.js`, `run.js`, `words.js`, `explain.js` | 5.4a |
| S38 | In Cradle #3, the cheetahs: a Manual run moved; one discarded; its card and the timeline after a restart. One stored cheetah listed, and what the zoo says of it (8.3). Then one species in Cradle #2: Stop, a refused move, two species one after the other, a plan out of date, a move out of the trade centre, Trading & Storage opened mid-run, a quit mid-run. The saves are copied first | | The report |
| Z6 | Auto (spec 4.1, 4.2, 4.5, 4.12, 6.3, 7.7): Run every, Run now, one run at a time across species, the year's hold, the breeding season's wait. In detail: 5.4b | `js/mods/zbm/auto.js`; `runner.js`, `planner.js`, `park.js`, `page.js`, `run.js` | 5.4b |
| S38b | Auto on two species in a Cradle zoo, the saves copied first: the first run after turning it on, a scheduled one (Run every 1 month), Run now while another species runs, Stop, off mid-run, the page closed meanwhile, a quit mid-run and the species' run after it. The game's Move Animals screen open while a run moves animals (9.16). The zoos' frame times while a plan is made | | The report |

5.4a. **Z5 in detail**

| Part | What it does | Verify |
|---|---|---|
| The ask | The page sends one move (`ZBM_Move`: id, entity id, GUID, destination); Lua answers once (`ZBM_Moved`: id, moved or not, why). One move at a time; a second is refused | Lua: the answer comes once, whatever the game does |
| Before a move | The entity still is that GUID; then `GetRelocatePreventers`: dead, escaped, pregnant or listed is a refusal with its words; already being moved; already there. For a habitat: the checks `zbm.facts.lua` has (`habitatOk`) and a keeper who can reach it. For the trade centre: its room and `CanSendAnimalToTradeCentre` | Lua, on a fake game: each refusal and its words |
| The move | PZ2QoL's calls (`pz2qol.kin.lua:1780-1894`), without its quarantine step: `AttemptToSendToTradeCentre`; `RequestTransportToAssignedHabitat` for one waiting at the trade centre to go home; else `AttemptRequestToTransportAnimalToTarget` | Lua: each kind of move makes the calls PZ2QoL's code makes on the same fake game (with `PZ2QOL`; without it a counted skip) |
| Its confirmation | The animal has a transport job, is in a box it wasn't in before, or is where it was sent, looked at every few frames for at most 12 s (PZ2QoL's time); else "The game didn't confirm it" | Lua: confirmed, not confirmed, the zoo closed meanwhile |
| The run | `runner.js`: the moves in order, BEAST's pause after each; a refusal goes on the row and the run goes on; the moves that wait for others to leave or arrive go when `waitsReady` says so, from BEAST's park data; a run that only waits lets the next one start. It goes on while the page is closed | Node: moved, refused, stopped with a move in hand, a wait ready and a wait dropped, two runs in turn |
| A plan out of date | `plancheck.js`: what a plan uses is noted as it is made and compared with each new herd (spec 4.8). Checked as Move now is pressed, and again when a waiting plan's turn comes | Node: each change that counts with its words; a birth elsewhere doesn't count; the owner's case of seven plans for one empty habitat |
| The record | In the zoo's history from its start, saved at its start and its end (9.5). On load a run without an ending is ended as stopped: a move whose animal (by GUID) is where it was sent, or gone to the trade centre, counts as made, the others as not made | Node: a run left open settles; the stored text and back |
| The card | The chips for out of date and for waiting, the estimates' line, "Too young until 4 years" | Node; the look agreed with the owner first |

5.4b. **Z6 in detail**

| Part | What it does | Verify |
|---|---|---|
| Whose turn | `auto.js`: asks the park's date every 10 s while a species is on Auto, and nothing at all with none. The species Run now was pressed for, then those whose date has come, by date. It plans when no other run has moves to make and no other plan is being made | Node: nothing asked with none on; the order; a Manual run goes first; a run that only waits lets the next one go |
| The herd | Read for Auto only while a species' turn has come: at most 30 s old, and read twice after the last move, so every move made shows (`runner.js` `behind`). A species with an animal on the move keeps its turn | Node: it waits for a fresh herd; the next one goes first |
| The run | `planner.js` as for a Manual run, always Classic; its moves go to `runner.js` at once, which checks it as any plan (spec 4.8). Nothing to move: one line in the history | Node: the whole page on a seeded zoo, never opened: every species planned, moved and kept, with the real planner |
| The next date | Set as the run ends (`runner.js` `ended`), not when it is cut off: the zoo closes, or the game gives no answer. Run now makes the species due, so a Run now cut off is due again too | Node: after a run, a run with nothing to move, Stop; a zoo closed and one that ended at once; no answer from the game; Auto turned off and on |
| The year's hold | Each move made is noted in the ledger (`kinautoledger.js` `noteModMove`), a Manual run's too, and a cut-off run's as the zoo opens again. Auto's plans heed it; a Manual plan heeds hands off only | Node: the same herd planned as Auto and as Manual, half a year and a year on; a quit after two moves, through the whole page |
| Two species, one free habitat | A move that still waits for another animal holds the habitat it goes to, as one on its way does (`runner.js` `sent`) | Node: the runner, the plan's places, the whole page |
| The page | The species list's, the panel's and the timeline's words (spec 3.2, 3.4, 6.3); Run now; All species opens on the last run that moved animals (spec 6.4) | Node; pictures before it is installed |
| Why | `why.js`: each of the planner's reasons in a few words and in full (spec 5.4) | Node: every reason in the planner's files has both, for each sex; none is missing on the seeded zoos; pictures |

5.5. **Stage 4: trade centre and storage**

| # | Step | Files | Verify |
|---|---|---|---|
| Z7 | Thin out now (spec 9): a run of its own, Auto's choices | `planner.js` (kind `thin`), `auto.js`, `page.js`, `plancheck.js` | Node: the animals Auto's own run thins out, on every seeded zoo tried; on Auto at once with its next date kept, on Manual looked over; nobody to send away; out of date; pictures |
| Z8 | Bring from storage (spec 8.2): one species, or all; the hub's Send to Zoo. The count leaves out the animals already in the zoo (S38) and those listed on the Market | `Main/zbm.fetch.lua`, `zbm.facts.lua` (`stored`), `js/mods/zbm/fetch.js` (the zoo page), `hub.js` (the hub page) | Lua: the visit on a fake game, every way it can end, and through BEAST's own hooks. Node: both pages. Pictures |
| Z9 | Plan with stored animals (spec 8.4): the global switch, off; stored breeders read in an online Franchise, at most 150 a species; the picked ones fetched as Z8 before the run's moves | `zbm.facts.lua` (`stock`), `js/mods/zbm/stored.js`, `planner.js`, `runner.js`, `auto.js` | Node: off, storage isn't read; on, a stored breeder is planned with as the same animal at the trade centre, on every seeded zoo tried; fetched before the moves, and every way that can fail. Lua: what is read of each |
| S39 | Bring from storage for one species and all; Thin out now; Plan with stored animals on, a run that picks a stored adult; quits on every path; A-B timing. Release 1 whole | | The report. Retirement follows |

5.6. **Retirement** (phase 4 plan 5c, spec 14.2): a stretch of the owner's daily play on BEAST, ZBM, Trade Center Master, Gene Lens Master, SearchFix and PZ2Guardian 1.3.0; then PZ2QoL is removed. Review point C.

## 6. Findings

6.1. **BEAST today:** park ticks with the park guard (`beast.tick.lua`, `where = "park"`); one store slot per mod, at most 262,144 characters (`beast.store.lua`); E1 hub pages only (`beast.modpages.lua`); E4 settings and the global pause; E7 server errors; E8 on hub rows. Not built: E1 in the zoo, E5, E6, E9, a toolbar hook in the zoo. `lab/p4/` holds ParkTick, ErrorTest, SettingsTest, PanelHookTest and PageTest.

6.2. **PZ2QoL's breeding code** at `d9e56bf`: 33 files, 23,945 lines with their UI; about 8,000 lines of breeding tests (`kinprogramme`, `kinauto*`, `kincull`, `kinstrands`, `kin`). Z1 carries the algorithm's files, not the board, the Breeding window or Kin's UI.

6.3. **A programme move's reason** is often only "breeding programme" (`kinprogramme.js:2443`). Z2 names the mate and the pair's figures from the planned layout, using the planner's own functions.

6.4. **The game is at 1.0.15.1072384** (first seen 2026-12-15; earlier sessions ran 1.0.14.1067620). BEAST, Trade Center Master, Gene Lens Master and PZ2Guardian 1.3.0 work on it in play.

6.5. **Run history size:** a run of 40 moves is about 4,000 characters, one that moved nothing under 100. 262,144 characters across all zoos holds about a year of full records for the owner's 16 Auto species; compaction (3.8, 9.6) reaches back further with less detail.

## 7. Do not touch

- PZ2QoL's fork: read, cloned for parity, never changed.
- Game files and saves.
- Trade Center Master: the spec needs no change to it (spec 8.3).
- BEAST's existing APIs, except additions; `lab/` except `lab/p4/`.
- Dropped by the spec: the Species board's columns, hand moves, Kin's UI, Market picks, Thin out's extra choices.

## 8. Risks and rollback

8.1. **Real moves in the owner's zoos.** A wrong plan moves animals; moving them back is the only undo. Manual runs come before Auto (stage 3), and S38 starts with one species. The owner accepts test losses (BEAST D5).

8.2. **The carry-over's inputs.** The algorithm was tuned on PZ2QoL's scan of the herd. ZBM's herd comes from E5 instead; if a field differs, plans differ. Z4's herd adapter is tested field by field against PZ2QoL's scan, and Z3's replay runs real herds.

8.3. **Zoo pages are new for BEAST.** The park page is the game's HUD, busier than the hub page. B6's PageTest and S37's A-B timing come before any ZBM page work goes further.

8.4. **The store budget** (6.5): the oldest runs go (spec 12.2, 9.6). Settings and Auto's ledger are never dropped, so a slot full of them alone would refuse saves; at 30,000 characters a zoo that takes 8 zoos.

8.5. **Rollback:** delete `Win64\ovldata\ZooBreedingMaster` with the game closed and put the PZ2QoL set back (BEAST D2). BEAST's new parts do nothing without ZBM.

## 9. Deviations

| # | Step | Deviation | Reason |
|---|---|---|---|
| 9.1 | Z1 | Also carries `kinautoledger.js` (Auto's ledger: the one-year hold, the reversals) and `speciesnamecore.js` | The carried code and tests import them; both are pure |
| 9.2 | Z1 | The replay uses `tests/helpers/zoogen.mjs`'s `makeZoo`, not `kinprogrammedeep.test.mjs`'s; it adds each species with no room from the game | zoogen's zoos carry species info and destinations, so Auto's whole run is replayed, not only the programme. Its zoos always give room, so the no-room cases reach the fixed Room when the game gives none (7.6) |
| 9.3 | Z1 | `kinprogdeep.js` reads ZBM's `globals.js` and `log.js` in place of PZ2QoL's `prefs.js`, `errors.js` and `debuglog.js`; its reset event is `ZBM_StoreReset` | Those are PZ2QoL's plumbing, not the algorithm. Z4 fills `globals.js` from BEAST's settings page, forwards the log to BEAST's and sends the reset at a park's end |
| 9.4 | Z2 | A stored run is larger than 6.5 says: about 115 characters a move plus about 450 for the header, held animals, notes and figures. A 40-move run is about 5,100 characters, not 4,000, so 262,144 characters hold about nine months of full records for 16 Auto species, not a year | Measured on 93 seeded runs of 1 to 15 moves, a straight-line fit; no seeded run reaches 40 moves. Per move, header included: about 186 over runs of 3 moves or more, about 155 over runs of 10 or more. The Why text is the biggest part of a move, about 42% of it; the stored form already drops key names and entity ids. Compaction (3.8) keeps the history within any budget, and the owner may raise BEAST's per-mod store limit |
| 9.5 | Z4a | Step B9 (E6 in BEAST, with a test mod) is replaced by Z4a in ZBM | 3.8. A whole save measured outside the game (page and Lua together, medians): 7 ms with 48,000 characters in the slot, 15 ms with 97,000, 42 ms with 241,000. So ZBM saves at a run's start and end and on a changed setting, not on every move. One text a zoo makes BEAST's Lua read and write it in about half the time of nested tables. If the hitch shows in play, E6 can still be built: only `zoostore.js` would change |
| 9.6 | Z2, Z4a | The history isn't kept for the zoo's life: the oldest runs go (spec 12.2). Compaction keeps the newest runs whole up to 60% of the room and with figures up to 72%; older runs are marks of about 50 characters, then gone | One line a run is about 115 to 190 characters in the slot, so 64 runs a park year fill a zoo's room in 7 to 10 park years, and then its settings and Auto's ledger would stop saving too. As first built, compaction would also have stripped the newest run before the oldest gave up its figures |
| 9.7 | Z2, Z4a | A run's size counts as the slot does: ASCII, with quotes and backslashes twice (`slottext.js`). The sizes in 9.4 are plain JSON; the slot takes about 10% more | One measure for the room and for what fills it: a Cyrillic letter is 1 character in JSON and 7 in the slot |
| 9.8 | Z2, Z4 | The card's figures are the average young and the best young possible, with "1 in N" at 100%, not the mean chance of a 100% young and the best pair; a move has its best pair's average and best young, and names one mate and "+N" | Real plans showed the first ones mostly empty: no pair can make a 100% young in 10 of 13 species (spec 1.5, 5.2) |
| 9.9 | Z4 | What the planner needs besides the herd (a species' rules, the habitats it may go to and their room, the park's date, stored adults) is ZBM's own Lua, `zbm.facts.lua`, in steps of one frame in three; BEAST's park fetch doesn't give it | ZBM is its only user (3.1). PZ2QoL read it in one frame; BEAST switches off a tick that overruns often |
| 9.10 | Z4 | Plan with stored animals isn't on the settings page before Z9 | It would do nothing |
| 9.11 | Z4 | With no habitats picked, a species keeps to the ones it lives in (until draft 10 of the spec also the free ones that suit it), as spec 7.2 says; the carried planner would use every habitat the game allows. `planner.js` refuses the others before the planner sees them (`placesFor`); the carried files are unchanged, so parity holds | S37: the first real plans put flamingos in with hyenas. On that zoo's saved herd, planned offline, 74 of 188 moves went in with other species; with this, none. The seeded zoos and the rosters never let a species into another's habitat, so no test showed it |
| 9.12 | Z4 | On the timeline the seasons drop the words all four share ("Dry Season 1" is "Dry 1"), and the trade centre is "Trade centre", not the game's "Animal Trade Centre" | S37: both were cut |
| 9.13 | B10, Z5 | Step B10 (E9 in BEAST, with a test mod) is dropped; Z5 has the moves in ZBM (3.11). PZ2QoL's quarantine step isn't carried over (spec 7.6). Manual runs get their own session, S38, before Auto is built; Auto's is S38b | ZBM is the only mod that moves animals. Sick animals are rare, and the step needs a keeper where a plain send needs none |
| 9.14 | Z5 | A move that waits for an animal whose own move still waits isn't looked at until that one has gone (`runner.js` `open`). PZ2QoL's `waitsReady` looks at every wait at once and takes the animal in the middle to be staying, so the last of a chain was dropped; the carried file is unchanged | S38: Imamu waited for Babafemi, who waited for Runako |
| 9.15 | Z5 | The estimates' line names only the habitats the species lives in or goes to, not every one the programme looked at | S38: the game says it is "still measuring" every free habitat for a species that doesn't live there, so the line was on every plan |
| 9.16 | Z6 | No gate (3.5 as first written: the UI mode the game last set, and `IsPlayerAnimalMovementEnabled`) and no `Main/zbm.gate.lua`. S38b looks at what a run does while the player has the Move Animals screen open; a wait is added only if it does harm | `IsPlayerAnimalMovementEnabled` is a scenario's rule: where it is off, the game's animal list asks `IsMovementForAnimalAllowed` and says "blocked by scenario" (offline, `editors.park.animaldatabasetab.lua`). PZ2QoL's wait for the Move Animals screen was at most 6 s, and then it moved animals all the same. Two moves of one animal can't cross: a move asks first whether it is already being moved |
| 9.17 | Z6 | `kinautoledger.js` is carried whole, but its record of moves (`logAction`, `settleAction`), of refusals and of moves back (`noteReversal`) is not used | The run history has the moves; the two rules are dropped (spec 7.8) |
| 9.18 | Z6 | "Mourning" is no wait (spec 3.2, 6.3 as first written) | PZ2QoL's Auto never waits for a mourning to end; it weighs the litters lost to it when it plans (`kinprogramme.js` `packMourn`) |
| 9.19 | Z6 | On the page: the amber bar has no words (its key says "breeding season"), a species' status while it moves animals is "22 of 43", and the year stands at each spring only | The marks covered the bar's words, and "moving 22 of 43" and "Y70 Summer" were cut at the usual Font Size |
| 9.20 | Z6 | "Breeding programme" as a reason is nearly gone (spec 5.4): the mate who is still too young is named, and an animal with no mate where it goes says that it makes room | S38b: the reason said nothing. On a saved herd of 13 species 32 of 190 moves had it: 18 for a mate under age, 14 with no mate there |
| 9.21 | Z6 | No move is begun while the zoo is paused (spec 4.13): `zbm.moves.lua` sees that the zoo's own clock (`api.time.GetTotalTime`) stands still and answers "paused", and the run asks again for as long as it takes | S38b: BEAST's park tick comes while the zoo is paused, and a send to the trade centre made then was marked as failed after 12 s, though the game made it once time ran again. A move the game took just before the pause counts as made, so no later ask can miss it (found in review) |
| 9.22 | Z6 | Why is told twice (spec 5.4): a few words in the row, the whole reason on hover (`why.js`). A mate in it is "To breed with Madu", not "With Madu +3"; the others are in the tooltip. The record keeps the planner's words | It wasn't clear what "With" meant, and the longer words were cut in the row |
| 9.23 | Z6 | The moves a run had made when a quit cut it off get their year's hold as the zoo opens again (`runner.js` `settleRuns`) | Holds are noted as a move is made, but saved only at a run's start and end, so a quit lost them and Auto moved the same animals again (found in review) |
| 9.24 | Z6 | What is kept is held against the zoo's date once it has loaded (`settings.js` `loadedAt`) | It is the player's, not the save's: after loading a save a year older, a species wasn't due for 15 months (found in review) |
| 9.25 | Z6 | Hands off isn't dropped when the animal is out of the zoo as a run ends, as PZ2QoL does | The player set it, and Auto never asks before it moves an animal |
| 9.26 | Z7 | No `thin.js`: Thin out alone is a plan of `planner.js` without the search | It is Auto's own two halves (`prepareAutoRun`, `finishAutoRun`) with nothing between them. On 1,700 cases (seeded zoos, some with very strong genes, and a saved herd) it sends away the same animals as the thin-out in Auto's run. The pairs a 100% young depends on come from the search, so they are worked out for it (`perfectStateOf`, found in review) |
| 9.27 | Z7 | A leader too old to breed stays (`leaderBlockers`), though Auto's run sends it away before the programme | That is the programme's step: it finds the group its next leader |
| 9.28 | Z8 | Not PZ2QoL's code (`storagefetch`, `storagesend`, `tradejump`), only its way through the game's calls: a wanted animal's row is found by its GUID (`StorageGetIDAndAIDType`) and sent from Lua in the same frame. No rows are ticked and there is no 3 s countdown. The player's filters aren't loaded for a visit, through BEAST's hooks on Animal Storage | PZ2QoL took the GUIDs for unreadable, as it expected numbers, and matched by name and sex instead. Nothing is asked of the player (spec 4.12) |
| 9.29 | Z8 | Back in the zoo the arrivals aren't sent to the trade centre one at a time | They arrive in it (S39, 48 of 48) |
| 9.30 | Z9 | A picked animal isn't fetched just before its own move: all of a run's are fetched at its start, in one visit | Each visit takes the player to Animal Storage and back |
| 9.31 | Z9 | What Auto sent away, and the year's hold, are kept in mind when the animal is out of the zoo (the last 300); PZ2QoL forgets both | On a saved herd of 13 species, 3 of the 8 breeders one run sent away were fetched back by the next one; with this none |
| 9.32 | Z9 | A picked animal that doesn't come ends the run, though a move the game refuses doesn't | Found in review: of 58 plans on 12 seeded zoos a failed visit left a habitat with one sex in 28; in 12 when every animal comes. Nothing has moved yet at that point |
| 9.33 | | Habitats is the first setting on a species' panel, and by default the ones its animals are in, ticked. An empty one isn't taken by itself, but the ones a run emptied are kept (`settings.js` `placesOf`, `ranFrom`) | From play. Without the second part a species that lives alone, such as a leopard, would lose a habitat with each one a run sends away |

## 10. Changes for BEAST's docs

10.1. BEAST's phase 4 plan 5c points to this plan for part C's steps, as 5b points to Trade Center Master's release 1 plan.

## 11. Sources

- Spec: `docs/2026-12-15 Zoo Breeding Master spec.md` (draft 10).
- BEAST: `docs/2026-12-05 Phase 4 plan.md` (5c, 5d E1, E5, E6, E8, E9, E10; 6.2, 6.3); `packs/BEAST/Main/beast.modpages.lua`, `beast.store.lua`, `beast.tick.lua`.
- Trade Center Master: `docs/2026-12-08 Trade Center Master release 1 plan.md` (its layout and decisions 3.1, 3.2, 3.10).
- PZ2QoL fork, `main` `d9e56bf`.
- The options audit: notes folder `2026-12-14_zbm-options-audit.md`.
