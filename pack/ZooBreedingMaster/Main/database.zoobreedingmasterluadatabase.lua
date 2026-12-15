-----------------------------------------------------------------------
--  Database.ZooBreedingMasterLuaDatabase: Zoo Breeding Master 0.1.0.
--  The breeding mod: PZ2QoL's breeding algorithm with a new UI, the
--  main page in the zoo with its timeline, run cards and programme panel
--  (docs/2026-12-15 Zoo Breeding Master spec.md).
--  Needs BEAST 0.1.
--
--  Release 1 plan step Z0: the registration only. The algorithm, the
--  pages and the settings arrive in later steps
--  (docs/2026-12-15 Zoo Breeding Master release 1 plan.md).
--
--  The game runs this file without catching errors (BEAST spec 2.55):
--  every global is a local taken before module(...) (2.56), and the
--  top level only builds tables.
--  Writes nothing to saves.
--  Uninstall: delete Win64\ovldata\ZooBreedingMaster while the game is
--  closed.
-----------------------------------------------------------------------
local global = _G
local pcall  = global.pcall
local table  = global.table

local Database = module(...)

-- only BEAST's names (BEAST spec 4.1): the game calls every hook it finds here
local BEASTEntry = {
	AddBEASTMod = function(fnAdd)
		fnAdd({
			name = "ZooBreedingMaster",
			version = "0.1.0",
			needsBEAST = "0.1",
		})
	end,
}

Database.AddContentToCall = function(tContentToCall)
	pcall(table.insert, tContentToCall, BEASTEntry)
end
