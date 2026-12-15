-----------------------------------------------------------------------
--  ZBM.Zoo (zbm.zoo.lua; release 1 plan Z4a): the open zoo's key as
--  PZ2QoL's, found on the park tick, asked for by the page, gone with the
--  park.
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_zoo.lua
--  Grade: offline. module() and the game's calls below are stand-ins.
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

function module(sName)
	local t = package.loaded[sName] or {}
	package.loaded[sName] = t
	return t
end

-- the game: P is the open park, nil outside one
local nTime, P, nLookups = 100, nil, 0
api = {
	time = { GetTotalTimeUnscaled = function() return nTime end },
	world = { GetWorldAPIs = function()
		nLookups = nLookups + 1
		if P == nil then
			error("no world")
		end
		return {
			franchise = {
				PlanetHubType_FranchiseOnline = 1,
				GetCurrentZooGUID = function() return P.sZoo end,
				GetPlanetHubGuid = function() return P.sHub end,
				GetPlanetHubType = function() return P.nHubType end,
			},
			park = { GetParkName = function() return P.sName end },
		}
	end },
}
local fnFile = assert(loadfile("pack/ZooBreedingMaster/Main/zbm.zoo.lua"))
fnFile("ZBM.Zoo")
local Zoo = package.loaded["ZBM.Zoo"]

-- a page, as the game's view
local tSent, fnAsk = {}, nil
Zoo.Attach({
	AddEventListener = function(_, sEvent, _, fn)
		if sEvent == "ZBM_ZooAsk" then
			fnAsk = fn
		end
	end,
	TriggerEventAtNextAdvance = function(_, sEvent, t) tSent[#tSent + 1] = { sEvent, t } end,
})
local function ask()
	tSent = {}
	fnAsk("key")
	return #tSent == 1 and tSent[1][1] == "ZBM_Zoo" and tSent[1][2].key or nil
end
local function run(nSeconds)
	for _ = 1, nSeconds * 60 do
		nTime = nTime + 1 / 60
		Zoo.Tick()
	end
end

P = { sZoo = nil, sHub = "01a13bea-4343-7274-b48f-d0f705f863ea", nHubType = 1, sName = "Halcyon" }
run(15)
check(Zoo.Key() == nil and ask() == nil, "a Franchise zoo without its GUID yet: no key, however long, and the page gets no answer")
check(nLookups <= 16, "tried about once a second (" .. nLookups .. " in 15 s)")
P.sZoo, P.sHub = "01a14659-1111-2222-3333-444455556666", nil
run(15)
check(Zoo.Key() == nil and ask() == nil, "nor without its hub's, however long: the zoo would get a second key")
P.nHubType = nil
run(15)
check(Zoo.Key() == nil, "nor when the game doesn't say the mode either")
P.sHub, P.nHubType = "01a13bea-4343-7274-b48f-d0f705f863ea", 1
run(2)
local KEY_A = "f_01a13bea-4343-7274-b48f-d0f705f863ea_01a14659-1111-2222-3333-444455556666"
check(Zoo.Key() == KEY_A and ask() == KEY_A, "then hub and zoo GUIDs: " .. tostring(Zoo.Key()))
nLookups = 0
run(5)
check(nLookups == 0, "known: the game isn't asked again")

Zoo.OnWorld("hub-open")
check(Zoo.Key() == KEY_A, "Trading & Storage from the zoo keeps it")
Zoo.OnWorld("park-close")
check(Zoo.Key() == nil and ask() == nil, "the park's close forgets it: the next zoo can't get this one's key")
P = { sZoo = "01a13bed-9", sHub = "01a13bea", nHubType = 1, sName = "Halcyon" }
Zoo.Tick()
check(Zoo.Key() == "f_01a13bea_01a13bed-9", "the next zoo's own, at its first tick")

Zoo.OnWorld("park-close")
P = { sHub = "", nHubType = 2, sName = "Zoo d'\195\137t\195\169 1" }
Zoo.Tick()
local sOffline = Zoo.Key()
check(type(sOffline) == "string" and string.find(sOffline, "^o__Zoodt1_%x%x%x%x%x%x%x%x$") ~= nil, "an offline park: its name and a hash: " .. tostring(sOffline))
Zoo.OnWorld("park-close")
P.sName = "Zoo d'\195\137t\195\169 2"
Zoo.Tick()
check(Zoo.Key() ~= sOffline, "another name, another key")

Zoo.OnWorld("park-close")
P = { sZoo = "01a1", nHubType = 2, sName = "Sandbox" }
Zoo.Tick()
check(Zoo.Key() == "f__01a1", "a park the game says is offline, with a GUID but no hub, isn't waited for")

Zoo.OnWorld("park-close")
P = { sName = "Sandbox" }
run(9)
check(Zoo.Key() == nil, "a mode the game doesn't say is waited for")
run(3)
check(string.find(tostring(Zoo.Key()), "^o__Sandbox_") ~= nil, "then taken as offline")

Zoo.OnWorld("park-close")
P = nil
run(2)
check(Zoo.Key() == nil, "no world: no key, no error")

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)
