-----------------------------------------------------------------------
--  The registration (release 1 plan, Z0): the database file adds one
--  BEAST entry, and its AddBEASTMod gives ZBM's name, version and the
--  BEAST it needs.
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_registration.lua
--  Grade: offline. module() below stands in for the game's.
-----------------------------------------------------------------------
local nFailed = 0
local function check(bOk, sWhat)
	if bOk then
		print("ok   " .. sWhat)
	else
		nFailed = nFailed + 1
		print("FAIL " .. sWhat)
	end
end

-- the game's module(...): a table kept in package.loaded under the name
function module(sName)
	local t = package.loaded[sName] or {}
	package.loaded[sName] = t
	return t
end

local NAME = "Database.ZooBreedingMasterLuaDatabase"
local fnFile = assert(loadfile("pack/ZooBreedingMaster/Main/database.zoobreedingmasterluadatabase.lua"))
fnFile(NAME)
local Database = package.loaded[NAME]
check(type(Database) == "table" and type(Database.AddContentToCall) == "function", "AddContentToCall is defined")

local tContent = {}
Database.AddContentToCall(tContent)
check(#tContent == 1, "one entry added")

local tEntry = tContent[1] or {}
local nKeys = 0
for _ in pairs(tEntry) do
	nKeys = nKeys + 1
end
check(nKeys == 2 and type(tEntry.AddBEASTMod) == "function" and type(tEntry.AddBEASTHooks) == "function", "the entry holds only AddBEASTMod and AddBEASTHooks")

local tMods = {}
tEntry.AddBEASTMod(function(t) tMods[#tMods + 1] = t end)
check(#tMods == 1, "AddBEASTMod adds one mod")

local tMod = tMods[1] or {}
check(tMod.name == "ZooBreedingMaster", "name is ZooBreedingMaster")
check(type(tMod.version) == "string" and string.find(tMod.version, "^%d+%.%d+%.%d+$") ~= nil, "version is x.y.z")
check(tMod.needsBEAST == "0.1", "needs BEAST 0.1")
local tStored = nil
for _, t in ipairs(tMod.settings or {}) do
	if t.key == "stored" then tStored = t end
end
check(tStored ~= nil and tStored.type == "boolean" and tStored.default == false, "Plan with stored animals is off by default")
for sWhere, t in pairs({ park = tMod.park or {}, hub = tMod.hub or {} }) do
	for _, tList in pairs(t) do
		for _, sFile in ipairs(tList) do
			check(io.open("pack/ZooBreedingMaster/UI/UIGameface/" .. sFile) ~= nil, sWhere .. ": " .. sFile .. " is in the pack")
		end
	end
end

-- the hooks reach ZBM.Fetch
local tHooks = {}
tEntry.AddBEASTHooks(function(t) tHooks[t.func] = t end)
local tCalls = {}
package.loaded["ZBM.Fetch"] = {
	SetNewMode = function(fnNext, sMode) tCalls[#tCalls + 1] = sMode return fnNext(sMode) end,
	LoadFilters = function(fnNext, o) tCalls[#tCalls + 1] = "load" return fnNext(o) end,
	FiltersKept = function() tCalls[#tCalls + 1] = "kept" end,
}
local v = tHooks.SetNewMode.around(function(s) return s .. " opened" end, "AnimalMovementMode")
tHooks._LoadSortFilterSettings.around(function() end, {})
tHooks._SaveSortFilterSettings.after()
check(v == "AnimalMovementMode opened" and table.concat(tCalls, " ") == "AnimalMovementMode load kept", "the three hooks of a visit to Animal Storage")

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)
