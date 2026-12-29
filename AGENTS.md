# Agent guide: Zoo Breeding Master

Read this first. Updated: 2026-12-23.

## 1. Bottom line

1.1. Zoo Breeding Master (ZBM) is a Planet Zoo 2 mod: the breeding mod, loaded through BEAST. It keeps the breeding algorithm that the owner reworked in their PZ2QoL fork, and gives it a new UI. Spec: `docs/2026-12-15 Zoo Breeding Master spec.md`. Build plan: `docs/2026-12-15 Zoo Breeding Master release 1 plan.md`. Work the plan's steps in order; each step is one PR.

1.2. Sister repos: `bendoerr-planetzoo2-mods/BEAST` (the loader; its phase 4 plan points to this plan for part C), `bendoerr/planet-zoo-2-mods` (PZ2QoL at `d9e56bf`: the breeding algorithm's source, read and cloned for parity, never changed; plan 7), `bendoerr-planetzoo2-mods/TradeCenterMaster` (the look, the table rows and Market Insights' species list).

1.3. If the codebase or the game contradicts a step, stop, record the deviation and its reason in the plan's section 9, then continue.

## 2. Rules

2.1. Never write to the game install or the Saves folder, except installing a mod into `<install>\Win64\ovldata\<Mod>`, only while the game is closed, after backing up the mods already there. PZ2QoL and BEAST's set are never installed together.

2.2. Do not commit game files or text extracted from the game (unpacked UI, Lua, localisation). They are Frontier's.

2.3. Branches and PRs; squash merges; never push to `main` or tags. Commit with the global git identity; commits are GPG-signed. Never override the identity or skip signing.

2.4. Line endings: LF (`.gitattributes`).

2.5. Docs: NATO style. Bottom line first, numbered paragraphs, tables. Grade facts **proven** (seen in game), **offline** (read from game files or tested outside the game) or **guess**.

2.6. Do not change Windows security settings; the owner sets them.

2.7. **The algorithm is carried over, not rewritten** (plan 2.1, 3.2). The fork's breeding code comes over as it is, under `js/mods/zbm/` with its module names, and changes only where it reads its inputs (the herd, the species' rules, the settings) and writes its results (moves, holds, notes). The owner tuned it over many rounds. A change to how it plans is the owner's call, never a review fix. Parity (plan 3.3) guards it.

2.8. **Actions are as the spec says.** No second-click confirms, armed states or confirm dialogs beyond the spec's (a Manual run's Planned card is the spec's review step, spec 4). This is the owner's rule from Trade Center Master's UI pass. A reviewer who thinks an action needs a confirm raises it as a question to the owner, not a change.

2.9. **Auto never asks** (spec 4.12). No review, notice, warning or restart button in Auto, and no state that waits for the player. What it did belongs on the timeline and the run cards.

2.10. **The look follows the game.** ZBM's pages follow BEAST's `DESIGN.md`: the game's own colours, sizes, icons, words and controls, with BEAST's shared classes (`fieldkit.css`) and Trade Center Master's table rows. A departure from the game needs the owner's explicit approval; review advice is not approval.

2.11. Commit subjects and PR titles are for readers who have never seen the plans. GitHub makes the PR title the commit subject on `main`, so write both the same way:

| Rule | Detail |
|---|---|
| Say what it does | The subject completes "If applied, this commit will …": imperative, capitalised, no full stop, no scope or prefix |
| Start with a gitmoji | The emoji itself, not its shortcode. Read the [whole list](https://raw.githubusercontent.com/carloscuesta/gitmoji/refs/heads/master/packages/gitmojis/src/gitmojis.json) and choose by intention |
| Plain words | No plan, spec, session or step codes (`Z5`, `S38`, `spec 4.12`). Mods by their full names |
| Short | At most 72 characters, not counting the gitmoji but counting the PR number GitHub adds, such as ` (#102)` |
| Body | Usually none: the PR has the detail. If there is one, it says what and why, with no manual line wrapping |
| Attribution | No "Co-Authored-By: Claude" or "Generated with" lines, in commits or PRs |

2.11.1. Example: `✨ Add a record for each run, with its figures and a reason per move (#5)`, not `Z2: the run's record, the card's figures, Why for every move, and compaction (#5)`.

## 3. Environment

| Item | Path |
|---|---|
| Game install | `D:\SteamLibrary\steamapps\common\Planet Zoo 2` |
| Mods folder | `<install>\Win64\ovldata` |
| cobra-tools and its Python | `C:\Users\Rowl\Projects\Helix\cache\tools` (`cobra-tools`, `venv`) |
| Lua 5.3.6 | cobra-tools' `modules\formats\utils\luadec\lua.exe` (and `luac.exe`); CI runs the same tests on every PR |
| PZ2QoL reference checkout (parity, `PZ2QOL`) | `C:\Users\Rowl\Projects\Helix\cache\pz2qol-ref` (sparse: `mods/PZ2QoL/UI`, `mods/PZ2QoL/Main`; at `d9e56bf`) |
| BEAST checkout (`BEAST`) | `C:\Users\Rowl\Projects\BEAST` |

## 4. Commands

| Task | Command (from this repo's root unless said) |
|---|---|
| Build the pack | from a BEAST checkout: `C:\Users\Rowl\Projects\Helix\cache\tools\venv\Scripts\python.exe tools\build_pack.py --cobra-tools C:\Users\Rowl\Projects\Helix\cache\tools\cobra-tools --python <same python> --src <ZooBreedingMaster>\pack\ZooBreedingMaster --out <scratch>` |
| Lua tests (Lua 5.3) | `<cobra-tools>\modules\formats\utils\luadec\lua.exe tests/lua/test_<name>.lua`; in CI, `lua5.3` |
| With BEAST's and PZ2QoL's own code | `BEAST=<BEAST checkout> lua tests/lua/test_beast.lua` (the registration, the zoo's key to its page), `PZ2QOL=<PZ2QoL checkout> lua tests/lua/test_facts.lua` (a species' rules and places, and Find a habitat's facts for one animal, as PZ2QoL's) and `tests/lua/test_moves.lua` (the game's calls for a move as PZ2QoL's) and `BEAST=<BEAST checkout> node --test tests/zoostore.test.mjs` (the data through BEAST's page store). Without `BEAST` the two BEAST tests are counted skips, unless `CI` is set or `BEAST_REQUIRED=1`: then they fail. CI checks out BEAST's `main` and sets `BEAST` |
| Bare globals | `python tools/check_globals.py --luac <luac> pack/ZooBreedingMaster/Main/*.lua`; its own test `python tests/test_check_globals.py <luac>` |
| Page tests (Node 22+) | `node --test "tests/**/*.test.mjs"` (about 3 minutes: the carried breeding tests) |
| Parity (plan 3.3) | `PZ2QOL=<PZ2QoL checkout at d9e56bf> node --test tests/parity.test.mjs` (about 45 s), and `tests/storagesend_parity.test.mjs` (Find a habitat's core word for word as PZ2QoL's) the same way. A missing checkout is a counted skip; one at another commit fails. Each PR says whether parity ran, at which commit, on how many cases |
| The game's mating rules, for the replay (once per game build) | `python tools/mating_rules.py C:\Users\Rowl\Projects\Helix\cache\game-source\pz2-game-source-<build>\data\animals.fdb C:\Users\Rowl\Projects\Helix\cache\mating-rules-<build>.json` (Python 3.11). The output is the game's data: never committed |
| Replay on the owner's herds (plan Z3, local only) | `PZ2QOL=<checkout> ZBM_SPECIES=C:\Users\Rowl\Projects\Helix\app\data\species.json ZBM_ROSTERS="C:\Users\Rowl\Projects\Helix\cache\out\data.json;C:\Users\Rowl\Projects\Helix\cache\pz2qol-backup\sim-2026-11-30\cradle2-2026-11-21-data.json" ZBM_MATING=C:\Users\Rowl\Projects\Helix\cache\mating-rules-27267441.json node --test tests/replay.test.mjs` (about 50 s). Rosters are Helix `scripts/pz.sh roster` output from the owner's saves: never committed. Without the rosters, the species or the mating rules, a counted skip; a roster that gives no zoo fails |
| Test builds | Every push to `main` whose tests pass publishes the pack as a pre-release, `v<version>.<yymmddhhmmss>` (the commit's time, UTC). The version in the game does not change (`.github/workflows/ci.yml`, job `pack`, which runs BEAST's `pack.yml`) |
| Cut a release | 1. Bump `version` in `pack/ZooBreedingMaster/Main/database.zoobreedingmasterluadatabase.lua` in a pull request and merge it. The notes list the commits since the last release; to write them by hand, add `docs/release-notes/vX.Y.Z.md`. 2. Preview: `gh workflow run release.yml -f tag=vX.Y.Z`, then read the run summary. 3. The owner pushes the tag on `main`: `git fetch origin && git tag vX.Y.Z origin/main && git push origin vX.Y.Z`. The release publishes only once CI on that commit has passed, and waits up to 20 minutes for a run still going |

## 5. Layout

| Path | What |
|---|---|
| `pack/ZooBreedingMaster/Main/database.zoobreedingmasterluadatabase.lua` | Registers with BEAST (`AddBEASTMod`) |
| `pack/ZooBreedingMaster/Main/zbm.*.lua` | Lua. `zbm.zoo.lua`: the open zoo's key (Z4a). `zbm.facts.lua`: what the planner needs besides the herd (Z4), and Find a habitat's facts for one animal (spec 8.5). `zbm.moves.lua`: one animal moved and confirmed (Z5). `zbm.fetch.lua`: stored animals brought here, a visit to Animal Storage and back (Z8), and the animals sent with Find a habitat handed to the zoo's page (spec 8.5) |
| `pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/` | Page code. The carried algorithm (Z1): `kin*.js` and `speciesnamecore.js` as PZ2QoL's; ZBM's changes in them are marked `ZBM:` (`kinprogtune.js`, `kinprogdeep.js`). `globals.js` (the global settings) and `log.js`. Then the run (Z2), the data kept per zoo (`zoostore.js` and its measure `slottext.js`, opened by `park.js`, Z4a). The main page (Z4): `page.js` puts together `specieslist.js`, `timeline.js`, `card.js` (its reasons worded by `why.js`) and `panel.js`, made of `ui.js`'s pieces, with their tooltips' texts in `tips.js`, and `ceiling.js`, the herd's figures over a species' runs (its full genes, expected young and chance of a 100% young); `planner.js` plans one run, or Thin out alone (Z7), from `herd.js` (BEAST's park data), `settings.js` (each species') and `asks.js` (the questions to `zbm.facts.lua`). The runs (Z5): `runner.js` makes a plan's moves in turn, `moves.js` asks `zbm.moves.lua` for each, `plancheck.js` says whether a plan still fits the zoo. Auto (Z6): `auto.js` says whose turn it is, plans it and gives it to `runner.js`, the page open or not. Storage (Z8): `fetch.js` asks `zbm.fetch.lua` for animals; `hub.js` is the hub page's script, its card over Animal Storage; `stored.js` puts stored breeders in a plan's herd (Z9), and `runner.js` fetches the picked ones first. Find a habitat (spec 8.5): `storagesendcore.js` is PZ2QoL's as it is; `storagesend.js` is its button in Animal Storage's panel (started by `hub.js`, through BEAST's component hook) and its run and card in the zoo (started by `park.js`), asking `zbm.facts.lua` (`place`) and `zbm.moves.lua` |
| `pack/ZooBreedingMaster/UI/UIGameface/css/mods/zbm.css` | The page's styles: every class the page's code uses is here (`tests/css.test.mjs`) |
| `tests/lua/` | Lua tests |
| `tests/` | Node tests (`*.test.mjs`): PZ2QoL's breeding tests as carried, `options.test.mjs` (spec 7), `parity.test.mjs`; `helpers/` (the seeded zoos), `fixtures/` |
| `tools/` | The bare-global check; `mating_rules.py` (the game's mating rules, for the replay) |

## 6. What the game does that a stand-in must copy

| Fact | Grade |
|---|---|
| A page's event calls a Lua listener as `fn(view, value)`: the view is `AddEventListener`'s last argument. Read the second one, as BEAST's `beast.swap.lua` does | proven (S37: ZBM's answered no ask) |
| A box just made or just shown reads 0 wide and high until a later frame. Measure boxes that stay in the page, and again later (`RECHECK_MS`); take a new box's size from its rem. `tests/helpers/dom.mjs` does the same with `fakeDocument(boxOf)` and `layOut` | proven for a page just shown (S37: names cut as at Font Size 100%); offline for a box just made (the game's own code measures in a later frame) |
| The game lets a species into almost every habitat, other species' included (`IsValidHabitatForAnimalsGUID`). The seeded zoos and the rosters allow only a few: `setup(seed, { open: true })` in `tests/planner.test.mjs` is as the game has it | proven (S37: plans put flamingos in with hyenas) |
| BEAST's herd data can be older than a move just made: a read begun before it can end after it. What needs to see the move waits for the second read after it (`runner.js`) | offline (`beast.parkfetch.lua`) |
| A press on a button goes on to what the button is in: Stop folded its card, whose head folds it. `tests/helpers/dom.mjs` does the same | proven (S38) |
| The game says it is "still measuring" every free habitat for a species that doesn't live there (`GetHabitatSpeciesOverallNavAreaData`) | proven (S38) |
| BEAST's park tick comes while the zoo is paused, by its button or by the Esc menu, and the page's timers go on. A send to the trade centre is taken then and made once time runs again | proven (S38b) |
| After leaving a zoo mid-run, by a quit or by Exit to Main Menu, the save has the run's record as it was when the run began: what the page writes as it closes doesn't reach the save. The animals stay where they were moved, and the next start settles the run by that (`runner.js` `settleRuns`) | proven (S38b) |
| Opening Trading & Storage keeps the zoo: its page and timers go on, its ticks stop, and animals sent to the trade centre since the zoo loaded stay in it, listed ones too | proven (S38) |
| A GUID is text in Lua. `planetHub.StorageGetIDAndAIDType(slot)` gives a storage row's GUID with kind 2, and an entity id with kind 0 for an animal that still has its body in the zoo; `animals:AnimalGUIDToEntityID` gives 0 for one that has none | proven (S39: 48 animals in four visits) |
| Animals sent to the zoo from Animal Storage are in its trade centre at once, the zoo paused too, and its count stays the same: it counts the account's whole storage | proven (S39: 197 of 250 before and after each visit) |
| The game hands them over for its Move Animals screen apart from that (`GetAndClearPendingSendToZooEntityIDs`, asked by its select mode each frame), and it can do so after they are in the zoo | proven (S39: after an Esc on the way back) |
| Of a stored animal the game tells genes, parents and stage of life, but no age | proven (S39b: 2 hyenas and 9 giraffes picked by plans, fetched and moved) |
| New data can redraw a button between its press and its release, and the click is lost. What the page draws by itself goes through `whenFree` (`page.js`) | proven (S37) |
| While a text box has the caret, Esc doesn't reach BEAST; the box's own `keydown` takes the caret out | proven (S37); the second part offline (`InputFieldBase.js`) |
