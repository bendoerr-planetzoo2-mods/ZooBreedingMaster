-----------------------------------------------------------------------
--  ZBM.Fetch (zbm.fetch.lua; release 1 plan Z8): a visit to Animal
--  Storage and back: when it may begin, the rows found by GUID, the game's
--  Send to Zoo, its Move Animals screen kept shut for our animals only,
--  the player's filters, and one answer whatever happens. Find a habitat:
--  the animals the player sent with it go to the zoo's page instead of the
--  Move Animals screen (PZ2QoL's tests/lua/test_storagesend.lua part 1).
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_fetch.lua
--  Grade: offline. The game's calls below are stand-ins.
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

-- the game: animals in the zoo by GUID, the storage list's rows by slot, what was called
local nClock, nZoo, bPaused = 0, 0, false
local tZoo, tRows, tLog, tPending, G
local function reset()
	tZoo, tLog, tPending = { gHere = 70 }, {}, {}
	tRows = { animal_0 = { 70, 0 }, animal_1 = { "g1", 2 }, animal_2 = { "g2", 2 }, animal_3 = { "g3", 2 }, animal_4 = { "shoal", 4 } }
	G = { building = true, opens = true, lands = true }
	nClock, bPaused = nClock + 1000, false
	ZBMState.tFetch.tJob, ZBMState.tFetch.tFilters, ZBMState.tFetch.tDue = nil, nil, nil
end
ZBMState = { tFetch = { tHub = setmetatable({}, { __mode = "v" }) } }
local function note(s) tLog[#tLog + 1] = s end
local function notes(sLike)
	local n = 0
	for _, s in ipairs(tLog) do n = n + (string.find(s, sLike, 1, true) and 1 or 0) end
	return n
end
local animals = {
	AnimalGUIDToEntityID = function(_, guid) return tZoo[guid] or 0 end,
	EntityIDToAnimalGUID = function(_, e)
		for guid, x in pairs(tZoo) do if x == e then return guid end end
		return 0
	end,
}
local APIS = {
	animals = animals,
	facilities = { ParkHasBuildingForAnimalStorage = function() return G.building end },
	park = { GetNumberOfAnimalsInTradeCentre = function() return 167 end, GetTradeCentreMaxCapacity = function() return 250 end, GetAndClearPendingSendToZooEntityIDs = function()
		local t = tPending
		tPending = {}
		if #t > 0 then note("pending taken " .. #t) end
		return t, false
	end },
}
local oTransition = { ShowWorldTransition = function(_, b) note("transition " .. tostring(b)) end }
local oWorlds = {
	SetInitialHubScreen = function(_, n, s) note("screen " .. n .. " " .. s) end,
	GetWorldTransitionScreenUI = function() return oTransition end,
}
package.loaded["UI.Controllers.FrontEndUI"] = { HUB_ANIMAL_MARKET = 2, ANIMAL_MARKET_SCREEN_STORAGE = 1 }
local Mode = {}
package.loaded["StartScreen.Globe.AnimalStorageHubMode"] = Mode
package.loaded["BEAST.Log"] = { Append = function(_, _, s) note("log " .. s) end }
api = {
	world = { GetWorldAPIs = function() return APIS end, GetActive = function() return 1 end,
		GetScript = function() return { GetHUD = function() return { OnWorldTransition_OpenHUB = function() if not G.opens then error("no hub") end note("open") end } end } end },
	game = { GetEnvironment = function() return { RequireInterface = function() return oWorlds end } end },
	time = { GetTotalTimeUnscaled = function() return nClock end, GetTotalTime = function() return nZoo end },
	planetHub = {
		StorageGetIDAndAIDType = function(s)
			local r = tRows[s]
			if r == "bad" then error("bad row") end
			if r == nil then return nil end
			return r[1], r[2]
		end,
		StorageUISetAnimalsToBeSentToZoo = function(t, b)
			table.sort(t)
			note("send " .. table.concat(t, ",") .. " " .. tostring(b))
			if G.lands then
				for _, s in ipairs(t) do
					local e = 100 + tonumber(string.match(s, "%d+"))
					tZoo[tRows[s][1]] = e
					tPending[#tPending + 1] = e
				end
			end
		end,
		StorageUIResetFiltersToDefault = function() note("filters off") end, StorageUIClearFilterText = function() note("text off") end,
	},
}
assert(loadfile("pack/ZooBreedingMaster/Main/zbm.fetch.lua"))("ZBM.Fetch")
local Fetch = package.loaded["ZBM.Fetch"]

-- the pages: the game calls a page's listener with the view, then the page's value
local function view()
	local v = { tOn = {}, tSent = {} }
	v.AddEventListener = function(_, sEvent, _, fn, oSelf) v.tOn[sEvent] = function(x) fn(oSelf, x) end end
	v.TriggerEventAtNextAdvance = function(_, ...) v.tSent[#v.tSent + 1] = { ... } end
	v.last = function(sEvent)
		for i = #v.tSent, 1, -1 do if v.tSent[i][1] == sEvent then return v.tSent[i] end end
	end
	return v
end
local oZoo, oHub = view(), view()
Fetch.Attach(oZoo)
Fetch.AttachHub(oHub)
local function frames(nSeconds)
	for _ = 1, math.ceil(nSeconds * 10) do
		nClock = nClock + 0.1
		if not bPaused then nZoo = nZoo + 0.1 end
		Fetch.Tick()
	end
end
local nAsk = 0
local function ask(sGuids, bWaits)
	nAsk = nAsk + 1
	oZoo.tSent, oHub.tSent = {}, {}
	oZoo.tOn.ZBM_Fetch("f" .. nAsk .. "\t" .. (bWaits and 1 or 0) .. "\t" .. sGuids)
	return "f" .. nAsk
end
local function answer() return oZoo.last("ZBM_Fetched") end
local function here(a)
	local t = {}
	for s in string.gmatch(a[3], "[^,]+") do t[#t + 1] = s end
	table.sort(t)
	return table.concat(t, ",")
end
-- the list's rows
local function rows(id)
	local t = {}
	for s in pairs(tRows) do t[#t + 1] = s end
	table.sort(t)
	oHub.tOn.ZBM_VisitRows(id .. "\t" .. table.concat(t, ","))
end
local function setNewMode(sMode, tParams)
	local bOpened = false
	Fetch.SetNewMode(function(s) bOpened = s == sMode end, sMode, tParams)
	return bOpened
end

-- the game's select mode, each frame: the animals sent to the zoo go to the Move Animals screen. True when it opened
local function selectMode()
	local t = tPending
	tPending = {}
	return #t > 0 and setNewMode("AnimalMovementMode", { tSelectedAnimals = t })
end

-- two of three wanted, one of another species
reset()
local id = ask("Lion:g1,Lion:g2,Wild_Dog:g3")
frames(0.1)
check(notes("screen 2 1") == 1 and notes("open") == 1, "the game's own way to Animal Storage")
check(oHub.last("ZBM_Visit") == nil, "the hub page isn't told before the hub is open")
Fetch.OnWorld("hub-open")
local v = oHub.last("ZBM_Visit")
check(v and v[2] == id and v[3] == "Lion=2,Wild_Dog=1", "then it is, with each species' count")
rows("f999")
check(notes("send") == 0, "another visit's rows: nothing")
rows(id)
check(notes("send animal_1,animal_2,animal_3 false") == 1 and notes("transition true") == 1, "the wanted rows are sent in one go, and back to the zoo")
check(oHub.last("ZBM_VisitEnd")[2] == id and answer() == nil, "the card goes; no answer before the animals are there")
rows(id)
check(notes("send") == 1, "sent once")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101, 70 } }) and setNewMode("AnimalMovementMode", { tSelectedAnimals = {} }), "the Move Animals screen opens for others, or none")
check(setNewMode("Demolish", {}) and setNewMode("AnimalMovementMode", nil), "another mode, or no animals named: the game's")
check(#tPending == 3 and not selectMode(), "it stays shut for them")
Fetch.OnWorld("hub-close")
frames(0.1)
check(here(answer()) == "g1=101,g2=102,g3=103" and answer()[4] == "", "the answer: each animal's entity id")
check(notes("trade centre 167 of 250, now 167 of 250") == 1, "the trade centre's room before and after, in the log")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }), "the player's own Move opens it for them at once")

-- when the game hands the sent animals over. Seen in the game 2026-12-17: after the visit's answer, as the player had
-- pressed Esc meanwhile
local function visit(sWhen)
	reset()
	id = ask("Lion:g1,Lion:g2")
	frames(0.1)
	Fetch.OnWorld("hub-open")
	rows(id)
	Fetch.OnWorld("hub-close")
	local tLater = tPending
	if sWhen == "after" then tPending = {} end
	frames(0.1)
	check(here(answer()) == "g1=101,g2=102", "both are here, the game hands them over " .. sWhen .. " the answer")
	return tLater
end
visit("before")
check(notes("pending taken 2") == 1 and not selectMode(), "taken from the game too, for a player who came back in another mode than select")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }), "the player's own Move opens the screen")
local tLate = visit("after")
frames(2)
tPending = tLate
check(not selectMode(), "the Move Animals screen stays shut for them too")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }), "and then the player's own Move opens it")
tLate = visit("after")
frames(2)
tPending = { tLate[1] }
check(not selectMode(), "handed over one by one: shut for the first")
tPending = { tLate[2] }
frames(0.1)
check(notes("pending taken 1") == 1 and not selectMode(), "and the second is taken, in another mode than select")
visit("after")
frames(11)
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }), "never handed over: after ten seconds the screen opens as ever")
tLate = visit("after")
Fetch.OnWorld("hub-open")
Fetch.OnWorld("hub-close")
tPending = tLate
frames(0.1)
check(selectMode(), "the player went to Storage meanwhile: what they send is theirs")
tLate = visit("after")
ask("Lion:g3")
Fetch.OnWorld("hub-open")
Fetch.OnWorld("hub-close")
tPending = tLate
check(selectMode(), "also while the next ask still waits in the zoo")
tLate = visit("after")
Fetch.OnWorld("park-close")
tPending = tLate
check(selectMode(), "nor is anything kept for the next zoo")
tLate = visit("after")
id = ask("Lion:g3")
frames(0.1)
Fetch.OnWorld("hub-open")
rows(id)
Fetch.OnWorld("hub-close")
tPending = { 101, 102, 103 }
check(not selectMode(), "the next visit began meanwhile: shut for the animals of both")

-- ones already here need no visit
reset()
ask("Lion:gHere")
frames(0.1)
check(here(answer()) == "gHere=70" and notes("open") == 0, "already in the zoo: no visit")

-- the zoo paused: a run's ask waits, the player's press doesn't
reset()
bPaused = true
ask("Lion:g1", true)
frames(1)
check(answer()[4] == "paused" and notes("open") == 0, "paused: a run's ask is put off")
ask("Lion:g1", false)
frames(0.1)
check(notes("open") == 1, "the player's goes")
check(answer() == nil, "one visit at a time: no answer yet")
local sSecond = ask("Lion:g2")
check(answer()[2] == sSecond and answer()[4] == "busy", "a second ask is refused meanwhile")

-- the player's filters, as the game loads them when Storage opens and keeps them when it closes
local function storage(sPlayers)
	local tSeen = {}
	Fetch.LoadFilters(function(oMode) tSeen[#tSeen + 1] = "loaded " .. tostring(oMode.tSortFilterSettings) end, Mode)
	Mode.tSortFilterSettings = sPlayers
	Fetch.FiltersKept()
	return tSeen[1]
end
for _, sMine in ipairs({ "mine", false }) do
	reset()
	Mode.tSortFilterSettings = sMine or nil
	id = ask("Lion:g1,Lion:g2")
	frames(0.1)
	Fetch.OnWorld("hub-open")
	check(storage("the visit's") == nil and notes("filters off") == 1 and notes("text off") == 1, "a visit has none of the player's filters")
	check(Mode.tSortFilterSettings == (sMine or nil), "and they are there again afterwards: " .. tostring(sMine))
end
reset()
Mode.tSortFilterSettings = "mine"
check(storage("changed") == "loaded mine" and notes("off") == 0 and Mode.tSortFilterSettings == "changed", "the player's own visit: loaded and kept as ever")
reset()
Mode.tSortFilterSettings = "mine"
ask("Lion:g1")
check(storage("changed") == "loaded mine" and notes("off") == 0 and Mode.tSortFilterSettings == "changed", "also while an ask still waits for the zoo")

-- one that is gone from storage
reset()
tRows.animal_2 = nil
tRows.animal_00 = "bad"
id = ask("Lion:g1,Lion:g2")
frames(0.1)
Fetch.OnWorld("hub-open")
rows(id)
Fetch.OnWorld("hub-close")
frames(0.1)
check(notes("send animal_1 false") == 1 and here(answer()) == "g1=101", "one no longer there, and a row that can't be read: the other comes")

-- none of them
reset()
tRows.animal_1 = nil
id = ask("Lion:g1")
frames(0.1)
Fetch.OnWorld("hub-open")
rows(id)
check(notes("send") == 0 and notes("transition true") == 1, "none there: back to the zoo, nothing sent")
Fetch.OnWorld("hub-close")
frames(0.1)
check(answer()[3] == "" and answer()[4] == "No longer in storage", "and the answer says so")

-- the list never came; the player goes back; the hub doesn't open
reset()
id = ask("Lion:g1")
frames(0.1)
Fetch.OnWorld("hub-open")
oHub.tOn.ZBM_VisitOver("f999")
check(notes("transition") == 0, "another visit's end: nothing")
oHub.tOn.ZBM_VisitOver(id)
Fetch.OnWorld("hub-close")
frames(0.1)
check(notes("transition true") == 1 and answer()[4] == "Animal Storage showed no animals", "no list: back to the zoo")
reset()
ask("Lion:g1")
frames(0.1)
Fetch.OnWorld("hub-open")
Fetch.OnWorld("hub-close")
frames(0.1)
check(answer()[4] == "Nothing was sent" and oHub.last("ZBM_VisitEnd") ~= nil, "the player went back first: the card goes too")
reset()
ask("Lion:g1")
frames(0.1)
frames(21)
check(answer()[4] == "Animal Storage didn't open", "it never opens")
reset()
G.opens = false
ask("Lion:g1")
frames(0.1)
check(answer()[4] == "Animal Storage didn't open", "the game can't open it")
reset()
G.building = false
ask("Lion:g1")
frames(0.1)
check(answer()[4] == "This zoo has no trade centre" and notes("open") == 0, "no trade centre: no visit")

-- sent, and not there
reset()
G.lands = false
id = ask("Lion:g1")
frames(0.1)
Fetch.OnWorld("hub-open")
rows(id)
Fetch.OnWorld("hub-close")
frames(5)
check(answer() == nil, "an animal may take a moment to land")
frames(6)
check(answer() ~= nil and answer()[3] == "", "after ten seconds the answer comes without it")

-- an ask that waited while the player was elsewhere, and one whose zoo closes
reset()
ask("Lion:g1")
nClock = nClock + 60
frames(0.1)
check(answer()[4] == "wait" and notes("open") == 0, "the zoo came back a minute later: the page asks again")
ask("Lion:g1")
Fetch.OnWorld("park-close")
frames(1)
check(answer() == nil and notes("open") == 0, "the zoo closed: the ask is gone with its page")
ask("rubbish")
oZoo.tOn.ZBM_Fetch("x")
frames(0.1)
check(notes("open") == 0, "an ask that can't be read opens nothing")

-- a hub page that loads during the visit
reset()
id = ask("Lion:g1")
frames(0.1)
oHub.tOn.ZBM_VisitHello("")
check(oHub.last("ZBM_Visit")[2] == id, "a hub page that loads late is told")

-- Find a habitat: the arm from the hub page, the one Move Animals request it takes, the zoo's page
local nWall = 5000
api.time.GetPerformanceTimer = function() return nWall end
api.time.PerformanceTimeToMilliseconds = function(n) return n * 1000 end
reset()
Fetch.Attach(oZoo)
oZoo.tSent = {}
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101, 102 } }), "not armed: the game's Move screen")
Fetch.OnWorld("hub-open")
oHub.tOn.ZBM_SendArm("2")
Fetch.OnWorld("hub-close")
check(not setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101, 102 } }), "armed: the Move screen isn't opened")
local tArrived = oZoo.last("ZBM_SendArrived")
check(tArrived ~= nil and tArrived[3] == "101,102", "the animals go to the zoo's page")
check(setNewMode("Demolish", {}), "other modes as ever")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }), "the arm is used once")
local nBefore = #oZoo.tSent
oZoo.tOn.ZBM_SendAck(tostring(tArrived[2] - 1))
oZoo.tOn.ZBM_SendHello("")
check(#oZoo.tSent == nBefore + 1, "an acknowledgement of another hand-over doesn't count")
nBefore = #oZoo.tSent
oZoo.tOn.ZBM_SendHello("")
check(#oZoo.tSent == nBefore + 1 and oZoo.tSent[#oZoo.tSent][2] == tArrived[2], "a page that starts again is told again")
oZoo.tOn.ZBM_SendAck(tostring(tArrived[2]))
oZoo.tOn.ZBM_SendHello("")
check(#oZoo.tSent == nBefore + 1, "not once it acknowledged them")
oHub.tOn.ZBM_SendArm("1")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101, 102 } }), "more animals than were sent: the game's")
oHub.tOn.ZBM_SendArm("5")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 }, bIsExhibit = true }), "exhibit animals: the game's")
oHub.tOn.ZBM_SendArm("5")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { "g1" } }), "animals not named by entity id: the game's")
oHub.tOn.ZBM_SendArm("5")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 }, tReturnUIMode = {} }), "a Move screen that returns elsewhere: the game's")
oHub.tOn.ZBM_SendArm("5")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 }, nReturnManagementScreen = 2 }), "one that returns to a management screen: the game's")
oHub.tOn.ZBM_SendArm("5")
oHub.tOn.ZBM_SendDisarm("")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }), "the game's own Send to Zoo pressed: the game's")
oHub.tOn.ZBM_SendArm("5")
nWall = nWall + 601
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }), "an arm over ten minutes old: the game's")
oHub.tOn.ZBM_SendArm("5")
Fetch.OnWorld("hub-open")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }), "Trading & Storage opened again: the arm is gone")
oHub.tOn.ZBM_SendArm("x")
oHub.tOn.ZBM_SendArm("0")
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }), "an arm that can't be read: none")
oHub.tOn.ZBM_SendArm("2")
Fetch.OnWorld("park-close")
oZoo.tSent = {}
check(setNewMode("AnimalMovementMode", { tSelectedAnimals = { 101 } }) and oZoo.last("ZBM_SendArrived") == nil, "no zoo page: the game's")
Fetch.Attach(oZoo)
oHub.tOn.ZBM_SendArm("2")
check(not setNewMode("AnimalMovementMode", { tSelectedAnimals = { 103 } }) and oZoo.last("ZBM_SendArrived")[3] == "103", "fewer than were sent: taken")
Fetch.OnWorld("park-close")
Fetch.Attach(oZoo)
oZoo.tSent = {}
oZoo.tOn.ZBM_SendHello("")
check(oZoo.last("ZBM_SendArrived") == nil, "the next zoo's page isn't given the last zoo's animals")
-- a visit's animals are the visit's, armed or not
id = ask("Lion:g1")
frames(0.1)
Fetch.OnWorld("hub-open")
rows(id)
oHub.tOn.ZBM_SendArm("1")
Fetch.OnWorld("hub-close")
tLate = tPending
tPending = {}
frames(0.1)
oZoo.tSent = {}
check(not setNewMode("AnimalMovementMode", { tSelectedAnimals = tLate }) and oZoo.last("ZBM_SendArrived") == nil, "a visit's animal stays in the trade centre, not placed")

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)
