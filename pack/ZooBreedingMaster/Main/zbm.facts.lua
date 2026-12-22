-----------------------------------------------------------------------
--  ZBM.Facts: what the planner needs from the game besides the herd
--  (BEAST's park fetch gives that): the park's date, and for a species its
--  group and mating rules, the habitats it may go to and their room
--  (release 1 plan Z4; spec 10.1). The reads are PZ2QoL's (its Kin
--  Destinations, SpeciesInfo, AutoGate and StoredAdults, pz2qol.kin.lua at
--  d9e56bf), so the planner gets the facts it was tuned on.
--
--  The zoo's page asks "id<TAB>kind[<TAB>...]" (event ZBM_Ask):
--    zoo                          the date, the trade centre's room
--    stored   <species, comma separated>: the GUIDs of the player's stored
--             adults of each, the ones ZBM.Fetch could bring here
--    stock    <species>: those of one species that breed, as the planner
--             reads animals: name, sex, stage of life, genes, parents, and
--             their ancestors' parents. The game says no age
--    species  <species> <animal's entity id> <habitats, comma separated>
--             the habitats: the species' own and those set aside for it;
--             those the game allows it into are added
--    place    <animal's entity id>: Find a habitat's facts for one animal
--             sent from storage, as PZ2QoL's StorageSend.Facts
--             (pz2qol.storagesend.lua at d9e56bf): where it is, its
--             parents' habitats, and each finished habitat: allowed,
--             reachable, too crowded, its animals and those of its species
--  and gets JSON in parts: ZBM_Answer(id, part, parts, text).
--
--  Work: on BEAST's park tick, under its park guard, one step every
--  EVERY_FRAMES frames: the game's species tables (once a session), the
--  habitats a species may go to, its rules, the room of AREA_BATCH
--  habitats, the conception table, STORED_BATCH stored adults, one animal
--  and then AREA_BATCH habitats for it (place), the text.
--  PZ2QoL did an ask in one frame. BEAST switches off a tick over twice its budget on
--  20 of 30 runs; one in three can't reach that.
--  Only reads. A step that fails leaves its part out (tOut.errors says so).
--  State lives in the global ZBMState (BEAST spec 2.46).
-----------------------------------------------------------------------
local global   = _G
local api      = global.api
local pcall    = global.pcall
local type     = global.type
local tostring = global.tostring
local tonumber = global.tonumber
local ipairs   = global.ipairs
local pairs    = global.pairs
local next     = global.next
local string   = global.string
local table    = global.table
local math     = global.math

local Facts = module(...)

local EVERY_FRAMES = 3
local AREA_BATCH   = 8
local STORED_BATCH = 20
local STOCK_BATCH  = 4        -- stored animals read whole a step
local STOCK_MOST   = 150      -- of one species, as PZ2QoL
local ANCESTORS    = 4        -- generations, and how many a step, as BEAST's park fetch
local ANC_BATCH    = 20
local CHUNK        = 12000    -- characters a ZBM_Answer event
local ID_GUID      = 2        -- the id is a GUID (CompareMatesUIUtils.nGUID)
local ASKS_MAX     = 60       -- asks waiting: more are refused

if type(global.ZBMState) ~= "table" then
	global.ZBMState = {}
end
local S = global.ZBMState
if type(S.tFacts) ~= "table" then
	S.tFacts = { tJobs = {}, nFrame = 0, tDb = nil, sDbStatus = nil }
end
local F = S.tFacts

-----------------------------------------------------------------------
-- JSON (ASCII only, so the text can be cut anywhere)
-----------------------------------------------------------------------
local ARRAY = {}
local function array(t)
	return global.setmetatable(t or {}, ARRAY)
end

local tEscapes = { ['"'] = '\\"', ["\\"] = "\\\\", ["\b"] = "\\b", ["\f"] = "\\f", ["\n"] = "\\n", ["\r"] = "\\r", ["\t"] = "\\t" }

local function encodeString(s)
	s = tostring(s)
	-- most strings (keys, ids, allele letters) need no escaping at all
	if not string.find(s, '[%c"\\\128-\255]') then
		return '"' .. s .. '"'
	end
	local tOut = {}
	local bOk = pcall(function()
		for _, c in global.utf8.codes(s) do
			if c < 32 then
				tOut[#tOut + 1] = string.format("\\u%04x", c)
			elseif c < 128 then
				local ch = string.char(c)
				tOut[#tOut + 1] = tEscapes[ch] or ch
			elseif c < 0x10000 then
				tOut[#tOut + 1] = string.format("\\u%04x", c)
			else
				c = c - 0x10000
				tOut[#tOut + 1] = string.format("\\u%04x\\u%04x", 0xD800 + (c >> 10), 0xDC00 + (c & 0x3FF))
			end
		end
	end)
	if not bOk then
		-- not valid UTF-8 (or no utf8 library): keep printable ASCII only
		tOut = {}
		for i = 1, #s do
			local b = string.byte(s, i)
			local ch = string.char(b)
			if b < 32 or b > 126 then
				tOut[#tOut + 1] = "?"
			else
				tOut[#tOut + 1] = tEscapes[ch] or ch
			end
		end
	end
	return '"' .. table.concat(tOut) .. '"'
end

local encode
encode = function(v, tOut)
	local t = type(v)
	if v == nil then
		tOut[#tOut + 1] = "null"
	elseif t == "boolean" then
		tOut[#tOut + 1] = v and "true" or "false"
	elseif t == "number" then
		if v ~= v or v == math.huge or v == -math.huge then
			tOut[#tOut + 1] = "null"
		elseif math.type and math.type(v) == "integer" then
			tOut[#tOut + 1] = string.format("%d", v)
		else
			tOut[#tOut + 1] = string.format("%.6g", v)
		end
	elseif t == "string" then
		tOut[#tOut + 1] = encodeString(v)
	elseif t == "table" then
		if global.getmetatable(v) == ARRAY or (#v > 0 and v[1] ~= nil) then
			tOut[#tOut + 1] = "["
			for i = 1, #v do
				if i > 1 then tOut[#tOut + 1] = "," end
				encode(v[i], tOut)
			end
			tOut[#tOut + 1] = "]"
		else
			tOut[#tOut + 1] = "{"
			local bFirst = true
			for k, x in pairs(v) do
				if x ~= nil then
					if not bFirst then tOut[#tOut + 1] = "," end
					bFirst = false
					tOut[#tOut + 1] = encodeString(k)
					tOut[#tOut + 1] = ":"
					encode(x, tOut)
				end
			end
			tOut[#tOut + 1] = "}"
		end
	else
		tOut[#tOut + 1] = "null"
	end
end

-----------------------------------------------------------------------
-- The game's calls
-----------------------------------------------------------------------
local function idString(n)
	if type(n) == "number" and math.type and math.type(n) == "float" and n == math.floor(n) and math.abs(n) < 2 ^ 63 then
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

local function entityName(e)
	local bOk, s = pcall(function() return api.ui2.GetEntityName(e) end)
	if bOk and type(s) == "string" and s ~= "" then
		return s
	end
	return nil
end

-----------------------------------------------------------------------
-- Where a species may go
-----------------------------------------------------------------------
local function salinityName(tAPIs, nSalinity)
	local park = tAPIs.park
	for _, k in ipairs({ { "Salinity_Freshwater", "freshwater" }, { "Salinity_Brackish", "brackish" }, { "Salinity_Saltwater", "saltwater" } }) do
		local bOk, v = pcall(function() return park[k[1]] end)
		if bOk and v ~= nil and v == nSalinity then
			return k[2]
		end
	end
	return "salinity " .. tostring(nSalinity)
end

-- Is habitat h a place these animals (GUIDs of one species) may go?
-- The same checks the game's Move mode makes (UpdateValidDestinations).
local function habitatOk(tAPIs, h, tGuids)
	local editors = tAPIs.editors
	if editors ~= nil and type(editors.IsValidTutorialPlacement) == "function" then
		local b = call(editors, "IsValidTutorialPlacement", h, false)
		if b == false then
			return false, "Not available in this scenario."
		end
	end
	local animals = tAPIs.animals
	if type(animals.IsValidHabitatForAnimalsGUID) == "function" then
		local b = call(animals, "IsValidHabitatForAnimalsGUID", h, tGuids)
		if b == false then
			return false, "The game does not allow this species here (wrong habitat type)."
		end
	end
	local habitat = tAPIs.habitat
	if call(habitat, "IsAquarium", h) == true then
		if call(habitat, "IsAquariumGateBelowWaterLevel", h) == false then
			return false, "The aquarium gate is above the water."
		end
		-- the Move screen only warns about the wrong water
		-- (RelocatingToBadSalinity) and lets them go; the mod never does
		local nSalinity = call(tAPIs.park, "GetSalinity", h)
		if type(nSalinity) == "number" and type(animals.IsSalinitySuitable) == "function" then
			for _, guid in pairs(tGuids or {}) do
				local sSpecies = call(animals, "GetSpeciesFromGUID", guid)
				if sSpecies ~= nil and call(animals, "IsSalinitySuitable", sSpecies, nSalinity) == false then
					return false, "Wrong water for this species (" .. salinityName(tAPIs, nSalinity) .. ")."
				end
			end
		end
	end
	return true, nil
end
Facts.HabitatOk = habitatOk      -- zbm.moves.lua asks it again just before a move

-----------------------------------------------------------------------
-- A species' rules
-----------------------------------------------------------------------
local tAreaKeys = { nLandArea = "land", nWaterArea = "water", nClimbArea = "climb", nDeepSwimArea = "deepSwim", nFlyArea = "fly" }

local function areas(t)
	if type(t) ~= "table" then
		return nil
	end
	local out = {}
	local bAny = false
	for k, v in pairs(t) do
		local sKey = tAreaKeys[k]
		if sKey ~= nil and type(v) == "number" then
			out[sKey] = v
			bAny = true
		end
	end
	return bAny and out or nil
end

-- The mating rule's enum fields on the animals API (exe strings, 1.0.5:
-- Monogamy, Polygyny, Polyandre, Polygyandry; "Polyandry" in case of a
-- fix).
local tMatingEnums = {
	{ "Monogamy", "monogamy" }, { "Polygyny", "polygyny" }, { "Polyandre", "polyandry" },
	{ "Polyandry", "polyandry" }, { "Polygyandry", "mixed" },
}
-- The rule as text, longest match first: the enum names, the Zoopedia's
-- words (animals.fdb Lifecycle_FertilityData.MatingType: Monogamous,
-- Polygynous, Polyandrous, Promiscuous) and the usual spellings.
local tMatingWords = {
	{ "polygyandr", "mixed" }, { "polygynandr", "mixed" }, { "promiscu", "mixed" },
	{ "polyandr", "polyandry" }, { "polygyn", "polygyny" }, { "monogam", "monogamy" },
}

-- A short, readable form of a value the mod did not understand (for the
-- page's message): a table shows its first few fields.
local function rawText(v)
	if type(v) ~= "table" then
		return tostring(v)
	end
	local tParts = {}
	for k, x in pairs(v) do
		if #tParts >= 4 then
			tParts[#tParts + 1] = "..."
			break
		end
		tParts[#tParts + 1] = tostring(k) .. "=" .. (type(x) == "table" and "{...}" or tostring(x))
	end
	return "{" .. table.concat(tParts, ", ") .. "}"
end

-- 'monogamy' | 'polygyny' | 'polyandry' | 'mixed' | nil, and the raw rule
-- (as text) only when the mod could not read it (for the page's message).
-- 'mixed' is Polygyandry: both sexes take several mates (the Zoopedia's
-- "Promiscuous"; 31 of 85 species, solitary cats and bears among them).
local function matingSystem(animals, sSpecies)
	local rule = call(animals, "GetMonogamyRule", sSpecies)
	if rule ~= nil then
		for _, t in ipairs(tMatingEnums) do
			local bOk, v = pcall(function() return animals[t[1]] end)
			if bOk and v ~= nil and v == rule then
				return t[2], nil
			end
		end
		-- the rule as text ("Polygyny", "MonogamyRule_Polygyny", "Promiscuous"...)
		if type(rule) == "string" then
			local sLow = string.lower(rule)
			for _, t in ipairs(tMatingWords) do
				if string.find(sLow, t[1], 1, true) then
					return t[2], nil
				end
			end
		end
	end
	local sRaw = rule ~= nil and rawText(rule) or nil
	-- fallback: the game marks mates of monogamous species
	local tSplit = call(animals, "GetAllAdultsOfSpeciesSplitByGender", sSpecies)
	if type(tSplit) == "table" then
		for _, tList in pairs(tSplit) do
			if type(tList) == "table" then
				for _, e in ipairs(tList) do
					local tMate = call(animals, "GetMateData", e)
					if type(tMate) == "table" and tMate.bIsMonogamous ~= nil then
						if tMate.bIsMonogamous then
							return "monogamy", nil
						end
						return nil, sRaw
					end
				end
			end
		end
	end
	return nil, sRaw
end

-- The species' own social groups (the release groups: mixed group, breeding
-- partners...), each with its adults by sex, so the programme knows how many
-- males go with how many females. Offline (decompiled
-- editors.wildterritory.releasegroupstoragemode.lua,
-- events.eventactioncreatereleasegroup.lua): the wild-territory API's
-- GetTerritorySocialGroupsForSpecies(sSpecies) gives an array of
-- { nSocialGroupType, sNameSymbol, nMale, nFemale }; the type values are
-- fields on that API (SocialGroupType_<name>), and sNameSymbol is that same
-- <name> (the objectives match the two), so it names the kind when a value is
-- missing. Names here: what the page gets as `kind`.
local tGroupKinds = {
	MixedGroup = "mixed", MixedGroupLarge = "mixedLarge", BreedingPartners = "pair",
	MaleBachelor = "maleBachelor", FemaleBachelor = "femaleBachelor",
	MaleSolitary = "maleSolitary", FemaleSolitary = "femaleSolitary",
}
local GROUPS_MAX = 12        -- social groups sent per species

-- array of { kind, m, f }, or nil; may raise (the caller pcalls)
local function socialGroups(tAPIs, sSpecies)
	local wild = tAPIs.wildterritory
	if wild == nil then
		return nil
	end
	local tList = call(wild, "GetTerritorySocialGroupsForSpecies", sSpecies)
	if type(tList) ~= "table" then
		return nil
	end
	-- type value -> kind (a value the API lacks is simply not known)
	local tByType = {}
	for sName, sKind in pairs(tGroupKinds) do
		local bOk, v = pcall(function() return wild["SocialGroupType_" .. sName] end)
		if bOk and v ~= nil then
			tByType[v] = sKind
		end
	end
	local out = array()
	for _, g in ipairs(tList) do
		if #out >= GROUPS_MAX then
			break
		end
		if type(g) == "table" and type(g.nMale) == "number" and type(g.nFemale) == "number" then
			local sKind = (g.nSocialGroupType ~= nil and tByType[g.nSocialGroupType]) or tGroupKinds[tostring(g.sNameSymbol)] or tostring(g.sNameSymbol)
			out[#out + 1] = { kind = sKind, m = g.nMale, f = g.nFemale }
		end
	end
	return #out > 0 and out or nil
end

-- The most adults of each sex per habitat (the Zoopedia's "max per sex").
-- Guess: the Zoopedia's maxMale / maxFemale are filled by the exe (no game
-- Lua sets them), so look for number fields named like max + male / female
-- in what the Lua API does give (GetSocialRequirements: nMin, nMax known;
-- GetSpeciesSocialityData: exe-only, its signature guessed), one nested
-- level deep. A mixed-group limit wins over a plain one; bachelor-group
-- limits (all-male or all-female groups) never count. Equal ranks: the
-- smaller value, so the answer does not depend on the table's order.
local function sexMaxFrom(t, tSex, nDepth)
	if type(t) ~= "table" then
		return
	end
	local tNested = {}
	local function take(sSex, nRank, v)
		local sRank = sSex .. "Rank"
		if tSex[sSex] == nil or nRank < tSex[sRank] or (nRank == tSex[sRank] and v < tSex[sSex]) then
			tSex[sSex] = v
			tSex[sRank] = nRank
		end
	end
	for k, v in pairs(t) do
		if type(v) == "number" and type(k) == "string" and v > 0 and v < math.huge then
			local s = string.lower(k)
			if string.find(s, "max", 1, true) and not string.find(s, "bachelor", 1, true) then
				local nRank = string.find(s, "mixed", 1, true) and 1 or 2
				if string.find(s, "female", 1, true) then
					take("female", nRank, v)
				elseif string.find(s, "male", 1, true) then
					take("male", nRank, v)
				end
			end
		elseif type(v) == "table" and nDepth < 1 then
			tNested[#tNested + 1] = v
		end
	end
	for _, v in ipairs(tNested) do
		sexMaxFrom(v, tSex, nDepth + 1)
	end
end

-- The game's own group limits and mating rules per species, from its animal
-- database: the prepared statements "Animals" GetDesiredPopulationSizes
-- (Requirements_GroupComposition) and GetMatingRules (Social_MatingRules),
-- run the way the game's own Lua runs its queries (GetPreparedStatementInstance,
-- BindComplete, Step, GetAllResults). The Lua API itself carries neither
-- (PZ2QoL's trace, 2026-10-17). Read once per session; nothing found is
-- not kept, so a later ask tries again. F.sDbStatus says how the last
-- read went ("ok", or what failed), for the Breeding programme's notes.
-- The space rule comes the same way (GetAnimalSpaceRequirements,
-- Requirements_HabitatSpace): the Lua API gives only the requirement for the
-- animals there now. And the wait between a mother's litters (GetFertilityData,
-- Lifecycle_FertilityData InterBirthYears: no Lua call known).
-- -> species -> { nMaxMixedMale, nMaxMixedFemale, nMaxBachelorMale,
--    nMaxBachelorFemale, bLeaderMale, bLeaderFemale,
--    tSpace = { land = { base, per }, ... }, nInterBirth }
local function readDb()
	-- api.database may be a table or userdata: only calls tell
	local bApi, db = pcall(function() return api.database end)
	local t = {}
	local tWhy = {}
	-- one statement's rows, each an array of its columns in SELECT order:
	-- GetAllResults, else row by row as the game's challenge manager reads
	-- its own (IsReadyForResult, GetResultColumn from column 1, Step)
	local function rows(sStatement, nCols)
		local function instance()
			local bOk, inst = pcall(function() return db.GetPreparedStatementInstance("Animals", sStatement) end)
			if not bOk or inst == nil then
				return nil, bOk and "no statement" or tostring(inst)
			end
			pcall(function() db.BindComplete(inst) end)
			pcall(function() db.Step(inst) end)
			return inst
		end
		local inst, sErr = instance()
		if inst == nil then
			tWhy[#tWhy + 1] = sStatement .. ": " .. sErr
			return {}
		end
		local out = {}
		local bAll, tRes = pcall(function() return db.GetAllResults(inst, false) end)
		if bAll and type(tRes) == "table" then
			for _, r in pairs(tRes) do
				if type(r) == "table" then
					out[#out + 1] = r
				end
			end
		end
		if #out > 0 then
			return out
		end
		inst = instance()
		while inst ~= nil and #out < 5000 do
			local bOk, bReady = pcall(function() return db.IsReadyForResult(inst) end)
			if not bOk or not bReady then
				break
			end
			local r = {}
			for c = 1, nCols do
				local bCol, v = pcall(function() return db.GetResultColumn(inst, c) end)
				if bCol then
					r[c] = v
				end
			end
			out[#out + 1] = r
			pcall(function() db.Step(inst) end)
		end
		if #out == 0 then
			tWhy[#tWhy + 1] = sStatement .. ": no rows" .. (bAll and "" or " (" .. tostring(tRes) .. ")")
		end
		return out
	end
	local function entry(r)
		if type(r) ~= "table" or r[1] == nil then
			return nil
		end
		local sSp = tostring(r[1])
		t[sSp] = t[sSp] or {}
		return t[sSp]
	end
	local function yes(v)
		return v == true or v == 1 or v == "1" or v == "true"
	end
	if not bApi or db == nil then
		tWhy[#tWhy + 1] = "no database API"
	else
		-- AnimalType, MinPopulation, MaxPopulation, MaxBachelorMale, MaxBachelorFemale, MaxMixedMale, MaxMixedFemale, ...
		for _, r in ipairs(rows("GetDesiredPopulationSizes", 7)) do
			local e = entry(r)
			if e ~= nil then
				e.nMaxBachelorMale, e.nMaxBachelorFemale = tonumber(r[4]), tonumber(r[5])
				e.nMaxMixedMale, e.nMaxMixedFemale = tonumber(r[6]), tonumber(r[7])
			end
		end
		-- AnimalType, MaleHasSingleMate, FemaleHasSingleMate, OnlyLeaderMaleCanMate, OnlyLeaderFemaleCanMate, MourningSeasons
		for _, r in ipairs(rows("GetMatingRules", 6)) do
			local e = entry(r)
			if e ~= nil then
				e.bLeaderMale, e.bLeaderFemale = yes(r[4]), yes(r[5])
				e.nMourning = tonumber(r[6])
			end
		end
		-- AnimalType, MinimumSpace, SpacePerAdditionalAnimal, MinimumAquaticSpace,
		-- AquaticSpacePerAdditionalAnimal, MinimumDeepSwimmingSpace,
		-- DeepSwimmingSpacePerAdditionalAnimal, MinimumShelterAreaPerAnimal,
		-- MinimumClimbableSpace, ClimbableSpacePerAdditionalAnimal,
		-- MinimumFlightSpace, FlightSpacePerAdditionalAnimal: the space for the
		-- first animal and for each one more, per area type (tAreaKeys' names)
		local tSpaceCols = { land = 2, water = 4, deepSwim = 6, climb = 9, fly = 11 }
		for _, r in ipairs(rows("GetAnimalSpaceRequirements", 12)) do
			local e = entry(r)
			if e ~= nil then
				local tSpace = {}
				local bAny = false
				for sKey, c in pairs(tSpaceCols) do
					local nBase, nPer = tonumber(r[c]), tonumber(r[c + 1])
					if nBase ~= nil and nPer ~= nil and nPer > 0 then
						tSpace[sKey] = { base = nBase, per = nPer }
						bAny = true
					end
				end
				if bAny then
					e.tSpace = tSpace
				end
			end
		end
		-- AnimalType, FertilityValue, ElderlyAge, InfertileWhenElderly,
		-- GestationYears, InterBirthYears, MinLitterSize, MaxLitterSize
		for _, r in ipairs(rows("GetFertilityData", 8)) do
			local e = entry(r)
			local n = e ~= nil and tonumber(r[6]) or nil
			if n ~= nil and n > 0 then
				e.nInterBirth = n
			end
		end
	end
	if next(t) ~= nil then
		F.tDb = t
		F.sDbStatus = "ok"
	else
		F.sDbStatus = #tWhy > 0 and table.concat(tWhy, "; ") or "nothing read"
	end
end

-----------------------------------------------------------------------
-- The steps of an ask. Each: function(tJob, tAPIs) -> true when done, else
-- it is called again for its next part
-----------------------------------------------------------------------
local function gameMode(tAPIs)
	local sMode = "unknown"
	pcall(function()
		local franchise = tAPIs.franchise
		local n = franchise:GetPlanetHubType()
		if n ~= nil then
			sMode = (n == franchise.PlanetHubType_FranchiseOnline) and "franchise" or "offline"
		end
	end)
	return sMode
end

local function stepZoo(tJob, tAPIs)
	local t = tJob.tOut
	t.mode = gameMode(tAPIs)
	local park = tAPIs.park
	local nMax, nNow = call(park, "GetTradeCentreMaxCapacity"), call(park, "GetNumberOfAnimalsInTradeCentre")
	t.tcMax = type(nMax) == "number" and nMax or nil
	t.tcCount = type(nNow) == "number" and nNow or nil
	-- the real date, not the apparent one the player's time slider can override
	local oDate = call(park, "GetTimeOfMonth")
	if oDate ~= nil and not (type(oDate.Valid) == "function" and oDate:Valid() == false) then
		local nY, nM, nP = oDate:Year(), oDate:Month(), oDate:Prop()
		if type(nY) == "number" and type(nM) == "number" and type(nP) == "number" then
			t.year, t.month, t.monthProp = nY, nM, nP
		end
	end
	return true
end

local function stepDb()
	if F.tDb == nil then
		readDb()
	end
	return true
end

-- every habitat of the zoo, whether this species may go there, and the trade centre
local function stepPlaces(tJob, tAPIs)
	local animals = tAPIs.animals
	local guid = tJob.nEntity ~= nil and call(animals, "EntityIDToAnimalGUID", tJob.nEntity) or nil
	local tHabitats = call(tAPIs.habitat, "GetAllCompleteHabitats")
	if type(tHabitats) ~= "table" then
		tHabitats = call(tAPIs.habitat, "GetHabitats") or {}
	end
	local tDest = { bySpecies = {}, habitats = array() }
	local tOk, tSeen = {}, {}
	for _, h in pairs(tHabitats) do
		local sH = idString(h)
		if not tSeen[sH] then
			tSeen[sH] = true
			local n = call(tAPIs.habitat, "GetHabitatIDFromEntityID", h)
			tDest.habitats[#tDest.habitats + 1] = { id = sH, name = entityName(h) or ("Habitat " .. sH), hid = n ~= nil and idString(n) or nil }
			if guid ~= nil and guid ~= "" and guid ~= 0 then
				local bOk, sReason = habitatOk(tAPIs, h, { guid })
				tOk[sH] = { ok = bOk, reason = sReason }
				if bOk and not tJob.tHabSet[sH] then
					tJob.tHabSet[sH] = true
					tJob.tHabs[#tJob.tHabs + 1] = sH
				end
			end
		end
	end
	if next(tOk) ~= nil then
		tDest.bySpecies[tJob.sSpecies] = tOk
	end
	pcall(function()
		local nId = next(tAPIs.facilities:GetTradeCentres())
		if nId ~= nil then
			tDest.tradeCentre = { id = idString(nId), name = entityName(nId) or "Trade centre" }
		end
	end)
	tJob.tOut.destinations = tDest
	return true
end

local function stepRules(tJob, tAPIs)
	local animals = tAPIs.animals
	local sSpecies = tJob.sSpecies
	local tOut = { species = sSpecies, habitats = {} }
	tJob.tOut.info = tOut
	local tSocial = call(animals, "GetSocialRequirements", sSpecies)
	if type(tSocial) == "table" then
		tOut.social = { min = tSocial.nMin, max = tSocial.nMax }
	end
	local nMat, nInfert = call(animals, "GetSpeciesFertilityBounds", sSpecies)
	if type(nMat) == "number" then
		tOut.fertilityAges = { maturity = nMat, infertility = nInfert }
	end
	-- the breeding seasons: one flag per season of the calendar year, in the
	-- order of TimeOfMonth:Season() (the info panel reads
	-- tMatingSeasons[Season() + 1], AnimalInfoPopUp, offline 1.0.5). Auto mode
	-- keeps a seasonal breeder's pairs together before and through it.
	-- Anything but four flags sends nothing
	pcall(function()
		local tSeasons = call(animals, "GetSpeciesBreedingSeasons", sSpecies)
		if type(tSeasons) ~= "table" or tSeasons[5] ~= nil then
			return
		end
		local tFlags = array()
		for i = 1, 4 do
			if type(tSeasons[i]) ~= "boolean" then
				return
			end
			tFlags[i] = tSeasons[i]
		end
		tOut.breedingSeasons = tFlags
	end)
	tOut.mating, tOut.matingRaw = matingSystem(animals, sSpecies)
	-- group make-up (males per female): the game's own social groups
	local bGroups, tGroups = pcall(socialGroups, tAPIs, sSpecies)
	if bGroups and tGroups ~= nil then
		tOut.groups = tGroups
	end
	-- the most adults of each sex per habitat: the game's own mixed-group
	-- limits from its animal database (a bachelor group is another, one-sex
	-- group), else whatever the Lua API carries
	local tDb = F.tDb ~= nil and F.tDb[sSpecies] or nil
	-- why the database gave nothing for this species (shown with the make-up)
	if tDb == nil then
		tOut.dbStatus = F.sDbStatus == "ok" and "no row for " .. sSpecies or tostring(F.sDbStatus or "not read")
	end
	local tSex = {}
	if tDb ~= nil and (tDb.nMaxMixedMale or 0) > 0 and (tDb.nMaxMixedFemale or 0) > 0 then
		tSex.male, tSex.female = tDb.nMaxMixedMale, tDb.nMaxMixedFemale
		tOut.sexMaxFrom = "db"
	else
		pcall(sexMaxFrom, tSocial, tSex, 0)
		pcall(sexMaxFrom, (call(animals, "GetSpeciesSocialityData", sSpecies)), tSex, 0)
	end
	if tSex.male ~= nil or tSex.female ~= nil then
		tOut.sexMax = { male = tSex.male, female = tSex.female }
	end
	-- the most of one sex in a one-sex (bachelor) group: two male leopards
	-- can't share a habitat even without a female (Thin out, kincull.js)
	if tDb ~= nil and ((tDb.nMaxBachelorMale or 0) > 0 or (tDb.nMaxBachelorFemale or 0) > 0) then
		local nM, nF = tDb.nMaxBachelorMale or 0, tDb.nMaxBachelorFemale or 0
		tOut.bachelorMax = { male = nM > 0 and nM or nil, female = nF > 0 and nF or nil }
	end
	-- only the group's leader male (or female) mates: the game's mating rules
	if tDb ~= nil and tDb.bLeaderMale then
		tOut.leaderMale = true
	end
	if tDb ~= nil and tDb.bLeaderFemale then
		tOut.leaderFemale = true
	end
	-- the seasons a monogamous animal mourns its mate (kinprogramme.js packMourn)
	if tDb ~= nil and tDb.nMourning ~= nil and tDb.nMourning >= 0 then
		tOut.mourningSeasons = tDb.nMourning
	end
	-- the game's space rule: the room left in a habitat (kinprogramme.js
	-- habitatCapacity; young pile on top of a full habitat otherwise)
	if tDb ~= nil and tDb.tSpace ~= nil then
		tOut.space = tDb.tSpace
	end
	-- the wait between a mother's litters, in years from the birth (Auto
	-- mode: a mother with young of the last season does not breed in this one)
	if tDb ~= nil and tDb.nInterBirth ~= nil then
		tOut.interBirthYears = tDb.nInterBirth
	end
	return true
end

local function stepConception(tJob, tAPIs)
	local animals = tAPIs.animals
	local sSpecies, tOut = tJob.sSpecies, tJob.tOut.info
	if tOut == nil then
		return true
	end
	-- the game's conception chance by fertility grades (0..6 x 0..6), at full welfare
	local nSpeciesFert = call(animals, "GetAnimalSpeciesFertility", sSpecies)
	local nBonus = call(animals, "GetMatingResearchBonus", sSpecies) or 0
	if type(nSpeciesFert) == "number" and type(animals.CalculateProbabilityOfBreedingEvent) == "function" then
		local tTable = array()
		for fm = 0, 6 do
			local tRow = array()
			for ff = 0, 6 do
				-- (welfare mother, welfare father, fertility mother x6, fertility father x6, species, bonus)
				local p = call(animals, "CalculateProbabilityOfBreedingEvent", 1, 1, ff, fm, nSpeciesFert, nBonus)
				tRow[#tRow + 1] = type(p) == "number" and p or 0
			end
			tTable[#tTable + 1] = tRow
		end
		tOut.conception = tTable
	end
	return true
end

-- the room of the next AREA_BATCH habitats
local function stepAreas(tJob, tAPIs)
	local tOut = tJob.tOut.info
	if tOut == nil then
		return true
	end
	local habitat, sSpecies = tAPIs.habitat, tJob.sSpecies
	local nLast = math.min(#tJob.tHabs, tJob.iHab + AREA_BATCH - 1)
	for i = tJob.iHab, nLast do
		local h = tonumber(tJob.tHabs[i])
		if h ~= nil then
			local tH = {}
			local bCalc, tArea = call(habitat, "GetHabitatSpeciesOverallNavAreaData", h, sSpecies)
			if bCalc == false then
				tH.available = areas(tArea)
			elseif bCalc == true then
				tH.calculating = true
			end
			tH.required = areas(call(tAPIs.animals, "GetSpaceRequirementsInHabitatForSpecies", h, sSpecies))
			tH.adults = call(habitat, "GetNumberOfAdultsOfGivenSpecies", h, sSpecies)
			tOut.habitats[tJob.tHabs[i]] = tH
		end
	end
	tJob.iHab = nLast + 1
	return tJob.iHab > #tJob.tHabs
end

-- the GUIDs of a species' adults in the player's storage, or nil: the game
-- says only in an online Franchise zoo
local function storedAdults(tAPIs, sSpecies)
	local hub = api.planetHub
	if gameMode(tAPIs) ~= "franchise" or type(hub) ~= "table" or type(hub.GetAdultsOfSpeciesInStorageSplitByGender) ~= "function" then
		return nil
	end
	local bOk, t = pcall(hub.GetAdultsOfSpeciesInStorageSplitByGender, sSpecies)
	if not bOk or type(t) ~= "table" then
		return nil
	end
	local out = {}
	for i = 1, 2 do
		for _, guid in ipairs(type(t[i]) == "table" and t[i] or {}) do
			out[#out + 1] = guid
		end
	end
	return out
end

-- could it be brought here? The game has one sent to the trade centre since the zoo was opened in storage too: that one has
-- its body in the zoo still. One listed on the Market can't leave
local function bringable(animals, guid)
	if global.require("ZBM.Fetch").InZoo(animals, guid) ~= nil then
		return false
	end
	local t = call(animals, "GetMarketAnimalCompareMatesData", guid, ID_GUID)
	return type(t) ~= "table" or t.bForSale ~= true
end

-- the next species of a list, or the next STORED_BATCH of its animals
local function stepStored(tJob, tAPIs)
	if tJob.tGuids == nil then
		local sSpecies = table.remove(tJob.tList, 1)
		if sSpecies == nil then
			return true
		end
		tJob.tOut.stored = tJob.tOut.stored or {}
		tJob.tGuids, tJob.iGuid = storedAdults(tAPIs, sSpecies), 1
		tJob.tHere = tJob.tGuids and array() or nil
		tJob.tOut.stored[sSpecies] = tJob.tHere
	else
		for i = tJob.iGuid, math.min(#tJob.tGuids, tJob.iGuid + STORED_BATCH - 1) do
			if bringable(tAPIs.animals, tJob.tGuids[i]) then
				tJob.tHere[#tJob.tHere + 1] = idString(tJob.tGuids[i])
			end
		end
		tJob.iGuid = tJob.iGuid + STORED_BATCH
	end
	if tJob.tGuids ~= nil and tJob.iGuid > #tJob.tGuids then
		tJob.tGuids = nil
	end
	return tJob.tGuids == nil and tJob.tList[1] == nil
end

-- the parents' GUIDs, in order; those the game doesn't know are 0
local function parentsOf(animals, guid)
	local out = array()
	local t = call(animals, "GetParents", guid)
	for _, g in pairs(type(t) == "table" and t or {}) do
		if g ~= nil and g ~= "" and g ~= 0 and g ~= "0" then
			out[#out + 1] = idString(g)
		end
	end
	table.sort(out)
	return out
end

-- a gene's 12 letters as one text, as BEAST's park data has them
local function letters(t)
	if type(t) ~= "table" then
		return nil
	end
	for i = 1, 12 do
		if t[i] == nil then
			return nil
		end
	end
	local tParts, bSingle = {}, true
	for i = 1, 12 do
		tParts[i] = tostring(t[i])
		bSingle = bSingle and #tParts[i] == 1
	end
	return table.concat(tParts, bSingle and "" or ".")
end

-- one stored animal as the planner reads it; nil when it can't breed (too young, infertile) or its genes aren't told
local function stockAnimal(animals, guid)
	local t = call(animals, "GetMarketAnimalCompareMatesData", guid, ID_GUID)
	local g = call(animals, "GetMarketAnimalGenes", guid, ID_GUID)
	if type(t) ~= "table" or type(g) ~= "table" or type(t.nMaturity) ~= "number" or t.nMaturity < 1 or t.nMaturity > 3 then
		return nil
	end
	local tGenes = { F = letters(g.tFertility), I = letters(g.tImmunity), S = letters(g.tSize), L = letters(g.tLongevity) }
	if tGenes.F == nil or tGenes.I == nil or tGenes.S == nil or tGenes.L == nil then
		return nil
	end
	return { guid = idString(guid), name = type(t.sName) == "string" and t.sName or nil, sex = t.nGender, maturity = t.nMaturity, genes = tGenes, par = parentsOf(animals, guid) }
end

-- the next STOCK_BATCH of a species' stored adults
local function stepStock(tJob, tAPIs)
	local tOut = tJob.tOut
	if tJob.tGuids == nil then
		tJob.tGuids, tJob.iGuid = storedAdults(tAPIs, tJob.sSpecies) or {}, 1
		tOut.animals, tOut.anc = array(), {}
	end
	for i = tJob.iGuid, math.min(#tJob.tGuids, tJob.iGuid + STOCK_BATCH - 1) do
		local tOne = #tOut.animals < STOCK_MOST and bringable(tAPIs.animals, tJob.tGuids[i]) and stockAnimal(tAPIs.animals, tJob.tGuids[i]) or nil
		if tOne then
			tOut.animals[#tOut.animals + 1] = tOne
		end
	end
	tJob.iGuid = tJob.iGuid + STOCK_BATCH
	return tJob.iGuid > #tJob.tGuids
end

-- the parents of their ancestors, a generation at a time
local function stepAncestors(tJob, tAPIs)
	local tAnc = tJob.tOut.anc
	if tJob.tFront == nil then
		tJob.tFront, tJob.iFront, tJob.nGeneration = {}, 1, 1
		for _, a in ipairs(tJob.tOut.animals) do
			for _, g in ipairs(a.par) do
				tJob.tFront[#tJob.tFront + 1] = g
			end
		end
	end
	for _ = 1, ANC_BATCH do
		local sGuid = tJob.tFront[tJob.iFront]
		if sGuid == nil then
			break
		end
		tJob.iFront = tJob.iFront + 1
		if tAnc[sGuid] == nil then
			tAnc[sGuid] = parentsOf(tAPIs.animals, sGuid)
			tJob.tNext = tJob.tNext or {}
			for _, g in ipairs(tAnc[sGuid]) do
				tJob.tNext[#tJob.tNext + 1] = g
			end
		end
	end
	if tJob.tFront[tJob.iFront] ~= nil then
		return false
	end
	tJob.tFront, tJob.iFront, tJob.tNext, tJob.nGeneration = tJob.tNext or {}, 1, nil, tJob.nGeneration + 1
	return #tJob.tFront == 0 or tJob.nGeneration > ANCESTORS
end

-----------------------------------------------------------------------
-- Find a habitat: one animal sent from storage (PZ2QoL's StorageSend.Facts,
-- pz2qol.storagesend.lua at d9e56bf, read in steps; storagesendcore.js
-- reads the answer)
-----------------------------------------------------------------------
local function known(v)
	return v ~= nil and v ~= 0 and v ~= "" and v ~= "0"
end

local tLocationKinds = {
	{ "CurrentLocationType_Habitat", "habitat" }, { "CurrentLocationType_TradeCentre", "trade" },
	{ "CurrentLocationType_VetSurgery", "vet" }, { "CurrentLocationType_Quarantine", "quarantine" },
	{ "CurrentLocationType_FreeRoaming", "escaped" }, { "CurrentLocationType_BeingCarried", "transit" },
}

local function locationKind(animals, e)
	local n = call(animals, "GetCurrentLocationType", e)
	if n == nil then
		return "other"
	end
	for _, k in ipairs(tLocationKinds) do
		local bOk, v = pcall(function() return animals[k[1]] end)
		if bOk and v ~= nil and v == n then
			return k[2]
		end
	end
	return "other"
end

-- the animal, its parents' habitats, and the list of finished habitats
local function stepPlaceAnimal(tJob, tAPIs)
	local tOut = tJob.tOut
	tOut.id = tJob.sPlace
	tJob.tPlaceHabs = {}
	local animals = tAPIs.animals
	if animals == nil then
		tOut.error = "nopark"
		return true
	end
	tOut.mode = gameMode(tAPIs)
	local e = tJob.nEntity
	local sSpecies = call(animals, "GetSpecies", e)
	local guid = call(animals, "EntityIDToAnimalGUID", e)
	if sSpecies == nil or not known(guid) then
		tOut.gone = true
		return true
	end
	tJob.guid, tJob.sSpecies = guid, sSpecies
	tOut.guid = idString(guid)
	tOut.species = sSpecies
	tOut.name = call(animals, "GetName", e) or ""
	tOut.alive = call(animals, "IsAlive", e) ~= false
	tOut.lt = locationKind(animals, e)
	local tTransport = call(animals, "GetAnimalTransportData", e)
	tOut.moving = type(tTransport) == "table" and tTransport.bHasTransportJob == true
	local nAssigned = call(animals, "GetAssignedHabitatEntityID", e)
	tOut.assigned = known(nAssigned) and idString(nAssigned) or ""
	-- the game is still waiting on a Franchise server request
	tOut.busy = call(tAPIs.franchise, "IsDatabaseOperationInProgress") == true
	-- where its parents live (a juvenile belongs with its mother)
	local tParentHabs, tParentSeen = array(), {}
	local tParents = call(animals, "GetParents", guid)
	for _, pg in pairs(type(tParents) == "table" and tParents or {}) do
		if known(pg) then
			local pe = call(animals, "AnimalGUIDToEntityID", pg)
			if known(pe) and call(animals, "IsAlive", pe) ~= false then
				local ph = call(animals, "GetAssignedHabitatEntityID", pe)
				if known(ph) and not tParentSeen[idString(ph)] then
					tParentSeen[idString(ph)] = true
					tParentHabs[#tParentHabs + 1] = idString(ph)
				end
			end
		end
	end
	tOut.parentHabs = tParentHabs
	-- every finished habitat, once
	local tHabitats = call(tAPIs.habitat, "GetAllCompleteHabitats")
	if type(tHabitats) ~= "table" then
		tHabitats = call(tAPIs.habitat, "GetHabitats") or {}
	end
	local tSeen = {}
	for _, h in pairs(tHabitats) do
		if not tSeen[idString(h)] then
			tSeen[idString(h)] = true
			tJob.tPlaceHabs[#tJob.tPlaceHabs + 1] = h
		end
	end
	tOut.habitats = array()
	tJob.iHab = 1
	return true
end

-- the next AREA_BATCH habitats: may it go there (the Move screen's own checks), can a keeper reach it, and who lives there
local function stepPlaceHabitats(tJob, tAPIs)
	local tOut, tHabs = tJob.tOut, tJob.tPlaceHabs
	if tOut.habitats == nil then
		return true
	end
	local animals, habitat = tAPIs.animals, tAPIs.habitat
	local nLast = math.min(#tHabs, tJob.iHab + AREA_BATCH - 1)
	for i = tJob.iHab, nLast do
		local h = tHabs[i]
		local sH = idString(h)
		local bOk, sReason = habitatOk(tAPIs, h, { tJob.guid })
		local tHab = { id = sH, name = entityName(h) or ("Habitat " .. sH), ok = bOk == true, reason = sReason }
		if bOk then
			tHab.reach = call(tAPIs.staff, "CanStaffDeliverAnimalToFacility", tJob.nEntity, h) ~= false
			tHab.crowded = call(habitat, "IsHabitatTooCrowded", h) == true
			local tMembers = call(habitat, "GetAnimalsInHabitat", h)
			local nTotal, nSame = 0, 0
			if type(tMembers) == "table" then
				for _, m in ipairs(tMembers) do
					nTotal = nTotal + 1
					if call(animals, "GetSpecies", m) == tJob.sSpecies then
						nSame = nSame + 1
					end
				end
			end
			tHab.total = nTotal
			tHab.same = nSame
		end
		tOut.habitats[#tOut.habitats + 1] = tHab
	end
	tJob.iHab = nLast + 1
	return tJob.iHab > #tHabs
end

local function stepText(tJob)
	local tText = {}
	encode(tJob.tOut, tText)
	tJob.sText = table.concat(tText)
	tJob.nParts = math.max(1, math.ceil(#tJob.sText / CHUNK))
	tJob.iPart = 0
	return true
end

local function stepSend(tJob)
	tJob.iPart = tJob.iPart + 1
	local sPart = string.sub(tJob.sText, (tJob.iPart - 1) * CHUNK + 1, tJob.iPart * CHUNK)
	tJob.oView:TriggerEventAtNextAdvance("ZBM_Answer", tJob.sId, tJob.iPart, tJob.nParts, sPart)
	return tJob.iPart >= tJob.nParts
end

local KINDS = {
	stored = { { "stored", stepStored }, { "text", stepText }, { "send", stepSend } },
	stock = { { "stock", stepStock }, { "ancestors", stepAncestors }, { "text", stepText }, { "send", stepSend } },
	zoo = { { "zoo", stepZoo }, { "text", stepText }, { "send", stepSend } },
	species = { { "tables", stepDb }, { "places", stepPlaces }, { "rules", stepRules }, { "conception", stepConception },
		{ "room", stepAreas }, { "text", stepText }, { "send", stepSend } },
	place = { { "animal", stepPlaceAnimal }, { "habitats", stepPlaceHabitats }, { "text", stepText }, { "send", stepSend } },
}

-- the ask's next step; true when the ask is done (or can't go on)
local function advance(tJob)
	local tStep = KINDS[tJob.sKind][tJob.iStep]
	local bOk, tAPIs = pcall(function() return api.world.GetWorldAPIs() end)
	if not bOk or type(tAPIs) ~= "table" then
		return true
	end
	local bRan, bDone = pcall(tStep[2], tJob, tAPIs)
	if not bRan then
		if tStep[1] == "text" or tStep[1] == "send" then
			return true
		end
		tJob.tOut.errors = tJob.tOut.errors or array()
		tJob.tOut.errors[#tJob.tOut.errors + 1] = tStep[1] .. ": " .. tostring(bDone)
	end
	if not bRan or bDone then
		tJob.iStep = tJob.iStep + 1
	end
	return tJob.iStep > #KINDS[tJob.sKind]
end

-- BEAST's park tick
Facts.Tick = function()
	if F.tJobs[1] == nil then
		return
	end
	F.nFrame = F.nFrame + 1
	if F.nFrame % EVERY_FRAMES ~= 0 then
		return
	end
	if advance(F.tJobs[1]) then
		table.remove(F.tJobs, 1)
	end
end

-- BEAST's world events: the next park's asks are its own page's
Facts.OnWorld = function(sEvent)
	if sEvent == "park-close" then
		F.tJobs = {}
	end
end

-- an ask from the page: refused (no answer) when it can't be read
Facts.Ask = function(oView, sAsk)
	local tPart = {}
	for s in string.gmatch(tostring(sAsk) .. "\t", "([^\t]*)\t") do
		tPart[#tPart + 1] = s
	end
	local sId, sKind = tPart[1], tPart[2]
	if sId == nil or sId == "" or KINDS[sKind] == nil or #F.tJobs >= ASKS_MAX then
		return false
	end
	local tJob = { oView = oView, sId = sId, sKind = sKind, iStep = 1, iHab = 1, tOut = {}, tHabs = {}, tHabSet = {} }
	if sKind == "stored" then
		tJob.tList = {}
		for s in string.gmatch(tPart[3] or "", "[^,]+") do
			tJob.tList[#tJob.tList + 1] = s
		end
	elseif sKind == "place" then
		tJob.nEntity = tonumber(tPart[3])
		if tJob.nEntity == nil then
			return false
		end
		tJob.sPlace = tPart[3]
	elseif sKind == "stock" or sKind == "species" then
		if tPart[3] == nil or tPart[3] == "" then
			return false
		end
		tJob.sSpecies, tJob.nEntity = tPart[3], tonumber(tPart[4])
		for sHab in string.gmatch(tPart[5] or "", "%d+") do
			if not tJob.tHabSet[sHab] then
				tJob.tHabSet[sHab] = true
				tJob.tHabs[#tJob.tHabs + 1] = sHab
			end
		end
	end
	F.tJobs[#F.tJobs + 1] = tJob
	return true
end

-- the zoo's page
Facts.Attach = function(oView)
	-- the game calls it with the view first, then the page's value (as BEAST's beast.swap.lua reads its own)
	oView:AddEventListener("ZBM_Ask", 1, function(a, b)
		local v = b
		if v == nil and type(a) ~= "table" then
			v = a
		end
		pcall(Facts.Ask, oView, v)
	end, oView)
end
