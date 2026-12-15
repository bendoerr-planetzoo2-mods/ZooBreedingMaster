-----------------------------------------------------------------------
--  Database.ZooBreedingMasterLuaDatabase: Zoo Breeding Master 0.1.0.
--  The breeding mod: PZ2QoL's breeding algorithm with a new UI, the
--  main page in the zoo with its timeline, run cards and programme panel
--  (docs/2026-12-15 Zoo Breeding Master spec.md).
--  Needs BEAST 0.1.
--
--  Release 1 plan steps Z0 and Z4a: the registration, and the data kept
--  per zoo (zbm.zoo.lua, js/mods/zbm/zoostore.js). The page and the
--  settings arrive with Z4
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

-- ZBM.Zoo's function sName, the module loaded on first use (never at this
-- file's top level)
local function zoo(sName, ...)
	local bOk, Zoo = pcall(global.require, "ZBM.Zoo")
	if bOk and type(Zoo) == "table" then
		return Zoo[sName](...)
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
			park = { scripts = { "js/mods/zbm/park.js" } },
			-- every zoo's data in one slot (zoostore.js BUDGET, the same number)
			store = { budget = 262144, version = 1 },
			tick = { where = "park", fn = function() zoo("Tick") end },
			onWorld = function(sEvent) zoo("OnWorld", sEvent) end,
			onPage = function(oView, sWhere)
				if sWhere == "park" then
					zoo("Attach", oView)
				end
			end,
		})
	end,
}

Database.AddContentToCall = function(tContentToCall)
	pcall(table.insert, tContentToCall, BEASTEntry)
end
