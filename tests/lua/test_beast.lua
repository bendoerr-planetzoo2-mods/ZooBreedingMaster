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

-- the zoo's key and store through BEAST (release 1 plan Z4a): the park tick finds the key, the zoo's page gets it
package.preload["UI.Controllers.HUDUI"] = function() return G.subclass(require("UI2.ViewWrapper")) end
G.loadPlayer({})
local sZoo = "zoo-1"
api.world.GetWorldAPIs = function()
	return {
		franchise = { PlanetHubType_FranchiseOnline = 1, GetPlanetHubType = function() return 1 end,
			GetPlanetHubGuid = function() return "hub" end, GetCurrentZooGUID = function() return sZoo end },
		park = { GetParkName = function() return "Test Park" end },
	}
end
local function enterPark(sFrom)
	G.sWorld = "startscreenglobe"
	G.startScreen(true)
	G.advance(2)
	G.GameScript.TransitionToNewWorld(G.GameScript, sFrom or "startscreenglobe", "franchise")
	G.startScreen(false)
	G.sWorld = "franchise"
	G.advance(1)
	local oPark = require("UI.Controllers.HUDUI"):new()
	oPark:Init({ sViewName = "HUD", sViewAddress = "coui://UIGameface/HUD.html" })
	oPark:_Ready()
	G.advance(90)
	return oPark
end
local function askKey(oPark)
	local fn = oPark.tListeners.ZBM_ZooAsk and oPark.tListeners.ZBM_ZooAsk[1]
	if fn == nil then
		return "no listener"
	end
	fn("key")
	local e = oPark.tSent[#oPark.tSent]
	return e and e[1] == "ZBM_Zoo" and e[2].key or nil
end
local sKey = askKey(enterPark())
check(sKey == "f_hub_zoo-1", "in a zoo, its page gets the key: " .. tostring(sKey))
G.GameScript.TransitionToNewWorld(G.GameScript, "franchise", "startscreenglobe")
sZoo = "zoo-2"
sKey = askKey(enterPark())
check(sKey == "f_hub_zoo-2", "in the next zoo, its own: " .. tostring(sKey))
check(tMod.tStore ~= nil and tMod.tStore.nBudget == 262144, "BEAST takes the store's budget")

-- a visit to Animal Storage (plan Z8): through BEAST's own hooks the game's Move Animals screen stays shut for its animals
local tOpened = {}
package.preload["Editors.Shared.BaseUIMode"] = function() return { SetNewMode = function(sMode) tOpened[#tOpened + 1] = sMode end } end
local tFetch = require("ZBM.Fetch")
local BaseUIMode = require("Editors.Shared.BaseUIMode")
api.world.GetWorldAPIs = function() return { animals = { EntityIDToAnimalGUID = function(_, e) return "g" .. e end } } end
ZBMState.tFetch.tJob = { sStage = "sent", tSent = { g5 = true } }
BaseUIMode.SetNewMode("AnimalMovementMode", { tSelectedAnimals = { 5 } })
BaseUIMode.SetNewMode("AnimalMovementMode", { tSelectedAnimals = { 6 } })
BaseUIMode.SetNewMode("Demolish")
check(tFetch ~= nil and table.concat(tOpened, " ") == "AnimalMovementMode Demolish", "BEAST's hook on the Move Animals screen")
ZBMState.tFetch.tJob = nil
local tLoaded = {}
local Mode = { tSortFilterSettings = "the player's", _LoadSortFilterSettings = function(self) tLoaded[#tLoaded + 1] = self.tSortFilterSettings end,
	_SaveSortFilterSettings = function(self) self.tSortFilterSettings = "the visit's" end }
package.preload["StartScreen.Globe.AnimalStorageHubMode"] = function() return Mode end
ZBMState.tFetch.tJob = { sStage = "open" }
api.planetHub = { StorageUIResetFiltersToDefault = function() end, StorageUIClearFilterText = function() end }
local Storage = require("StartScreen.Globe.AnimalStorageHubMode")
Storage._LoadSortFilterSettings(Storage)
Storage._SaveSortFilterSettings(Storage)
ZBMState.tFetch.tJob = nil
check(#tLoaded == 0 and Mode.tSortFilterSettings == "the player's", "and on the filters Animal Storage loads and keeps")

G.done("test_beast (1 of 1 compared)")
