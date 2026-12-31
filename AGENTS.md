# Agent guide: Zoo Breeding Master

Read this first. Updated: 2026-12-30.

## 1. Bottom line

1.1. Zoo Breeding Master (ZBM) is a Planet Zoo 2 mod that plans each species' breeding and moves the animals. It loads through BEAST. Its breeding algorithm is the one the owner reworked in their fork of PZ2QoL (Mike's QoL Toolbox, another Planet Zoo 2 mod); the UI is its own. What it does for a player: `docs/player-guide.md`.

1.2. Other repos it works with:

| Repo | What for |
|---|---|
| `bendoerr-planetzoo2-mods/BEAST` | The loader, and the pack builder |
| `bendoerr/planet-zoo-2-mods` at `d9e56bf` | PZ2QoL, where the breeding algorithm comes from. Read, and cloned for the parity tests, which check that ZBM plans exactly as PZ2QoL does. Never changed |
| `bendoerr-planetzoo2-mods/TradeCenterMaster` | ZBM's look, table rows and species list follow its own |

1.3. `docs/history/` has the spec and the plan that release 1 was built from. They are not kept up to date: where they differ from the code or this guide, they are out of date.

## 2. Rules

2.1. Never write to the game install or the Saves folder, except installing a mod into `<game>\Win64\ovldata\<Mod>`, only while the game is closed, after backing up the mods already there. Never install PZ2QoL together with BEAST and its mods.

2.2. Do not commit game files or text extracted from the game (unpacked UI, Lua, localisation). They are Frontier's.

2.3. Branches and PRs; squash merges; never push to `main` or tags. Commit with the global git identity; commits are GPG-signed. Never override the identity or skip signing.

2.4. Line endings: LF (`.gitattributes`).

2.5. Docs: NATO style. Bottom line first, numbered paragraphs, tables. Grade facts **proven** (seen in game), **offline** (read from game files or tested outside the game) or **guess**.

2.6. Do not change Windows security settings; the owner sets them.

2.7. **The algorithm is carried over, not rewritten.** The fork's breeding code comes over as it is, under `js/mods/zbm/` with its module names, and changes only where it reads its inputs (the herd, the species' rules, the settings) and writes its results (moves, holds, notes). The owner tuned it over many rounds. A change to how it plans is the owner's call, never a review fix. The parity tests guard it (4.2): each PR says whether they ran, at which PZ2QoL commit and on how many cases.

2.8. **A button does what it says at once.** No button needs a second press, and no dialog asks for confirmation. The one review step is for a species that isn't on Auto: **Run program** and **Thin out now** show the plan on a card, and nothing moves until **Move now**. This is the owner's rule. A reviewer who thinks an action needs a confirm raises it as a question to the owner, not a change.

2.9. **Auto never asks.** Auto plans and moves a species by itself. No review, notice, warning or restart button in Auto, and no state that waits for the player. What it did belongs on the timeline and the run cards.

2.10. **The look follows the game.** ZBM's pages follow BEAST's `DESIGN.md`: the game's own colours, sizes, icons, words and controls, with BEAST's shared classes (`fieldkit.css`) and Trade Center Master's table rows. A departure from the game needs the owner's explicit approval; review advice is not approval.

2.11. Commit subjects and PR titles are for readers who have never seen the plans. GitHub makes the PR title the commit subject on `main`, so write both the same way:

| Rule | Detail |
|---|---|
| Say what it does | The subject completes "If applied, this commit will …": imperative, capitalised, no full stop, no scope or prefix |
| Start with a gitmoji | The emoji itself, not its shortcode. Read the [whole list](https://raw.githubusercontent.com/carloscuesta/gitmoji/refs/heads/master/packages/gitmojis/src/gitmojis.json) and choose by intention |
| Plain words | No plan, spec, session or step codes. Mods by their full names |
| Short | At most 72 characters, not counting the gitmoji but counting the PR number GitHub adds, such as ` (#102)` |
| Body | Usually none: the PR has the detail. If there is one, it says what and why, with no manual line wrapping |

2.11.1. Example: `✨ Add a record for each run, with its figures and a reason per move (#5)`.

## 3. Environment

3.1. This guide writes a path that differs per computer as a name in angle brackets. Each computer's own paths are in `CLAUDE.local.md` in the main checkout (the first one `git worktree list` names). Git ignores that file.

| Name | What it is |
|---|---|
| `<game>` | Planet Zoo 2's install folder. Mods go in `<game>\Win64\ovldata` |
| `<BEAST>` | A checkout of BEAST |
| `<PZ2QoL>` | A checkout of `bendoerr/planet-zoo-2-mods` at `d9e56bf`. `mods/PZ2QoL/UI` and `mods/PZ2QoL/Main` are enough |
| `<cobra-tools>` | A checkout of [cobra-tools](https://github.com/OpenNaja/cobra-tools), which reads and builds the game's files |
| `<python>` | The Python that cobra-tools runs on |
| `<lua>`, `<luac>` | Lua 5.3 and its compiler. On Windows, cobra-tools has both in `modules\formats\utils\luadec` |
| `<game source>` | The game's own code and data, unpacked by BEAST's `tools/export_game_source.py` |

## 4. Commands

4.1. Run these from this repo's root, unless the row says otherwise.

| Task | Command |
|---|---|
| Build the pack | In `<BEAST>`: `<python> tools\build_pack.py --cobra-tools <cobra-tools> --python <python> --src <this repo>\pack\ZooBreedingMaster --out <a scratch folder>` |
| Page tests (Node 22 or later) | `node --test "tests/**/*.test.mjs"`. About 3 minutes, most of it the breeding algorithm's |
| Lua tests | `<lua> tests/lua/test_<name>.lua` |
| Bare globals in the Lua | In Git Bash: `python tools/check_globals.py --luac <luac> pack/ZooBreedingMaster/Main/*.lua`. Its own test: `python tests/test_check_globals.py <luac>` |
| The game's mating rules, for the replay test (once per game build) | `python tools/mating_rules.py <game source>\data\animals.fdb <out>.json` (Python 3.11). The output is the game's data: never commit it |

4.2. Some tests compare ZBM with other code or data. Without it, they are counted as skipped. Environment variables say where it is, for example in Git Bash: `PZ2QOL=<PZ2QoL> node --test tests/parity.test.mjs`.

| Variable | Set it to | Tests |
|---|---|---|
| `BEAST` | `<BEAST>` | Through BEAST's own code: the registration and which zoo is open (`tests/lua/test_beast.lua`), the data kept for each zoo (`tests/zoostore.test.mjs`) and the Find a habitat button (`tests/storagesend_page.test.mjs`, which tries `../BEAST` when the variable isn't set). With `CI` or `BEAST_REQUIRED=1` set, a missing checkout fails them |
| `PZ2QOL` | `<PZ2QoL>` | Parity: the same plans (`tests/parity.test.mjs`, about 45 seconds) and Find a habitat's rules word for word (`tests/storagesend_parity.test.mjs`). Both fail at another commit |
| `PZ2QOL` | `<PZ2QoL>` | The same questions and moves to the game (`tests/lua/test_facts.lua`, `tests/lua/test_moves.lua`). These don't check the commit |
| `PZ2QOL`, `ZBM_SPECIES`, `ZBM_ROSTERS`, `ZBM_MATING` | `<PZ2QoL>`, a species list, rosters separated by `;`, and the game's mating rules from 4.1 | The same plans on the owner's real herds (`tests/replay.test.mjs`, about 50 seconds). Helix, the owner's private save reader, writes the species list and the rosters, which are a save's animals as JSON. Never commit them. A roster with no zoo in it fails |

4.3. CI (`.github/workflows/ci.yml`) runs the Lua tests, the bare-global check and the page tests on every pull request, with BEAST's `main`, Lua 5.3, and Node 22 and 24. It has no PZ2QoL checkout and no herds, so parity and the replay only run on the owner's computer.

4.4. Builds and releases:

| Task | How |
|---|---|
| Test builds | Every push to `main` whose tests pass publishes the pack as a pre-release, `v<version>.<yymmddhhmmss>` (the commit's time, UTC). The version in the game does not change (`.github/workflows/ci.yml`, job `pack`, which runs BEAST's `pack.yml`) |
| Cut a release | 1. Bump `version` in `pack/ZooBreedingMaster/Main/database.zoobreedingmasterluadatabase.lua` in a pull request and merge it. The notes list the commits since the last release; to write them by hand, add `docs/release-notes/vX.Y.Z.md`. 2. Preview: `gh workflow run release.yml -f tag=vX.Y.Z`, then read the run summary. 3. The owner pushes the tag on `main`: `git fetch origin && git tag vX.Y.Z origin/main && git push origin vX.Y.Z`. The release publishes only once CI on that commit has passed, and waits up to 20 minutes for a run still going |

## 5. Layout

5.1. The repo:

| Path | What |
|---|---|
| `pack/ZooBreedingMaster/Manifest.xml` | The pack's ID. Keep it: without the file, the pack builder makes a new one |
| `pack/ZooBreedingMaster/Main/` | Lua: the registration with BEAST, and the game's calls |
| `pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/` | The page's code, the breeding algorithm and Auto |
| `pack/ZooBreedingMaster/UI/UIGameface/css/mods/zbm.css` | The page's styles. Every class the page's code uses is here (`tests/css.test.mjs`) |
| `tests/` | Node tests, with their helpers (`helpers/`, such as the seeded zoos) and `fixtures/`; Lua tests in `lua/`; `test_check_globals.py` |
| `tools/` | The bare-global check, and `mating_rules.py` |
| `docs/` | The player guide, the release notes, the logo and `history/`. The mod's Nexus page loads pictures from `docs/brand/nexus/` and `docs/images/`: don't rename or move them |

5.2. The Lua, in `Main/`:

| File | What |
|---|---|
| `database.zoobreedingmasterluadatabase.lua` | Registers with BEAST (`AddBEASTMod`) |
| `zbm.zoo.lua` | Which zoo is open: a key that keeps each zoo's data apart |
| `zbm.facts.lua` | What the planner needs besides the herd, and Find a habitat's facts for one animal |
| `zbm.moves.lua` | Moves one animal, and confirms it |
| `zbm.fetch.lua` | Brings stored animals: a visit to Animal Storage and back. Also hands the animals sent with Find a habitat to the zoo's page |

5.3. The page's code, in `js/mods/zbm/`:

| File | What |
|---|---|
| `park.js`, `hub.js` | Where the code starts: `park.js` in the zoo, `hub.js` in the hub, with its card over Animal Storage |
| `kin*.js`, `speciesnamecore.js` | The breeding algorithm and the species' names, carried over from PZ2QoL (2.7) |
| `storagesendcore.js` | Find a habitat's rules, word for word as PZ2QoL's. Don't edit it: a parity test compares the two |
| `planner.js` | Plans one run, or Thin out alone |
| `herd.js`, `stored.js`, `settings.js`, `asks.js` | What a plan is made from: BEAST's park data, stored breeders, each species' settings, and the questions to `zbm.facts.lua` |
| `plancheck.js` | Whether a plan still fits the zoo |
| `runner.js` | Makes a plan's moves in turn, fetching its stored animals first. Uses `moves.js` (asks `zbm.moves.lua`) and `fetch.js` (asks `zbm.fetch.lua`) |
| `auto.js` | Auto: whose turn it is. It plans, and gives the plan to `runner.js`, whether the page is open or not |
| `run.js`, `explain.js` | A run's record, with its figures and the reason for each move |
| `zoostore.js`, `slottext.js` | The data kept for each zoo, and how much room it takes |
| `page.js` | The main page, put together from `specieslist.js`, `timeline.js`, `card.js`, `panel.js` and `ceiling.js` (the herd's figures over its runs) |
| `ui.js`, `text.js` | The page's controls; how wide a text is, and cutting it to fit |
| `words.js`, `why.js`, `tips.js` | The words for runs, for each move's reason, and in the tooltips |
| `storagesend.js` | Find a habitat: its button in Animal Storage (started by `hub.js`), and its run and card in the zoo (started by `park.js`). It moves its animals itself, through `moves.js`, not `runner.js` |
| `globals.js`, `log.js` | The settings that apply to all zoos, from BEAST's settings page; the log of the carried-over code |

## 6. What the game does that a stand-in must copy

6.1. The tests run on stand-ins for the game's page and Lua. One that behaves better than the game hides bugs, so it must do these too.

| Fact | Grade |
|---|---|
| A page's event calls a Lua listener as `fn(view, value)`: the view is `AddEventListener`'s last argument. Read the second one, as BEAST's `beast.swap.lua` does | proven (ZBM read the first one, and answered none of the page's questions) |
| A box just made or just shown reads 0 wide and high until a later frame. Measure boxes that stay in the page, and again later (`RECHECK_MS`); take a new box's size from its rem. `tests/helpers/dom.mjs` does the same with `fakeDocument(boxOf)` and `layOut` | proven for a page just shown (names were cut as at Font Size 100%); offline for a box just made (the game's own code measures in a later frame) |
| The game lets a species into almost every habitat, other species' included (`IsValidHabitatForAnimalsGUID`). The seeded zoos and the rosters allow only a few: `setup(seed, { open: true })` in `tests/planner.test.mjs` is as the game has it | proven (plans put flamingos in with hyenas) |
| BEAST's herd data can be older than a move just made: a read begun before it can end after it. What needs to see the move waits for the second read after it (`runner.js`) | offline (`beast.parkfetch.lua`) |
| A press on a button also reaches what the button is in: **Stop** sits in its card's head, so pressing it folded the card too. `tests/helpers/dom.mjs` does the same | proven |
| The game says it is "still measuring" every free habitat for a species that doesn't live there (`GetHabitatSpeciesOverallNavAreaData`) | proven |
| BEAST's park tick comes while the zoo is paused, by its button or by the Esc menu, and the page's timers go on. The game accepts a send to the trade centre then, but only makes it once time runs again | proven |
| After leaving a zoo mid-run, by a quit or by Exit to Main Menu, the save has the run's record as it was when the run began: what the page writes as it closes doesn't reach the save. The animals stay where they were moved, and the next start settles the run by that (`runner.js` `settleRuns`) | proven |
| Opening Trading & Storage keeps the zoo: its page and timers go on, its ticks stop, and animals sent to the trade centre since the zoo loaded stay in it, listed ones too | proven |
| A GUID is text in Lua. `planetHub.StorageGetIDAndAIDType(slot)` gives a storage row's GUID with kind 2, and an entity id with kind 0 for an animal that still has its body in the zoo; `animals:AnimalGUIDToEntityID` gives 0 for one that has none | proven (48 animals in four visits) |
| Animals sent to the zoo from Animal Storage are in its trade centre at once, the zoo paused too, and its count stays the same: it counts the account's whole storage | proven (197 of 250 before and after each visit) |
| The game also hands those animals to its Move Animals screen, separately (its select mode calls `GetAndClearPendingSendToZooEntityIDs` each frame). That can come after they are in the zoo | proven (after an Esc on the way back) |
| Of a stored animal the game tells genes, parents and stage of life, but no age | proven (2 hyenas and 9 giraffes picked by plans, fetched and moved) |
| New data can redraw a button between its press and its release, and the click is lost. What the page draws by itself goes through `whenFree` (`page.js`) | proven |
| While a text box has the caret, Esc doesn't reach BEAST; the box's own `keydown` takes the caret out | proven; the second part offline (`InputFieldBase.js`) |
