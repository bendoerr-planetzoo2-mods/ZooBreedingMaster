"""The game's mating rules for the replay on the owner's herds (release 1 plan Z3).

usage: python tools/mating_rules.py ANIMALS_FDB OUT_JSON

Reads the table Social_MatingRules from the game's animal database (animals.fdb, an SQLite file in
an unpacked game build) and writes it as JSON, keyed by the game's species id (AnimalType):

    { "source": "<ANIMALS_FDB>", "table": "Social_MatingRules",
      "species": { "Hyena_Spotted": { "MaleHasSingleMate": 1, "FemaleHasSingleMate": 0,
                   "OnlyLeaderMaleCanMate": 0, "OnlyLeaderFemaleCanMate": 1,
                   "MourningSeasons": 0.0 }, ... } }

PZ2QoL reads the same table in the game (GetMatingRules). The output is the game's data: write it
outside the repo (for example beside Helix's species.json) and never commit it. The replay reads it
from the path in ZBM_MATING (tests/replay.test.mjs).
"""
import json
import pathlib
import sqlite3
import sys

TABLE = "Social_MatingRules"
COLUMNS = ("AnimalType", "MaleHasSingleMate", "FemaleHasSingleMate", "OnlyLeaderMaleCanMate",
           "OnlyLeaderFemaleCanMate", "MourningSeasons")


def mating_rules(fdb):
    """The table's rows by species id. Raises sqlite3.Error when the table or a column is missing."""
    uri = pathlib.Path(fdb).resolve().as_uri() + "?mode=ro"
    con = sqlite3.connect(uri, uri=True)
    try:
        rows = con.execute(f"SELECT {', '.join(COLUMNS)} FROM {TABLE} ORDER BY AnimalType").fetchall()
    finally:
        con.close()
    return {r[0]: dict(zip(COLUMNS[1:], r[1:])) for r in rows}


def main(argv):
    if len(argv) != 3:
        print(__doc__.split("\n\n")[1], file=sys.stderr)
        return 2
    fdb, out = argv[1], argv[2]
    try:
        species = mating_rules(fdb)
    except sqlite3.Error as e:
        print(f"{fdb}: {e}", file=sys.stderr)
        return 1
    if not species:
        print(f"{fdb}: {TABLE} has no rows", file=sys.stderr)
        return 1
    doc = {"source": str(pathlib.Path(fdb).resolve()), "table": TABLE, "species": species}
    pathlib.Path(out).write_text(json.dumps(doc, indent=1) + "\n", encoding="utf-8")
    leader_m = sum(1 for r in species.values() if r["OnlyLeaderMaleCanMate"])
    leader_f = sum(1 for r in species.values() if r["OnlyLeaderFemaleCanMate"])
    print(f"{out}: {len(species)} species, leader male only {leader_m}, leader female only {leader_f}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
