# Zoo Breeding Master

A Planet Zoo 2 mod that plans each species' breeding, shows you every move it plans and why, and makes the moves when you say so, or by itself with Auto.

[Install](#install) · [Something wrong?](#if-something-looks-wrong) · [AI use](#how-ai-is-used-here) · [For developers](#for-developers)

Open it from the heart button in the zoo's tools, on the left. For each species, it:

- **Plans the breeding groups** with PZ2QoL's breeding algorithm, carried over unchanged. Tests check that it makes the same moves as PZ2QoL.
- **Shows each run as a card:** every move, the reason for it, and the herd's figures before and after.
- **Runs on Manual or on Auto.** On Manual, nothing moves until you press a button: **Move now**, **Bring from storage** or **Find a habitat**. On Auto, it runs the species by itself, every so often.
- **Thins out a species**, and brings animals back from Animal Storage. A zoo can't take an animal out of storage itself, so **Bring from storage** takes the game to the Animal Storage screen and back, and the animals arrive at the zoo's Trade Center.
- **Finds each animal a habitat.** In Animal Storage, **Find a habitat** sends the animals you pick to the zoo and puts each one in the best habitat for it.

It replaces PZ2QoL's Species board and Breeding window.

## Is it safe to install?

- **In your zoo, it only moves animals.** It moves them between your habitats and Animal Storage, with the game's own calls. It never buys, sells, releases or deletes an animal.
- **By default, spare adults go to Animal Storage.** Adults that won't breed, over what a group needs, leave the zoo for your Animal Storage, where they stay yours. To keep them in the zoo, set **Spare adults** to **Leave them**.
- **Nothing runs by itself until you turn Auto on**, one species at a time. Every species starts on Manual.
- **A run never moves an animal while the zoo is paused.** It waits, and carries on when the zoo does.
- **Its own data isn't in your zoo saves.** Its settings and run history are kept in your player profile, which is separate from your saves. The moves it makes are saved with your zoo, like moves you make yourself.
- **It never goes online.** Nothing in its code makes a network connection.
- **It's easy to remove.** It's one folder, which you can delete whenever the game is closed. Its settings and history stay in your player profile, unused.

## How AI is used here

**AI wrote most of the code and documentation in Zoo Breeding Master. I directed all of it.**

I've been a software engineer for 20 years, and software craftsmanship is what I've built my name on. I won't put that name on anything that doesn't meet the standards I've held my whole career. That includes Zoo Breeding Master.

So no, it isn't vibe coded. Vibe coding tends to chase one thing, "it works", at the cost of everything else. I hold Zoo Breeding Master to four: it has to work, perform well, be good to use and be maintainable.

I work with AI the way a principal engineer works with junior engineers. I'm involved in every part of the project: I set the direction, make the calls and decide when something is good enough. I leave the typing to the AI, and it's very fast at it.

If the past year of AI has taught me anything, it's that the value of my work is in the outcome, and for me the outcome is more than "it works".

## Install

> [!NOTE]
> There's no download yet. Version 0.1.0 is still being built.

1. Install [BEAST](https://github.com/bendoerr/BEAST) first, in its newest version. Early test builds of BEAST 0.1 lack parts Zoo Breeding Master needs.
2. Close the game.
3. Open the game's folder. In Steam, right-click Planet Zoo 2, then **Manage** > **Browse local files**.
4. Put the `ZooBreedingMaster` folder in `Win64\ovldata`, next to the `BEAST` folder.
5. Start the game, open a zoo, and press the heart button in the tools on the left.
6. Try a species on Manual first: press **Run programme**, read the planned moves on its card, then press **Move now** or **Discard**.

> [!CAUTION]
> Don't install it alongside PZ2QoL. PZ2QoL replaces both screens Zoo Breeding Master appears on, the zoo and Animal Storage, so BEAST keeps its mods off there and shows a notice saying so.

**Updating?** Close the game and replace the old `ZooBreedingMaster` folder with the new one. Your settings and run history are kept, because they're in your player profile.

**Removing it?** Close the game and delete the `ZooBreedingMaster` folder. Its settings and history stay in your player profile, unused.

## If something looks wrong

- **A run is making moves you don't want.** Press **Stop** on its card. The move under way finishes, and no more are made.
- **Auto is moving animals you'd rather move yourself.** Switch **Auto** off in the species' panel. Its runs stop after the move under way, and the species is on Manual.
- **Some adults have left the zoo.** By default, spare adults go to your Animal Storage, where they stay yours. Bring them back with **Bring from storage** in the species' panel. To keep them in the zoo, set **Spare adults** to **Leave them**.
- **No heart button, or a message says BEAST's mods are off.** Check BEAST's line at the bottom left of the main menu. It names the mods that loaded, and the ones that were skipped or failed, and says why any were skipped. If another mod, such as PZ2QoL, has replaced the same screens, remove it while the game is closed. If the game was just updated, look for a newer BEAST and Zoo Breeding Master.
- **Found a bug?** Report it on the [issue tracker](https://github.com/bendoerr/ZooBreedingMaster/issues). Say which species, what you pressed, and what the run's card showed. If you have [BEAST Debug](https://github.com/bendoerr/BEAST/tree/main/packs/BEASTDebug), copy its log into the report too.

That's all you need to play. Everything below is for developers.

---

# For developers

Zoo Breeding Master is a BEAST mod: Lua that registers it and makes the game's calls, and JavaScript and CSS for its page in the zoo and its part of Animal Storage.

| Path | What it is |
|---|---|
| `pack/ZooBreedingMaster/Main/database.zoobreedingmasterluadatabase.lua` | Registers the mod with BEAST |
| `pack/ZooBreedingMaster/Main/zbm.*.lua` | The game's calls: what the planner needs to know (`zbm.facts.lua`), which zoo is open (`zbm.zoo.lua`), moving an animal (`zbm.moves.lua`), and bringing animals from storage (`zbm.fetch.lua`) |
| `pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/` | The page, the breeding algorithm carried over from PZ2QoL, Auto, and the wiring to BEAST |
| `pack/ZooBreedingMaster/UI/UIGameface/css/mods/zbm.css` | The look of the page |
| `tests/` | Node and Python tests, and Lua tests in `tests/lua/` |
| `tools/` | The bare-global check for the Lua, and a reader for the game's mating rules |
| `docs/` | The spec and the release 1 plan |

**Build:** use BEAST's `tools/build_pack.py` from a BEAST checkout, with `--src` pointing at `pack/ZooBreedingMaster`. [AGENTS.md](AGENTS.md) has the full command.

**Test** (Node 22 or later, and Lua 5.3):

```
node --test "tests/**/*.test.mjs"
lua5.3 tests/lua/test_<name>.lua
```

- Some tests need a BEAST checkout. Set `BEAST` to its path. Without it, they're counted as skipped.
- To check the breeding algorithm and the game's calls against PZ2QoL's own code, set `PZ2QOL` to a clone of `bendoerr/planet-zoo-2-mods` at `d9e56bf`. Without it, those tests are counted as skipped. At another commit, the parity tests fail.

[AGENTS.md](AGENTS.md) has the rules for working in this repo.

## Licence and credits

MIT ([LICENSE](LICENSE)). Credits are in [ACKNOWLEDGMENTS.md](ACKNOWLEDGMENTS.md).

Zoo Breeding Master is unofficial and isn't affiliated with Frontier Developments.
