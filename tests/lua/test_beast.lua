-----------------------------------------------------------------------
--  BEAST accepts ZBM's registration (release 1 plan, Z0): BEAST's own
--  start-up stand-ins (the game's pack start order and Database.Main)
--  and BEAST's own registration code, from a BEAST checkout named by
--  the BEAST variable.
--  Run from the repo root with Lua 5.3:
--    BEAST=<BEAST checkout> lua5.3 tests/lua/test_beast.lua
--  Without BEAST the test is skipped with a counted line (plan 3.3): CI
--  has no BEAST checkout (BEAST is private).
--  Grade: offline. The stand-ins can hide game behaviour.
-----------------------------------------------------------------------
local sBEAST = os.getenv("BEAST")
if sBEAST == nil or sBEAST == "" then
	print("skipped: 0 of 1 compared (set BEAST to a BEAST checkout)")
	os.exit(0)
end
sBEAST = string.gsub(sBEAST, "[/\\]$", "")

local G = dofile(sBEAST .. "/tests/standins.lua")
G.DIRS[1] = sBEAST .. "/packs/BEAST/Main/"
table.insert(G.DIRS, "pack/ZooBreedingMaster/Main/")
local check = G.check

G.reset()
G.start({ "BEAST", "Content0", "ZooBreedingMaster" })
local Beast = require("BEAST.Core")
check(Beast ~= nil, "BEAST started")
local tMod = Beast and Beast.Mod("ZooBreedingMaster")
check(tMod ~= nil, "BEAST lists ZooBreedingMaster")
check(tMod ~= nil and tMod.sVersion == "0.1.0", "at version 0.1.0")
local tSkipped = Beast and Beast.Skipped() or {}
check(#tSkipped == 0, "no mod skipped" .. (tSkipped[1] and (": " .. tostring(tSkipped[1].sName) .. ", " .. tostring(tSkipped[1].sWhy)) or ""))

G.done("test_beast (1 of 1 compared)")
