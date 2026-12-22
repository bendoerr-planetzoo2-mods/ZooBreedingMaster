-----------------------------------------------------------------------
--  Database.ZooBreedingMasterLuaDatabase: Zoo Breeding Master 0.1.0.
--  The breeding mod: PZ2QoL's breeding algorithm with a new UI, the
--  main page in the zoo with its timeline, run cards and programme panel
--  (docs/2026-12-15 Zoo Breeding Master spec.md).
--  Needs BEAST 0.1.
--
--  Release 1 plan steps Z0, Z4a, Z4, Z5 and Z8: the registration, the data kept
--  per zoo (zbm.zoo.lua, js/mods/zbm/zoostore.js), the main page
--  (js/mods/zbm/page.js), what the planner needs from the game
--  (zbm.facts.lua), the moves (zbm.moves.lua), the visits to Animal
--  Storage (zbm.fetch.lua, js/mods/zbm/hub.js) and the global settings
--  (docs/2026-12-15 Zoo Breeding Master release 1 plan.md).
--
--  The game runs this file without catching errors (BEAST spec 2.55):
--  every global is a local taken before module(...) (2.56), and the
--  top level only builds tables.
--  Saves only through BEAST's store: ZBM's slot in the player profile.
--  Nothing in park saves (spec 12.4).
--  Uninstall: delete Win64\ovldata\ZooBreedingMaster while the game is
--  closed.
-----------------------------------------------------------------------
local global = _G
local pcall  = global.pcall
local table  = global.table
local type   = global.type

local Database = module(...)

-- function sName of each of ZBM's modules that has it, the modules loaded
-- on first use (never at this file's top level); one's error doesn't stop
-- the others, and the first is passed on for BEAST to count and report
local MODULES = { "ZBM.Zoo", "ZBM.Facts", "ZBM.Moves", "ZBM.Fetch" }
local function each(sName, ...)
	local sErr = nil
	for i = 1, #MODULES do
		local bOk, t = pcall(global.require, MODULES[i])
		if bOk and type(t) == "table" and type(t[sName]) == "function" then
			local bRan, sWhy = pcall(t[sName], ...)
			if not bRan then
				sErr = sErr or sWhy
			end
		end
	end
	if sErr ~= nil then
		global.error(sErr, 0)
	end
end

-- only BEAST's names (BEAST spec 4.1): the game calls every hook it finds here
local BEASTEntry = {
	AddBEASTMod = function(fnAdd)
		fnAdd({
			name = "ZooBreedingMaster",
			version = "0.1.0",
			needsBEAST = "0.1",
			overlay = "ZooBreedingMaster/UI/ZooBreedingMasterUI",
			park = { css = { "css/mods/zbm.css" }, scripts = { "js/mods/zbm/park.js" } },
			hub = { css = { "css/mods/zbm.css" }, scripts = { "js/mods/zbm/hub.js" } },
			-- at most 98rem wide, as Trade Center Master's (spec 3.1)
			pages = { { name = "Main", title = "Zoo Breeding Master", icon = "img/icons/Icon_Heart.svg", width = 98, where = "park" } },
			-- the global settings (spec 7.5): how hard a run searches, and the optimiser of Manual runs; BEAST's settings
			-- page shows the options as they are written here (js/mods/zbm/globals.js reads them)
			settings = {
				{ key = "search", type = "choice", options = { "Quick", "Standard", "Long", "Very long" }, default = "Standard", help = "Classic search" },
				{ key = "optimiser", type = "choice", options = { "Classic", "Deep" }, default = "Classic", help = "Optimizer for Manual runs" },
				{ key = "deep", type = "choice", options = { "Quick", "Standard", "Thorough", "Extreme", "Marathon", "Custom" }, default = "Standard", help = "Deep search" },
				{ key = "deepStarts", type = "choice", options = { "1", "2", "4", "8", "16", "32", "64", "128", "256", "512", "1024", "2048", "4096" }, default = "16", help = "Custom: starts" },
				{ key = "deepEffort", type = "choice", options = { "0.5", "1", "2", "4", "8" }, default = "1", help = "Custom: effort" },
				{ key = "deepRepair", type = "choice", options = { "Off", "Light", "Strong" }, default = "Light", help = "Custom: repair" },
				{ key = "deepMinutes", type = "choice", options = { "1", "2", "5", "10", "30", "60", "180", "480", "No limit" }, default = "30", help = "Custom: minutes" },
				{ key = "deepPatience", type = "choice", options = { "Off", "1", "2", "4", "8" }, default = "Off", help = "Custom: stop after rounds with no gain" },
				-- a run may then take the player to Animal Storage and back, Auto's too (spec 8.4)
				{ key = "stored", type = "boolean", default = false, help = "Advanced: plan with stored animals" },
			},
			-- every zoo's data in one slot (zoostore.js BUDGET, the same number)
			store = { budget = 262144, version = 1 },
			tick = { where = "park", fn = function() each("Tick") end },
			onWorld = function(sEvent) each("OnWorld", sEvent) end,
			onPage = function(oView, sWhere)
				each(sWhere == "park" and "Attach" or "AttachHub", oView)
			end,
		})
	end,
	-- a visit to Animal Storage (zbm.fetch.lua): no Move Animals screen for the animals it sent, nor for those sent with Find a
	-- habitat, and none of the player's filters
	AddBEASTHooks = function(fnAdd)
		local function fetch()
			return global.require("ZBM.Fetch")
		end
		fnAdd({ module = "Editors.Shared.BaseUIMode", func = "SetNewMode", around = function(...) return fetch().SetNewMode(...) end })
		fnAdd({ module = "StartScreen.Globe.AnimalStorageHubMode", func = "_LoadSortFilterSettings", around = function(...) return fetch().LoadFilters(...) end })
		fnAdd({ module = "StartScreen.Globe.AnimalStorageHubMode", func = "_SaveSortFilterSettings", after = function() fetch().FiltersKept() end })
	end,
}

Database.AddContentToCall = function(tContentToCall)
	pcall(table.insert, tContentToCall, BEASTEntry)
end
