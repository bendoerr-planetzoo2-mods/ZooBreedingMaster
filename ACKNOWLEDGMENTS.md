# Acknowledgments

| Who | What | How Zoo Breeding Master uses it |
|---|---|---|
| Mike's Studios | Mike's QoL Toolbox for Planet Zoo 2 (PZ2QoL) | Zoo Breeding Master's breeding algorithm started as PZ2QoL's. Ben Doerr reworked it in the fork `bendoerr/planet-zoo-2-mods`: breeding for 100% in every gene from the parents' gene strands, the game's limits for each group, leader pairs in packs, breeding seasons, and thinning out. Zoo Breeding Master carries over the fork's version (commit d9e56bf) with its tests (release 1 plan 2.1, 3.2); the screens around it are new. PZ2QoL is also Zoo Breeding Master's reference for what the game allows: game calls, event names, data paths, timings, limits and crash guards. |
| Ben Doerr | [BEAST](https://github.com/bendoerr-planetzoo2-mods/BEAST) | Loads Zoo Breeding Master onto the game's pages; builds its pack (`tools/build_pack.py`); its bare-global check is a copy of BEAST's. |
| Ben Doerr | [Trade Center Master](https://github.com/bendoerr-planetzoo2-mods/TradeCenterMaster) | The look, the table rows and Market Insights' species list. |
| OpenNaja and contributors | cobra-tools | Reading and building the game's archives (OVL files). |

Planet Zoo 2 is a game by Frontier Developments. Zoo Breeding Master is unofficial and not affiliated with Frontier.
