<p align="center">
  <img src="docs/brand/zbm-wordmark.svg" width="500" alt="Zoo Breeding Master: animal breeding toolkit, a Planet Zoo 2 BEAST mod">
</p>

<h3 align="center">Master the family tree.</h3>

<p align="center">
  <a href="docs/player-guide.md">Player guide</a> ·
  <a href="#install">Install</a> ·
  <a href="#if-something-looks-wrong">Something wrong?</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#for-developers">For developers</a> ·
  <a href="#ai-disclosure">AI disclosure</a>
</p>

A Planet Zoo 2 mod that plans each species' breeding, shows you every move it plans and why, and makes the moves when you say so, or by itself with Auto.

<p align="center">
  <a href="docs/player-guide.md"><img src="docs/images/species.png" width="860" alt="One species in Zoo Breeding Master: its Auto runs, herd figures, last run and settings"></a>
</p>

<p align="center">
  <a href="docs/player-guide.md#auto"><img src="docs/images/auto-runs.png" width="50%" alt="The Auto runs of twelve species on a timeline"></a>
  <a href="docs/player-guide.md#runs"><img src="docs/images/run.png" width="48%" alt="A run's card: every move and the reason for it"></a>
</p>

Open it from the heart button in the zoo's tools, on the left. For each species, it:

- **Plans the breeding groups** for the best offspring. It follows the game's rules for the species and keeps close kin apart.
- **Shows each run as a card:** every move, the reason for it, and the herd's figures before and after.
- **Runs on Manual or on Auto.** On Manual, nothing moves until you press a button. On Auto, it runs the species by itself, every so often.
- **Thins out a species**, and brings animals back from Animal Storage.
- **Finds each animal a habitat.** In Animal Storage, **Find a habitat** sends the animals you pick to the zoo and puts each one in the best habitat for it.

## BEAST Ecosystem

| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | GitHub | Nexus | What it does |
|:---:|---|---|---|
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/BEAST/main/docs/brand/beast-paw.svg" width="40" height="40" alt=""> | [BEAST](https://github.com/bendoerr-planetzoo2-mods/BEAST) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/105) | **Unleash the ecosystem.** UI/UX Modding Framework and Loader. Lets mods share the game's screens. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/TradeCenterMaster/main/docs/brand/tcm-icon.svg" width="40" height="40" alt=""> | [Trade Center Master](https://github.com/bendoerr-planetzoo2-mods/TradeCenterMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/106) | **Master the market.** Discover market insights, list, trade, release and reprice your animals in bulk. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/ZooBreedingMaster/main/docs/brand/zbm-icon.svg" width="40" height="40" alt=""> | [Zoo Breeding Master](https://github.com/bendoerr-planetzoo2-mods/ZooBreedingMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/107) | **Master the family tree.** Plans each species' breeding and makes the moves, when you say so or by itself. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/ReleaseGroupMaster/main/docs/brand/rgm-icon.svg" width="40" height="40" alt=""> | [Release Group Master](https://github.com/bendoerr-planetzoo2-mods/ReleaseGroupMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/108) | **Master the return to the wild.** Optimize, pack and automate release groups. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/GeneLensMaster/main/docs/brand/glm-icon.svg" width="40" height="40" alt=""> | [Gene Lens Master](https://github.com/bendoerr-planetzoo2-mods/GeneLensMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/109) | **Master the gene pool.** Discover the game's hidden genetics. |

## Install

> [!NOTE]
> **Questions or trouble?** Come and ask on [Discord](https://discord.gg/xZvnJqwAX9).

> [!CAUTION]
> **Compatibility:** Don't use it with other mods that change the game's interface, unless they're BEAST mods too. Those mods take over a whole game screen, and Zoo Breeding Master won't show up on a screen another mod has taken.

1. Install [BEAST](https://github.com/bendoerr-planetzoo2-mods/BEAST) first: 1.0 or a newer 1.x.
2. Download the `ZooBreedingMaster` zip from [Nexus](https://www.nexusmods.com/planetzoo2/mods/107) or the [latest release](https://github.com/bendoerr-planetzoo2-mods/ZooBreedingMaster/releases/latest) and unzip it.
3. Close the game.
4. Open the game's folder. In Steam, right-click Planet Zoo 2, then **Manage** > **Browse local files**.
5. Put the `ZooBreedingMaster` folder in `Win64\ovldata`, next to the `BEAST` folder.
6. Start the game, open a zoo, and press the heart button in the tools on the left.
7. Pick a species and press **Run program**. Its card shows the planned moves. Press **Move now** or **Discard**.

**Updating?** Close the game and replace the old `ZooBreedingMaster` folder with the new one. Your settings and run history are kept, because they're in your player profile.

**Removing it?** Close the game and delete the `ZooBreedingMaster` folder. Its settings and history stay in your player profile, unused.

## If something looks wrong

> [!NOTE]
> **Questions or trouble?** Come and ask on [Discord](https://discord.gg/xZvnJqwAX9).

- **A run is making moves you don't want.** Press **Stop** on its card. It finishes the move under way and makes no more.
- **Auto is moving animals you'd rather move yourself.** Switch **Auto** off in the species' panel.
- **Some adults have left the zoo.** They're in your Animal Storage. Get them back with **Bring from storage** in the species' panel. If they left since you opened the zoo, they're still in its Trade Center. To keep an animal where it is, tick it in **Hands off**, under **More settings**.
- **There's no heart button, or a message says BEAST's mods are off.** The line at the bottom left of the main menu names the mods that loaded, and says why any were skipped. Another mod may have replaced the same screens, or the game was updated and you need a newer BEAST.
- **Found a bug?** You can also [open an issue](https://github.com/bendoerr-planetzoo2-mods/ZooBreedingMaster/issues) or talk to me on [Discord](https://discord.gg/xZvnJqwAX9). Say which species it was, what you pressed and what the run's card showed. If you have [BEAST Debug](https://github.com/bendoerr-planetzoo2-mods/BEAST/tree/main/packs/BEASTDebug), paste its log too.

## Maintenance Commitment

I am committing to maintain BEAST and its four mods for a minimum of 12 months (all of 2027), even if I stop playing. That means I'll make sure they continue to work with each game release, and I'll address issues and help troubleshoot.

## FAQ

**Will it sell or release my animals?**<br>
No. It only moves them between your habitats and Animal Storage.

**Does it run on its own?**<br>
Only if you turn Auto on for a species. Every species starts on Manual.

**Does it change my save?**<br>
It moves animals, and the game saves that like any move you make yourself. Its own settings and history are in your player profile, not your save.

**Why isn't it moving anything?**<br>
Check that the zoo isn't paused. It waits until the zoo is running again.

**Why does the game jump to Animal Storage?**<br>
**Bring from storage** has to go there, because a zoo can't take animals out of storage itself. Then it comes back, and the animals are in the zoo's Trade Center. Runs do the same while **plan with stored animals** is on.

That's all you need to play. Everything below is for developers.

---

# For developers

Zoo Breeding Master is a BEAST mod: Lua that registers it and makes the game's calls, and JavaScript and CSS for its page in the zoo and its part of Animal Storage.

| Path | What it is |
|---|---|
| `pack/ZooBreedingMaster/Main/database.zoobreedingmasterluadatabase.lua` | Registers the mod with BEAST |
| `pack/ZooBreedingMaster/Main/zbm.*.lua` | The game's calls: what the planner needs to know (`zbm.facts.lua`), which zoo is open (`zbm.zoo.lua`), moving an animal (`zbm.moves.lua`), and bringing animals from storage (`zbm.fetch.lua`) |
| `pack/ZooBreedingMaster/UI/UIGameface/js/mods/zbm/` | The page, the breeding algorithm, Auto, and the wiring to BEAST |
| `pack/ZooBreedingMaster/UI/UIGameface/css/mods/zbm.css` | The look of the page |
| `tests/` | Node and Python tests, and Lua tests in `tests/lua/` |
| `tools/` | The bare-global check for the Lua, and a reader for the game's mating rules |
| `docs/` | The player guide and the release notes. `docs/history/` has the spec and plan that 1.0.0 was built from |
| `docs/brand/` | The logo, colours and typefaces |

**The breeding algorithm** started as PZ2QoL's, by Mike's Studios. I reworked it in [my fork](https://github.com/bendoerr/planet-zoo-2-mods): breeding for 100% in every gene from the parents' gene strands, the game's limits for each group, leader pairs in packs, breeding seasons, and thinning out. [ACKNOWLEDGMENTS.md](ACKNOWLEDGMENTS.md) has the details.

**Build:** use BEAST's `tools/build_pack.py` from a BEAST checkout, with `--src` pointing at `pack/ZooBreedingMaster`. [AGENTS.md](AGENTS.md) has the full command.

**Test** (Node 22 or later, and Lua 5.3):

```
node --test "tests/**/*.test.mjs"
lua5.3 tests/lua/test_<name>.lua
```

- Some tests need a BEAST checkout. Set `BEAST` to its path. Without it, they're counted as skipped.
- To check the breeding algorithm and the game's calls against my PZ2QoL fork, set `PZ2QOL` to a clone of `bendoerr/planet-zoo-2-mods` at `d9e56bf`. Without it, those tests are counted as skipped. At another commit, the parity tests fail.

[AGENTS.md](AGENTS.md) has the rules for working in this repo.

---

## AI Disclosure

### What AI costs the planet

Planet Zoo 2 is a game that encourages conservation, and I use AI to make mods for it. AI runs in data centers that use a lot of electricity and water. Much of that electricity still comes from [burning fossil fuels](https://www.iea.org/reports/energy-and-ai/energy-supply-for-ai). That's bad for the climate and it's bad for animals. If that's why you don't like seeing AI in a Planet Zoo mod, I get it, and I think it's a fair reason to skip this one.

I still use AI, and I don't know what my share of the damage is. In December 2026 I started donating $100 a month to the [Renewable Energy Wildlife Institute](https://rewi.org). They fund and do research on building wind and solar without hurting wildlife, like stopping turbines when eagles or bats are near. I don't think a donation cancels anything out. It just seemed like the right place to start.

If you want to help too:

- **Go to a local hearing.** It's free. Clean energy projects often need local approval, and the folks who support them often don't show up.
- **Support a group that gets folks there.** [Greenlight America](https://www.greenlightamerica.org) does this across the US. A local group is great too.
- **Help protect wildlife near wind and solar.** [Donate to REWI](https://rewi.org/get-involved/donate/).

### How AI is used here

**AI wrote most of the code and documentation in Zoo Breeding Master. I directed all of it.**

I've been a software engineer for 20 years, and software craftsmanship is what I've built my name on. I won't put that name on anything that doesn't meet the standards I've held my whole career. That includes Zoo Breeding Master.

So no, it isn't vibe coded. Vibe coding tends to chase one thing, "it works", at the cost of everything else. I hold Zoo Breeding Master to four: it has to work, perform well, be good to use and be maintainable.

I work with AI the way a principal engineer works with junior engineers. I'm involved in every part of the project: I set the direction, make the calls and decide when something is good enough. I leave the typing to the AI, and it's very fast at it.

If the past year of AI has taught me anything, it's that the value of my work is in the outcome, and for me the outcome is more than "it works".

## License

[MIT license](LICENSE) · [Acknowledgments](ACKNOWLEDGMENTS.md)

Zoo Breeding Master is unofficial and isn't affiliated with Frontier Developments.
