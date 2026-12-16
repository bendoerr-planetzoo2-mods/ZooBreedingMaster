-----------------------------------------------------------------------
--  ZBM.Moves: one animal to a habitat or the trade centre (release 1
--  plan Z5, 3.11, 3.12; spec 4.11, 8.3). The calls are PZ2QoL's
--  (Kin.Move, pz2qol.kin.lua:1780-1894 at d9e56bf) without its
--  quarantine step (spec 7.6): the game's own Move and Send to Trade
--  Centre.
--
--  The zoo's page asks "id<TAB>entity id<TAB>GUID<TAB>to" (event ZBM_Move;
--  to: a habitat's entity id, or "trade") and gets one answer:
--  ZBM_Moved(id, moved, why). One animal at a time: an ask while another
--  move is in hand is refused ("busy"), and one the park guard kept back
--  for START_S seconds isn't made any more ("wait"): the page asks again.
--  While the zoo is paused (its own clock stands still) the answer is
--  "paused" and nothing is begun: the game takes a send to the trade
--  centre then and makes it once time runs again (S38b), so it can't be
--  confirmed. The page asks again until the zoo runs. Paused after the
--  game took the move, before it is confirmed: made, for the same reason.
--
--  Work: on BEAST's park tick, under its park guard. The first tick after
--  the ask checks the animal and asks the game; the next ones look at that
--  animal every LOOK_FRAMES frames until the game has it on its way (a
--  transport job or a box) or where it was sent, for CONFIRM_S seconds at
--  most. A move counts as made when the animal is on its way: a keeper's
--  walk takes park time, which stands still while the zoo is paused.
--  The why is what the player reads on the move's row.
--  State lives in the global ZBMState (BEAST spec 2.46).
-----------------------------------------------------------------------
local global   = _G
local api      = global.api
local pcall    = global.pcall
local type     = global.type
local tostring = global.tostring
local tonumber = global.tonumber
local ipairs   = global.ipairs
local next     = global.next
local string   = global.string
local table    = global.table
local math     = global.math

local Moves = module(...)

local LOOK_FRAMES = 6
local CONFIRM_S   = 12      -- PZ2QoL's (kinmoves.js CONFIRM_TIMEOUT_MS)
local START_S     = 10      -- a move not begun by then isn't made: the page asks again
local STILL_S     = 0.5     -- the zoo's clock standing still this long: paused
local FRAMES_MOST = 3000    -- looks end after this many frames too, should the game's clock not answer
local TRADE       = "trade"

-- what the game's own animal list says against an animal (GetRelocatePreventers), as a move's row says it. Not its whole
-- list: the rest is about selling or releasing
local PREVENTERS = {
	{ "bListed", "Listed on the Market" }, { "bPregnant", "Pregnant: she stays until she gives birth" }, { "bInVetSurgery", "At the vet" },
}

if type(global.ZBMState) ~= "table" then
	global.ZBMState = {}
end
local S = global.ZBMState
if type(S.tMoves) ~= "table" then
	S.tMoves = { tJob = nil }
end
local M = S.tMoves

local function now()
	local bOk, n = pcall(function() return api.time.GetTotalTimeUnscaled() end)
	return bOk and type(n) == "number" and n or 0
end

-- the zoo's own clock: it stands still while the zoo is paused. nil when the game has none
local function zooClock()
	local bOk, n = pcall(function() return api.time.GetTotalTime() end)
	return bOk and type(n) == "number" and n or nil
end

-- an id as BEAST's park data writes it (beast.parkfetch.lua IdString): never "7.0"
local function idString(n)
	if math.type(n) == "float" and n == math.floor(n) and math.abs(n) < 2 ^ 63 then
		return string.format("%d", n)
	end
	return tostring(n)
end

local function call(api_, sName, ...)
	if api_ == nil or type(api_[sName]) ~= "function" then
		return nil, "missing"
	end
	local tRes = table.pack(pcall(api_[sName], api_, ...))
	if not tRes[1] then
		return nil, tRes[2]
	end
	return table.unpack(tRes, 2, tRes.n)
end

-- has it a transport job, and where to (an entity id, or nil)
local function transporting(animals, e)
	local t = call(animals, "GetAnimalTransportData", e)
	if type(t) == "table" and t.bHasTransportJob == true then
		return true, t.nTransportTargetEntity
	end
	return false, nil
end

local function atTrade(animals, e)
	local n = call(animals, "GetCurrentLocationType", e)
	return n ~= nil and n == animals.CurrentLocationType_TradeCentre
end

-- is the entity still this animal? Ids are used again, and an animal sent to storage has none
local function isStill(animals, e, sGuid)
	local guid = call(animals, "EntityIDToAnimalGUID", e)
	return guid ~= nil and idString(guid) == sGuid
end

-- why this animal can't be moved at all now, or nil
local function animalWhy(animals, e, sGuid)
	if not isStill(animals, e, sGuid) then
		return "No longer in the zoo"
	end
	if call(animals, "IsAlive", e) == false then
		return "No longer alive"
	end
	if call(animals, "IsEscaped", e) == true and call(animals, "IsAnimalBoxed", e) ~= true then
		return "It has escaped"
	end
	local tPreventers = call(animals, "GetRelocatePreventers", e)
	if type(tPreventers) == "table" then
		for _, p in ipairs(PREVENTERS) do
			if tPreventers[p[1]] == true then
				return p[2]
			end
		end
	end
	if call(animals, "IsBoxAnimating", e) == true or call(animals, "IsBoxingClaimed", e) == true or transporting(animals, e) then
		return "Already being moved"
	end
	return nil
end

-- the info panel's Send to Trade Centre: the game picks the centre; no keeper
local function sendToTrade(tAPIs, animals, e)
	if atTrade(animals, e) then
		return "It is already there"
	end
	if next(call(tAPIs.facilities, "GetTradeCentres") or {}) == nil then
		return "This zoo has no trade centre"
	end
	local nMax, nNow = call(tAPIs.park, "GetTradeCentreMaxCapacity"), call(tAPIs.park, "GetNumberOfAnimalsInTradeCentre")
	if type(nMax) == "number" and type(nNow) == "number" and nNow >= nMax then
		return "The trade centre is full"
	end
	if call(animals, "CanSendAnimalToTradeCentre", e) == false or call(animals, "AttemptToSendToTradeCentre", e) ~= true then
		return "The game refused to send it to the trade centre"
	end
	return nil
end

local function sendToHabitat(tAPIs, animals, e, nTo)
	local function reach()
		return call(tAPIs.staff, "CanStaffDeliverAnimalToFacility", e, nTo) ~= false
	end
	if call(animals, "GetAssignedHabitatEntityID", e) == nTo then
		if not atTrade(animals, e) then
			return "It is already there"
		end
		-- the trade centre panel's Return to habitat
		if not reach() then
			return "No keeper can reach that habitat"
		end
		if not pcall(animals.RequestTransportToAssignedHabitat, animals, e) then
			return "The game refused to return it to its habitat"
		end
		return nil
	end
	local Facts = global.require("ZBM.Facts")
	local bOk, sWhy = Facts.HabitatOk(tAPIs, nTo, { call(animals, "EntityIDToAnimalGUID", e) })
	if not bOk then
		return sWhy
	end
	if not reach() then
		return "No keeper can reach that habitat"
	end
	local bCan, nType = call(animals, "CanTransportToEntity", false, nTo)
	if not bCan then
		return "The game can't move animals there now"
	end
	local bClaimed = false
	if call(animals, "DoesTransportRequireStaff", e, nTo) == false then
		call(animals, "ClaimBoxing", e)
		bClaimed = true
	end
	if call(animals, "AttemptRequestToTransportAnimalToTarget", e, nTo, nType) ~= true then
		if bClaimed then
			call(animals, "ReleaseBoxing", e)
		end
		return "The game refused the move"
	end
	return nil
end

-- has the game taken the move? On its way, or where it was sent; one sent to the trade centre may be gone from the zoo
local function taken(animals, tJob)
	local e = tJob.nEntity
	if not isStill(animals, e, tJob.sGuid) then
		return tJob.sTo == TRADE
	end
	-- a box it was in before the move says nothing of the move
	if transporting(animals, e) or (not tJob.bBoxed and call(animals, "IsAnimalBoxed", e) == true) then
		return true
	end
	if tJob.sTo == TRADE then
		return atTrade(animals, e)
	end
	return call(animals, "GetAssignedHabitatEntityID", e) == tJob.nTo and not atTrade(animals, e)
end

local function answer(tJob, bMoved, sWhy)
	M.tJob = nil
	tJob.oView:TriggerEventAtNextAdvance("ZBM_Moved", tJob.sId, bMoved, sWhy or "")
end

-- BEAST's park tick: it comes while the zoo is paused too
Moves.Tick = function()
	local tJob = M.tJob
	if tJob == nil then
		return
	end
	local nClock = zooClock()
	if nClock == nil or nClock ~= tJob.nClock then
		tJob.nClock, tJob.nStill, tJob.bRuns = nClock, now(), true
	elseif now() - tJob.nStill >= STILL_S then
		answer(tJob, tJob.nSent ~= nil, tJob.nSent == nil and "paused" or nil)
		return
	end
	if not tJob.bRuns then
		return
	end
	tJob.nFrame = tJob.nFrame + 1
	if tJob.nSent ~= nil and tJob.nFrame % LOOK_FRAMES ~= 0 then
		return
	end
	local bRan, bDone, sWhy = pcall(function()
		local tAPIs = api.world.GetWorldAPIs()
		local animals = tAPIs.animals
		if tJob.nSent == nil then
			if now() - tJob.nAsked > START_S then
				return true, "wait"
			end
			-- on its way there already: this ask's first try, whose answer the page didn't wait for
			local bJob, nTarget = transporting(animals, tJob.nEntity)
			local bThere = nTarget ~= nil and nTarget == tJob.nTo
			if nTarget ~= nil and tJob.sTo == TRADE then
				bThere = call(tAPIs.facilities, "IsTradeCentre", nTarget) == true
			end
			if bJob and bThere and isStill(animals, tJob.nEntity, tJob.sGuid) then
				return true, nil
			end
			tJob.bBoxed = call(animals, "IsAnimalBoxed", tJob.nEntity) == true
			local sNo = animalWhy(animals, tJob.nEntity, tJob.sGuid)
			if sNo == nil then
				if tJob.sTo == TRADE then
					sNo = sendToTrade(tAPIs, animals, tJob.nEntity)
				else
					sNo = sendToHabitat(tAPIs, animals, tJob.nEntity, tJob.nTo)
				end
			end
			tJob.nSent = now()
			return sNo ~= nil, sNo
		end
		if taken(animals, tJob) then
			return true, nil
		end
		if now() - tJob.nSent >= CONFIRM_S or tJob.nFrame >= FRAMES_MOST then
			return true, "The game didn't confirm the move"
		end
		return false, nil
	end)
	if not bRan then
		answer(tJob, false, "The move failed: " .. tostring(bDone))
	elseif bDone then
		answer(tJob, sWhy == nil, sWhy)
	end
end

-- BEAST's world events: a move in hand belongs to the zoo that closes
Moves.OnWorld = function(sEvent)
	if sEvent == "park-close" then
		M.tJob = nil
	end
end

-- an ask from the page; false when it can't be read (no answer)
Moves.Ask = function(oView, sAsk)
	local sId, sEntity, sGuid, sTo = string.match(tostring(sAsk), "^([^\t]+)\t([^\t]*)\t([^\t]*)\t([^\t]+)$")
	if sId == nil then
		return false
	end
	local tJob = { oView = oView, sId = sId, nEntity = tonumber(sEntity), sGuid = sGuid, sTo = sTo, nTo = tonumber(sTo), nFrame = 0, nAsked = now(), nClock = zooClock(), nStill = now() }
	if M.tJob ~= nil or tJob.nEntity == nil or sGuid == "" or (sTo ~= TRADE and tJob.nTo == nil) then
		oView:TriggerEventAtNextAdvance("ZBM_Moved", sId, false, M.tJob ~= nil and "busy" or "Not an animal in a habitat")
		return true
	end
	M.tJob = tJob
	return true
end

-- the zoo's page
Moves.Attach = function(oView)
	-- the game calls it with the view first, then the page's value (zbm.facts.lua Attach)
	oView:AddEventListener("ZBM_Move", 1, function(a, b)
		local v = b
		if v == nil and type(a) ~= "table" then
			v = a
		end
		pcall(Moves.Ask, oView, v)
	end, oView)
end
