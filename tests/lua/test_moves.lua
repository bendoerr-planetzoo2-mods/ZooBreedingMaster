-----------------------------------------------------------------------
--  ZBM.Moves (zbm.moves.lua; release 1 plan Z5): one animal to a habitat
--  or the trade centre: what is checked first, the game's calls, how the
--  move is confirmed, and one answer whatever happens. With PZ2QOL set to
--  the PZ2QoL checkout, the same moves through PZ2QoL's own code make the
--  same calls on the same fake game; without it that part is a counted
--  skip (CI has no checkout).
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_moves.lua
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

-- the game: habitats 100 to 102, trade centre 900, animals by entity id
local HABITAT, TRADE = 1, 2
-- nZoo: the zoo's own clock, which stands still while it is paused (bPaused)
local nClock, nZoo, bPaused, tLog, A, G = 0, 0, false, {}, {}, {}
local function reset()
	tLog = {}
	A = { guid = "g7", where = HABITAT, home = 100, alive = true, preventers = {} }
	G = { tcMax = 150, tcCount = 7, reach = true, accept = true, send = true, can = true, staff = true, works = true }
end
reset()
local function note(s) tLog[#tLog + 1] = s end
local animals = {
	CurrentLocationType_Habitat = HABITAT, CurrentLocationType_TradeCentre = TRADE,
	EntityIDToAnimalGUID = function(_, e) return e == 7 and A.guid or nil end,
	IsAlive = function() return A.alive end,
	IsEscaped = function() return A.escaped == true end,
	IsAnimalBoxed = function() return A.boxed == true end,
	IsBoxAnimating = function() return false end,
	IsBoxingClaimed = function() return A.claimed == true end,
	GetRelocatePreventers = function() return A.preventers end,
	GetAnimalTransportData = function() return { bHasTransportJob = A.job == true, nTransportTargetEntity = A.target } end,
	GetCurrentLocationType = function() return A.where end,
	GetAssignedHabitatEntityID = function() return A.home end,
	IsValidHabitatForAnimalsGUID = function(_, h, t) return h ~= 101 and t[1] == "g7" end,
	CanSendAnimalToTradeCentre = function() return G.send end,
	AttemptToSendToTradeCentre = function(_, e)
		note("trade " .. e)
		if G.works and G.accept then A.where = TRADE end
		return G.accept
	end,
	RequestTransportToAssignedHabitat = function(_, e) note("home " .. e) A.job = G.works or nil end,
	RequestTransportToQuarantine = function(_, e) note("quarantine " .. e) end,
	IsAnimalInfected = function() return A.sick == true end,
	CanTransportToEntity = function(_, b, h) return G.can, 5 end,
	DoesTransportRequireStaff = function() return G.staff end,
	ClaimBoxing = function(_, e) note("claim " .. e) end,
	ReleaseBoxing = function(_, e) note("release " .. e) end,
	AttemptRequestToTransportAnimalToTarget = function(_, e, h, n)
		note("move " .. e .. " " .. h .. " " .. n)
		if G.works and G.accept then A.job = true end
		return G.accept
	end,
}
local APIS = {
	animals = animals,
	habitat = { IsAquarium = function() return false end },
	park = { GetTradeCentreMaxCapacity = function() return G.tcMax end, GetNumberOfAnimalsInTradeCentre = function() return G.tcCount end },
	facilities = { GetTradeCentres = function() return G.none and {} or { [900] = true } end, IsTradeCentre = function(_, e) return e == 900 end },
	staff = { CanStaffDeliverAnimalToFacility = function() return G.reach end },
}
api = {
	world = { GetWorldAPIs = function() return APIS end },
	time = { GetTotalTimeUnscaled = function() return nClock end, GetTotalTime = function() return nZoo end, GetPerformanceTimer = function() return 0 end, PerformanceTimeToMilliseconds = function() return 0 end },
	ui2 = { GetEntityName = function() return nil end },
}
assert(loadfile("pack/ZooBreedingMaster/Main/zbm.facts.lua"))("ZBM.Facts")
assert(loadfile("pack/ZooBreedingMaster/Main/zbm.moves.lua"))("ZBM.Moves")
local Moves = package.loaded["ZBM.Moves"]

-- the game calls a page's listener with the view, then the page's value
local tSent, fnAsk = {}, nil
Moves.Attach({
	AddEventListener = function(_, sEvent, _, fn, oSelf) if sEvent == "ZBM_Move" then fnAsk = function(v) fn(oSelf, v) end end end,
	TriggerEventAtNextAdvance = function(_, sEvent, sId, bMoved, sWhy) tSent[#tSent + 1] = { sEvent, sId, bMoved, sWhy } end,
})
-- frames of 0.1 s until the answer, and some more to see that it comes once
local function frames(n, fn)
	for i = 1, n do
		nClock = nClock + 0.1
		if not bPaused then nZoo = nZoo + 0.1 end
		if fn then fn(i) end
		Moves.Tick()
	end
end
local function move(sTo, sGuid, fn)
	tSent = {}
	fnAsk("m1\t7\t" .. (sGuid or "g7") .. "\t" .. sTo)
	frames(300, fn)
	check(#tSent == 1 and tSent[1][1] == "ZBM_Moved" and tSent[1][2] == "m1", "  one answer")
	return tSent[1][3], tSent[1][4], table.concat(tLog, ", ")
end

local bOk, sWhy, sLog = move("102")
check(bOk == true and sWhy == "" and sLog == "move 7 102 5", "to a habitat: the game's own Move, made once it has a transport job")
reset()
G.staff = false
bOk, sWhy, sLog = move("102")
check(bOk == true and sLog == "claim 7, move 7 102 5", "with no keeper needed: the box is claimed first")
reset()
G.staff, G.accept = false, false
bOk, sWhy, sLog = move("102")
check(bOk == false and sWhy == "The game refused the move" and sLog == "claim 7, move 7 102 5, release 7", "refused: the claim is given back")
reset()
A.where, A.home = TRADE, 100
bOk, sWhy, sLog = move("100")
check(bOk == true and sLog == "home 7", "from the trade centre to its own habitat: Return to habitat")
reset()
bOk, sWhy, sLog = move("trade")
check(bOk == true and sLog == "trade 7", "to the trade centre: the game's own Send to Trade Centre")
reset()
A.sick = true
bOk, sWhy, sLog = move("trade")
check(bOk == true and sLog == "trade 7", "a sick animal as any other (spec 7.6)")
reset()
G.works = false
bOk = move("trade", nil, function(i) if i == 20 then A.guid = nil end end)
check(bOk == true, "sent to the trade centre and gone from the zoo: made")

-- what the player reads when it can't be
for _, c in ipairs({
	{ "102", function() A.guid = "g8" end, "No longer in the zoo" },
	{ "102", function() A.guid = nil end, "No longer in the zoo" },
	{ "102", function() A.alive = false end, "No longer alive" },
	{ "102", function() A.escaped = true end, "It has escaped" },
	{ "102", function() A.preventers = { bListed = true } end, "Listed on the Market" },
	{ "trade", function() A.preventers = { bListed = true } end, "Listed on the Market" },
	{ "102", function() A.preventers = { bPregnant = true } end, "Pregnant: she stays until she gives birth" },
	{ "trade", function() A.preventers = { bInVetSurgery = true } end, "At the vet" },
	{ "102", function() A.job = true end, "Already being moved" },
	{ "102", function() A.claimed = true end, "Already being moved" },
	{ "100", function() end, "It is already there" },
	{ "trade", function() A.where = TRADE end, "It is already there" },
	{ "101", function() end, "The game does not allow this species here (wrong habitat type)." },
	{ "102", function() G.reach = false end, "No keeper can reach that habitat" },
	{ "102", function() G.can = false end, "The game can't move animals there now" },
	{ "trade", function() G.none = true end, "This zoo has no trade centre" },
	{ "trade", function() G.tcCount = 150 end, "The trade centre is full" },
	{ "trade", function() G.send = false end, "The game refused to send it to the trade centre" },
}) do
	reset()
	c[2]()
	bOk, sWhy, sLog = move(c[1])
	check(bOk == false and sWhy == c[3] and sLog == "", c[3] .. (sWhy ~= c[3] and " / " .. tostring(sWhy) or ""))
end
reset()
A.preventers = { bInfertile = true, bJuvenile = true, bInfected = true, bInjured = true, bCantBeSold = true }
check(move("102") == true, "what only stops a sale or a release doesn't stop a move")
reset()
animals.GetRelocatePreventers, A.keep = nil, animals.GetRelocatePreventers
check(move("102") == true, "the list not given: the move goes on")
animals.GetRelocatePreventers = function() return A.preventers end

-- one boxed before the move, as at the trade centre: the box says nothing
reset()
A.where, A.boxed, G.works = TRADE, true, false
bOk, sWhy, sLog = move("102")
check(bOk == false and sWhy == "The game didn't confirm the move" and sLog == "move 7 102 5", "boxed before, and nothing happens: not made")
reset()
A.where, A.boxed = TRADE, true
check(move("102") == true, "boxed before, and it gets a transport job: made")
reset()
G.works = false
check(move("102", nil, function(i) if i == 30 then A.boxed = true end end) == true, "boxed after the ask: made")
-- asked again after the page gave up on the first answer
reset()
A.job, A.target = true, 102
bOk, sWhy, sLog = move("102")
check(bOk == true and sLog == "", "on its way there already: made, and not asked of the game again")
reset()
A.job, A.target = true, 100
bOk, sWhy = move("102")
check(bOk == false and sWhy == "Already being moved", "on its way elsewhere: not made")

reset()
A.job, A.target = true, 900
bOk = move("trade")
check(bOk == true and #tLog == 0, "on its way to the trade centre already: made")
reset()
A.job, A.target = true, 100
bOk, sWhy = move("trade")
check(bOk == false and sWhy == "Already being moved", "on its way to a habitat, and sent to the trade centre: not made")

-- the zoo is paused: nothing is asked of the game
reset()
bPaused = true
bOk, sWhy, sLog = move("trade")
check(bOk == false and sWhy == "paused" and sLog == "", "the zoo is paused: told so, and the game isn't asked")
-- paused after the game took it, before it is confirmed: it makes it once the zoo runs again (S38b)
reset()
bPaused, G.works = false, false
bOk, sWhy, sLog = move("trade", nil, function(i) if i == 3 then bPaused = true end end)
check(bOk == true and sWhy == "" and sLog == "trade 7", "paused before it is confirmed: made")
reset()
bPaused, G.works = false, false
bOk, sWhy, sLog = move("102", nil, function(i) if i == 3 then bPaused = true end end)
check(bOk == true and sLog == "move 7 102 5", "the same for a habitat")
-- refused, then paused: refused
reset()
bPaused, G.accept = false, false
bOk, sWhy = move("102", nil, function(i) if i == 3 then bPaused = true end end)
check(bOk == false and sWhy == "The game refused the move", "refused, then paused: refused")
bPaused = false
-- a frame or two with no time in them is no pause
reset()
bOk = move("102", nil, function(i) bPaused = i % 4 == 0 end)
check(bOk == true, "a frame without time now and then: made")
bPaused = false
-- a game without that clock
reset()
local fnZoo = api.time.GetTotalTime
api.time.GetTotalTime = nil
check(move("102") == true, "no such clock: the move goes on")
api.time.GetTotalTime = fnZoo

-- accepted, but nothing happens
reset()
G.works = false
local nFrom = nClock
tSent = {}
fnAsk("m2\t7\tg7\t102")
frames(115)
check(#tSent == 0, "not confirmed yet after 11 s")
fnAsk("m3\t7\tg7\t100")
check(#tSent == 1 and tSent[1][2] == "m3" and tSent[1][3] == false and tSent[1][4] == "busy", "a second move meanwhile is refused at once")
frames(20)
check(#tSent == 2 and tSent[2][2] == "m2" and tSent[2][3] == false and tSent[2][4] == "The game didn't confirm the move", "not confirmed within 12 s")
tSent = {}
frames(50)
check(#tSent == 0 and #tLog == 1, "and the game is asked once only")
reset()
G.works = false
api.time.GetTotalTimeUnscaled = function() return nil end
tSent = {}
fnAsk("m4\t7\tg7\t102")
frames(3100)
check(#tSent == 1 and tSent[1][3] == false, "no clock from the game: it ends all the same")
api.time.GetTotalTimeUnscaled = function() return nClock end

-- BEAST's park guard holds the ticks back: a move the page has given up on isn't made later
reset()
tSent = {}
fnAsk("m4\t7\tg7\t102")
nClock = nClock + 11
frames(20)
check(#tSent == 1 and tSent[1][3] == false and tSent[1][4] == "wait" and #tLog == 0, "not begun within 10 s: not made, the page asks again")

-- the zoo closes meanwhile; a call that throws
reset()
G.works = false
tSent = {}
fnAsk("m5\t7\tg7\t102")
frames(3)
Moves.OnWorld("park-close")
A.job = true
frames(50)
check(#tSent == 0, "the zoo closed: no answer to a page that is gone")
reset()
local fnWorld = api.world.GetWorldAPIs
api.world.GetWorldAPIs = function() return nil end
tSent = {}
fnAsk("m6\t7\tg7\t102")
frames(50)
check(#tSent == 1 and tSent[1][3] == false and string.find(tSent[1][4], "^The move failed: ") ~= nil, "an error in the mod's own code is an answer too")
api.world.GetWorldAPIs = fnWorld
reset()
check(move("102") == true, "and the next move goes on")
tSent = {}
fnAsk("m7\txu1\tg7\t102")
fnAsk("m8\t7\t\t102")
fnAsk("m9\t7\tg7\tsomewhere")
check(#tSent == 3 and tSent[1][3] == false and tSent[3][3] == false, "an exhibit's animal, no GUID, a place that isn't one: refused")
check(Moves.Ask({}, "x") == false and Moves.Ask({}, "") == false, "an ask it can't read has no answer")

-- PZ2QoL's own code on the same game: the same calls
local sRef = os.getenv("PZ2QOL")
local fnKin = sRef and sRef ~= "" and loadfile((string.gsub(sRef, "[/\\]$", "")) .. "/mods/PZ2QoL/Main/pz2qol.kin.lua")
if fnKin then
	fnKin("PZ2QoL.Kin")
	local Kin = package.loaded["PZ2QoL.Kin"]
	Kin._ParkWorld = function() return APIS end
	local n, nSame = 0, 0
	for _, c in ipairs({
		{ "102", function() end }, { "102", function() G.staff = false end }, { "102", function() G.staff, G.accept = false, false end }, { "100", function() A.where = TRADE end },
		{ "102", function() A.where = TRADE end }, { "trade", function() end }, { "trade", function() G.tcCount = 150 end }, { "trade", function() G.send = false end }, { "101", function() end },
		{ "102", function() G.reach = false end }, { "102", function() G.can = false end }, { "100", function() end }, { "102", function() A.job = true end }, { "102", function() A.escaped = true end },
	}) do
		reset()
		c[2]()
		local bMine, _, sMine = move(c[1])
		reset()
		c[2]()
		local bRef
		Kin:Move({ TriggerEventAtNextAdvance = function(_, _, _, b) bRef = b end }, "r", "7", c[1] == "trade" and "trade:auto" or c[1])
		n = n + 1
		if sMine == table.concat(tLog, ", ") and bMine == bRef then
			nSame = nSame + 1
		else
			print("differs: " .. c[1] .. " (" .. n .. "): " .. sMine .. " / " .. table.concat(tLog, ", "))
		end
	end
	check(nSame == n, "the calls PZ2QoL makes")
	print("compared with PZ2QoL: " .. nSame .. " of " .. n)
else
	print("skipped: 0 of 14 compared (set PZ2QOL to the PZ2QoL checkout)")
end

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)
