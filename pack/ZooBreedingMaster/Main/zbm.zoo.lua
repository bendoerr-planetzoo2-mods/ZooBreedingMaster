-----------------------------------------------------------------------
--  ZBM.Zoo: which zoo is open, as a stable key, so ZBM's data is kept per
--  zoo (release 1 plan Z4a; spec 12.1). The key is PZ2QoL's (its
--  Kin._ZooKey, at d9e56bf), proven in play:
--    Franchise: f_<planet hub GUID>_<zoo GUID>
--    any other: o_<planet hub GUID>_<name, letters and digits>_<hash of the name>
--  An offline park is known by its name: two with one name share their
--  data, and a renamed park starts afresh.
--
--  The key is worked out on BEAST's park tick, under its park guard (the
--  save is loaded by then), tried every RETRY_S until the game knows it,
--  then kept until the park closes. A Franchise zoo waits for both its
--  GUIDs, so it never gets a second key; a park whose mode the game
--  doesn't say is taken as offline after MODE_S.
--
--  The zoo's page asks with ZBM_ZooAsk and gets ZBM_Zoo { key } once the
--  key is known; before that it gets no answer and asks again
--  (zoostore.js). No view is kept.
--  State lives in the global ZBMState (BEAST spec 2.46).
-----------------------------------------------------------------------
local global = _G
local api    = global.api
local pcall  = global.pcall
local type   = global.type
local string = global.string
local math   = global.math

local Zoo = module(...)

local RETRY_S = 1
local MODE_S  = 10

if type(global.ZBMState) ~= "table" then
	global.ZBMState = {}
end
local S = global.ZBMState
if type(S.tZoo) ~= "table" then
	S.tZoo = { sKey = nil, nFirst = nil, nTried = nil }
end
local Z = S.tZoo

local function clock()
	local bOk, n = pcall(function() return api.time.GetTotalTimeUnscaled() end)
	return (bOk and type(n) == "number") and n or nil
end

local function keyPart(s, nMax)
	if type(s) ~= "string" then
		return ""
	end
	return string.sub((string.gsub(s, "[^%w%-]", "")), 1, nMax)
end

-- a short hash, so any park name gives a short ASCII key
local function hash(s)
	local h = 5381
	for i = 1, #s do
		h = (h * 33 + string.byte(s, i)) % 4294967296
	end
	return string.format("%08x", math.floor(h))
end

-- this zoo's key, or nil: not known yet
local function findKey(nWaited)
	local tAPIs, sHub, sZoo, sName = nil, nil, nil, nil
	local sMode = "unknown"
	pcall(function() tAPIs = api.world.GetWorldAPIs() end)
	if type(tAPIs) ~= "table" then
		return nil
	end
	local franchise = tAPIs.franchise
	pcall(function() sZoo = franchise:GetCurrentZooGUID() end)
	pcall(function() sHub = franchise:GetPlanetHubGuid() end)
	sHub = keyPart(sHub, 40)
	sZoo = keyPart(sZoo, 40)
	pcall(function()
		local n = franchise:GetPlanetHubType()
		if n ~= nil then
			sMode = (n == franchise.PlanetHubType_FranchiseOnline) and "franchise" or "offline"
		end
	end)
	if sZoo ~= "" then
		if sHub == "" and sMode ~= "offline" then
			return nil
		end
		return "f_" .. sHub .. "_" .. sZoo
	end
	if sMode == "franchise" or (sMode == "unknown" and nWaited < MODE_S) then
		return nil
	end
	pcall(function() sName = tAPIs.park:GetParkName() end)
	if type(sName) ~= "string" or sName == "" then
		return nil
	end
	return "o_" .. sHub .. "_" .. keyPart(sName, 24) .. "_" .. hash(sName)
end

-- the open zoo's key, or nil
Zoo.Key = function()
	return Z.sKey
end

-- BEAST's park tick: nothing once the key is known
Zoo.Tick = function()
	if Z.sKey ~= nil then
		return
	end
	local nNow = clock()
	if nNow == nil or (Z.nTried ~= nil and nNow - Z.nTried < RETRY_S) then
		return
	end
	Z.nFirst = Z.nFirst or nNow
	Z.nTried = nNow
	Z.sKey = findKey(nNow - Z.nFirst)
end

-- BEAST's world events: the next park has its own key
Zoo.OnWorld = function(sEvent)
	if sEvent == "park-close" then
		Z.sKey, Z.nFirst, Z.nTried = nil, nil, nil
	end
end

-- the zoo's page: its ask answered once the key is known
Zoo.Attach = function(oView)
	oView:AddEventListener("ZBM_ZooAsk", 1, function()
		if Z.sKey ~= nil then
			pcall(oView.TriggerEventAtNextAdvance, oView, "ZBM_Zoo", { key = Z.sKey })
		end
	end, oView)
end
