-----------------------------------------------------------------------
--  ZBM.Fetch: animals from Animal Storage to this zoo's trade centre
--  (spec 8.2; release 1 plan Z8). PZ2QoL's storagefetch, storagesend and
--  tradejump (d9e56bf) are the reference for the game's calls.
--
--  A zoo can't take an animal out of storage: only Animal Storage's own
--  Send to Zoo does. So one ask is one visit there and back:
--    1. in the zoo: the game's own way to Animal Storage (the trade
--       centre's "Open storage");
--    2. there: the hub page (js/mods/zbm/hub.js) tells which rows the list
--       has; the ones whose GUID is wanted are sent with the game's Send to
--       Zoo, which goes back to the zoo;
--    3. in the zoo: the game would open its Move Animals screen for them.
--       Not opened, they stay in the trade centre, where they arrive. It
--       may hand them over after the answer: they are due until it has.
--
--  The zoo's page asks "id<TAB>waits<TAB>guid,guid,..." (event ZBM_Fetch;
--  waits "1": not while the zoo is paused) and gets one answer:
--  ZBM_Fetched(id, "guid=entity id,...", why): the asked animals that are in
--  the zoo now. why: empty, words for the player, or "busy", "wait",
--  "paused" (ask again). One visit at a time; an ask that waited over
--  START_S for the zoo isn't made any more ("wait").
--  The hub page's events are told in hub.js.
--
--  The player's filters in Animal Storage could hide a wanted animal, so a
--  visit has none: as Storage opens the game would load the player's
--  (Fetch.LoadFilters), and as it closes it keeps the visit's
--  (Fetch.FiltersKept); the player's are put back for the next time.
--  State lives in the global ZBMState (BEAST spec 2.46).
-----------------------------------------------------------------------
local global   = _G
local api      = global.api
local pcall    = global.pcall
local type     = global.type
local tostring = global.tostring
local ipairs   = global.ipairs
local pairs    = global.pairs
local next     = global.next
local string   = global.string
local table    = global.table
local math     = global.math

local Fetch = module(...)

local START_S = 10      -- a visit not begun by then isn't made: the page asks again
local STILL_S = 0.5     -- the zoo's clock standing still this long: paused (as ZBM.Moves)
local OPEN_S  = 20      -- Animal Storage not open by then
local LAND_S  = 10      -- sent animals not in the zoo by then; after the answer, not handed over by then
local STORAGE_MODE = "StartScreen.Globe.AnimalStorageHubMode"
Fetch.STORAGE_MODE = STORAGE_MODE

if type(global.ZBMState) ~= "table" then
	global.ZBMState = {}
end
local S = global.ZBMState
if type(S.tFetch) ~= "table" then
	-- tJob: { oView, sId, bWaits, tWant (GUID -> species), nAsked, sStage ("ask", "open", "sent", "back"), nAt, sWhy }
	-- tDue (GUID -> true): sent, and not yet handed over by the game; nDueEnd: not waited for any more, once the visit is over
	-- tHub.oView: the hub page; weak, as a kept view crashed the game at quit. tFilters.v: the player's, while a visit has none
	S.tFetch = { tJob = nil, tHub = global.setmetatable({}, { __mode = "v" }), tFilters = nil }
end
local F = S.tFetch

local function log(sLevel, sText)
	pcall(function() global.require("BEAST.Log").Append(sLevel, "ZooBreedingMaster", "storage: " .. sText) end)
end

local function now()
	local bOk, n = pcall(function() return api.time.GetTotalTimeUnscaled() end)
	return bOk and type(n) == "number" and n or 0
end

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

-- an animal's entity id in this zoo, or nil: it has none, or it is in storage only (the game gives 0)
local function inZoo(animals, sGuid)
	local bOk, e = pcall(animals.AnimalGUIDToEntityID, animals, sGuid)
	return bOk and type(e) == "number" and e ~= 0 and e or nil
end
Fetch.InZoo = inZoo

-- the trade centre's animals and room, for the log: in Franchise it counts the whole storage, so a visit changes neither
local function roomText(tAPIs)
	local bOk, s = pcall(function() return tAPIs.park:GetNumberOfAnimalsInTradeCentre() .. " of " .. tAPIs.park:GetTradeCentreMaxCapacity() end)
	return bOk and s or "unknown"
end

local function worlds()
	return api.game.GetEnvironment():RequireInterface("Interfaces.IBackgroundWorldDataManager")
end

local function answer(tJob, tAPIs, sWhy)
	F.tJob, F.nDueEnd = nil, now() + LAND_S
	local tAnimals = tAPIs and tAPIs.animals
	local tHere, nWant = {}, 0
	for sGuid in pairs(tJob.tWant) do
		local e = tAnimals ~= nil and inZoo(tAnimals, sGuid) or nil
		nWant = nWant + 1
		if e ~= nil then
			tHere[#tHere + 1] = sGuid .. "=" .. idString(e)
		end
	end
	if tJob.sStage ~= "ask" then
		log(#tHere == nWant and "info" or "warn", #tHere .. " of " .. nWant .. " in the zoo" .. (sWhy and (": " .. sWhy) or "")
			.. string.format(" (%.1f s); trade centre ", now() - tJob.nAsked) .. tostring(tJob.sRoom) .. ", now " .. roomText(tAPIs))
	end
	tJob.oView:TriggerEventAtNextAdvance("ZBM_Fetched", tJob.sId, table.concat(tHere, ","), sWhy or "")
end

-- the trade centre's own "Open storage" (components.ui.facilityinfopopup _OpenAnimalStorage)
local function openStorage()
	local oWorlds = worlds()
	local UI = global.require("UI.Controllers.FrontEndUI")
	local oHUD = api.world.GetScript(api.world.GetActive()):GetHUD()
	oWorlds:SetInitialHubScreen(UI.HUB_ANIMAL_MARKET, UI.ANIMAL_MARKET_SCREEN_STORAGE)
	oHUD:OnWorldTransition_OpenHUB()
end

-- a page's event with one value reaches Lua as fn(view, value) (zbm.facts.lua Attach)
local function listen(oView, sEvent, fn)
	oView:AddEventListener(sEvent, 1, function(a, b)
		local v = b
		if v == nil and type(a) ~= "table" then
			v = a
		end
		local bOk, sErr = pcall(fn, tostring(v))
		if not bOk then
			log("error", sEvent .. ": " .. tostring(sErr))
		end
	end, oView)
end

-----------------------------------------------------------------------
-- In the zoo
-----------------------------------------------------------------------
-- what stands against a visit now, or nil. "": nothing to fetch
local function askWhy(tJob, tAPIs)
	if now() - tJob.nAsked > START_S then
		return "wait"
	end
	local bAll = true
	for sGuid in pairs(tJob.tWant) do
		bAll = bAll and inZoo(tAPIs.animals, sGuid) ~= nil
	end
	if bAll then
		return ""
	end
	-- the game greys out its own button without one
	local bOk, bHas = pcall(function() return tAPIs.facilities:ParkHasBuildingForAnimalStorage() end)
	if bOk and bHas == false then
		return "This zoo has no trade centre"
	end
	return nil
end

-- the game hands these animals over for its Move Animals screen: true when a visit sent them all. Then they are no longer
-- due, so the player's own Move opens it for them
local function handedOver(tIds, animals)
	if F.tDue == nil or #tIds == 0 then
		return false
	end
	local tGuids = {}
	for _, e in ipairs(tIds) do
		local sGuid = idString(animals:EntityIDToAnimalGUID(e))
		if not F.tDue[sGuid] then
			return false
		end
		tGuids[#tGuids + 1] = sGuid
	end
	for _, sGuid in ipairs(tGuids) do
		F.tDue[sGuid] = nil
	end
	if next(F.tDue) == nil then
		F.tDue = nil
	end
	return true
end

-- the zoo's select mode takes the sent animals for the Move Animals screen (Fetch.SetNewMode); in another mode they wait there
local function takePending(tAPIs)
	if F.tDue ~= nil and F.tJob == nil and now() > F.nDueEnd then
		F.tDue = nil
	end
	if F.tDue ~= nil then
		pcall(function() handedOver(tAPIs.park:GetAndClearPendingSendToZooEntityIDs(), tAPIs.animals) end)
	end
end

-- BEAST's park tick: it comes while the zoo is paused too, but not while the player is in Trading & Storage
Fetch.Tick = function()
	local tJob = F.tJob
	if tJob == nil and F.tDue == nil then
		return
	end
	local tAPIs = api.world.GetWorldAPIs()
	takePending(tAPIs)
	if tJob == nil then
		return
	end
	if tJob.sStage == "ask" then
		if tJob.bWaits then
			local nClock = zooClock()
			if nClock == nil or nClock ~= tJob.nClock then
				tJob.nClock, tJob.nStill, tJob.bRuns = nClock, now(), true
			elseif now() - tJob.nStill >= STILL_S then
				answer(tJob, nil, "paused")
				return
			end
			if not tJob.bRuns then
				return
			end
		end
		local sWhy = askWhy(tJob, tAPIs)
		if sWhy ~= nil then
			answer(tJob, tAPIs, sWhy ~= "" and sWhy or nil)
			return
		end
		tJob.sStage, tJob.nAt, tJob.sRoom = "open", now(), roomText(tAPIs)
		local bOk, sErr = pcall(openStorage)
		if not bOk then
			log("error", "not opened: " .. tostring(sErr))
			answer(tJob, tAPIs, "Animal Storage didn't open")
		end
		return
	end
	if tJob.sStage == "open" then
		if now() - tJob.nAt > OPEN_S then
			answer(tJob, tAPIs, "Animal Storage didn't open")
		end
		return
	end
	if tJob.sStage == "sent" then
		tJob.nBack = tJob.nBack or now()
		for sGuid in pairs(tJob.tSent) do
			if inZoo(tAPIs.animals, sGuid) == nil then
				if now() - tJob.nBack > LAND_S then
					break
				end
				return
			end
		end
	end
	answer(tJob, tAPIs, tJob.sWhy)
end

-- around the game's BaseUIMode.SetNewMode: its Move Animals screen isn't opened for the animals a visit sent
Fetch.SetNewMode = function(fnNext, sMode, tParams, ...)
	if sMode == "AnimalMovementMode" and F.tDue ~= nil and type(tParams) == "table" and type(tParams.tSelectedAnimals) == "table" then
		local bOk, bOurs = pcall(function() return handedOver(tParams.tSelectedAnimals, api.world.GetWorldAPIs().animals) end)
		if bOk and bOurs then
			return
		end
	end
	return fnNext(sMode, tParams, ...)
end

-- an ask from the page; false when it can't be read (no answer)
Fetch.Ask = function(oView, sAsk)
	local sId, sWaits, sGuids = string.match(sAsk, "^([^\t]+)\t([01])\t(.*)$")
	if sId == nil then
		return false
	end
	if F.tJob ~= nil then
		oView:TriggerEventAtNextAdvance("ZBM_Fetched", sId, "", "busy")
		return true
	end
	-- each wanted animal with its species, for the card: "species:guid"
	local tWant = {}
	for sSpecies, sGuid in string.gmatch(sGuids, "([%w_]+):([^,]+)") do
		tWant[sGuid] = sSpecies
	end
	F.tJob = { oView = oView, sId = sId, bWaits = sWaits == "1", tWant = tWant, tSent = {}, nAsked = now(), sStage = "ask", nClock = zooClock(), nStill = now() }
	return true
end

Fetch.Attach = function(oView)
	listen(oView, "ZBM_Fetch", function(v) Fetch.Ask(oView, v) end)
end

-----------------------------------------------------------------------
-- In Animal Storage
-----------------------------------------------------------------------
-- the hub page covers the screen, and tells the list's rows once they are there
local function tellVisit()
	local tJob, oView = F.tJob, F.tHub.oView
	if tJob == nil or tJob.sStage ~= "open" or oView == nil then
		return
	end
	local tCount, tList = {}, {}
	for _, sSpecies in pairs(tJob.tWant) do
		tCount[sSpecies] = (tCount[sSpecies] or 0) + 1
	end
	for sSpecies, n in pairs(tCount) do
		tList[#tList + 1] = sSpecies .. "=" .. n
	end
	table.sort(tList)
	oView:TriggerEventAtNextAdvance("ZBM_Visit", tJob.sId, table.concat(tList, ","))
end

-- the visit is over: the hub page's card goes
local function over(tJob, sStage, sWhy)
	tJob.sStage, tJob.sWhy = sStage, sWhy
	if F.tHub.oView ~= nil then
		F.tHub.oView:TriggerEventAtNextAdvance("ZBM_VisitEnd", tJob.sId)
	end
end

-- back to the zoo, as the game's own Send to Zoo does it (AnimalStorageHubMode.OnSendAnimalsToZoo)
local function leave(tJob, sStage, sWhy)
	over(tJob, sStage, sWhy)
	worlds():GetWorldTransitionScreenUI():ShowWorldTransition(true)
end

-- the list's rows ("id<TAB>slot,slot"): the wanted ones are found and sent in one go, so no row can change in between
Fetch.Rows = function(v)
	local tJob = F.tJob
	local sId, sSlots = string.match(v, "^([^\t]+)\t(.*)$")
	if tJob == nil or tJob.sId ~= sId or tJob.sStage ~= "open" then
		return
	end
	local hub = api.planetHub
	local tSlots, tKinds, nRows, nWant = {}, {}, 0, 0
	for _ in pairs(tJob.tWant) do
		nWant = nWant + 1
	end
	for sSlot in string.gmatch(sSlots, "[^,]+") do
		nRows = nRows + 1
		-- a row that can't be read is counted, and stops no other
		local bRead, guid, nKind = pcall(hub.StorageGetIDAndAIDType, sSlot)
		local sKind = bRead and tostring(nKind) or "unreadable"
		tKinds[sKind] = (tKinds[sKind] or 0) + 1
		-- for an animal with its body in the zoo this is its entity id, so no wanted one
		local sGuid = bRead and idString(guid) or ""
		if tJob.tWant[sGuid] ~= nil and not tJob.tSent[sGuid] then
			tJob.tSent[sGuid] = true
			tSlots[#tSlots + 1] = sSlot
		end
	end
	local tText = {}
	for sKind, n in pairs(tKinds) do
		tText[#tText + 1] = n .. " of kind " .. sKind
	end
	table.sort(tText)
	log("info", #tSlots .. " of " .. nWant .. " found in " .. nRows .. " rows (" .. table.concat(tText, ", ") .. ")")
	if #tSlots == 0 then
		leave(tJob, "back", "No longer in storage")
		return
	end
	F.tDue = F.tDue or {}
	for sGuid in pairs(tJob.tSent) do
		F.tDue[sGuid] = true
	end
	hub.StorageUISetAnimalsToBeSentToZoo(tSlots, false)
	leave(tJob, "sent", nil)
end

-- the list never came
Fetch.Over = function(v)
	if F.tJob ~= nil and F.tJob.sId == v and F.tJob.sStage == "open" then
		leave(F.tJob, "back", "Animal Storage showed no animals")
	end
end

Fetch.AttachHub = function(oView)
	F.tHub.oView = oView
	listen(oView, "ZBM_VisitHello", tellVisit)
	listen(oView, "ZBM_VisitRows", Fetch.Rows)
	listen(oView, "ZBM_VisitOver", Fetch.Over)
end

-- around the game's loading of the player's filters as Storage opens, just before it asks for the list
-- (AnimalStorageHubMode._LoadSortFilterSettings): a visit has none
Fetch.LoadFilters = function(fnNext, ...)
	if F.tJob == nil or F.tJob.sStage ~= "open" then
		return fnNext(...)
	end
	F.tFilters = { v = global.require(STORAGE_MODE).tSortFilterSettings }
	api.planetHub.StorageUIResetFiltersToDefault()
	api.planetHub.StorageUIClearFilterText()
end

-- after the game has kept the filters as Storage closes (AnimalStorageHubMode._SaveSortFilterSettings): the player's again
Fetch.FiltersKept = function()
	if F.tFilters ~= nil then
		global.require(STORAGE_MODE).tSortFilterSettings = F.tFilters.v
		F.tFilters = nil
	end
end

-- BEAST's world events
Fetch.OnWorld = function(sEvent)
	local tJob = F.tJob
	if sEvent == "hub-open" then
		if tJob == nil or tJob.sStage == "ask" then
			F.tDue = nil    -- the player's own visit: what comes from it is theirs
		end
		tellVisit()
	elseif sEvent == "hub-close" and tJob ~= nil and tJob.sStage == "open" then
		-- the player went back before anything was sent
		over(tJob, "back", "Nothing was sent")
	elseif sEvent == "park-close" then
		F.tJob, F.tDue = nil, nil
	end
end
