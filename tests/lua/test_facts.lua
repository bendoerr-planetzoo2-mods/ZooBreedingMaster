-----------------------------------------------------------------------
--  ZBM.Facts (zbm.facts.lua; release 1 plan Z4): the date, a species'
--  places and rules, its stored adults, Find a habitat's facts for one
--  animal; the work in steps, one frame in three. With PZ2QOL set to the
--  PZ2QoL checkout, the same species and the same animal asked of PZ2QoL's
--  own code on the same fake game give the same answers; without it those
--  parts are counted skips (CI has no checkout).
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_facts.lua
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

-- JSON text -> a Lua value (null as nil)
local function parse(s)
	local i = 1
	local value
	local function skip() i = string.find(s, "%S", i) or #s + 1 end
	local function str()
		local j = i + 1
		while string.sub(s, j, j) ~= '"' do
			j = j + (string.sub(s, j, j) == "\\" and 2 or 1)
		end
		local out = string.gsub(string.gsub(string.sub(s, i + 1, j - 1), "\\u(%x%x%x%x)", function(h) return utf8.char(tonumber(h, 16)) end), "\\(.)", "%1")
		i = j + 1
		return out
	end
	value = function()
		skip()
		local c = string.sub(s, i, i)
		if c == "{" or c == "[" then
			local t, n = {}, 0
			i = i + 1
			skip()
			while string.sub(s, i, i) ~= "}" and string.sub(s, i, i) ~= "]" do
				local k
				if c == "{" then
					k = str()
					skip()
					i = i + 1
				else
					n = n + 1
					k = n
				end
				t[k] = value()
				skip()
				if string.sub(s, i, i) == "," then
					i = i + 1
					skip()
				end
			end
			i = i + 1
			return t
		elseif c == '"' then
			return str()
		end
		local sWord = string.match(s, "^[%w%.%+%-]+", i)
		i = i + #sWord
		if sWord == "true" then return true elseif sWord == "false" then return false elseif sWord == "null" then return nil end
		return tonumber(sWord)
	end
	return value()
end
local function same(a, b, sPath)
	if type(a) ~= "table" or type(b) ~= "table" then
		if a == b then return true end
		return false, sPath .. ": " .. tostring(a) .. " / " .. tostring(b)
	end
	for k in pairs(a) do
		local bOk, sWhy = same(a[k], b[k], sPath .. "." .. tostring(k))
		if not bOk then return false, sWhy end
	end
	for k in pairs(b) do
		if a[k] == nil then return false, sPath .. "." .. tostring(k) .. ": missing" end
	end
	return true
end

-- the game: 12 habitats (100 an aquarium of salt water, 101 not allowed), two species
local HABS = {}
for i = 1, 12 do HABS[i] = 99 + i end
local nCalls, bFranchise, bBreak = 0, true, false
local DB = {
	GetDesiredPopulationSizes = { { "Lion", 1, 20, 3, 6, 2, 8 }, { "Crab", 1, 50, 0, 0, 0, 0 } },
	GetMatingRules = { { "Lion", 0, 0, 1, 0, 2 } },
	GetAnimalSpaceRequirements = { { "Lion", 400, 60, 0, 0, 0, 0, 5, 20, 4, 0, 0 } },
	GetFertilityData = { { "Lion", 0.6, 14, 1, 0.3, 1.5, 1, 4 } },
}
local animals = {
	Monogamy = 1, Polygyny = 2, Polyandre = 3, Polygyandry = 4,
	EntityIDToAnimalGUID = function(_, e) return e == 7 and "g7" or nil end,
	IsValidHabitatForAnimalsGUID = function(_, h) return h ~= 101 end,
	GetSpeciesFromGUID = function() return "Lion" end,
	GetSpecies = function() return "Lion" end,
	IsSalinitySuitable = function(_, _, n) return n ~= 3 end,
	GetSocialRequirements = function() return { nMin = 2, nMax = 18 } end,
	GetSpeciesSocialityData = function() return { nMaxMixedMales = 2, nMaxMixedFemales = 9 } end,
	GetSpeciesFertilityBounds = function() return 3, 14 end,
	GetSpeciesBreedingSeasons = function() return { true, false, false, true } end,
	GetMonogamyRule = function(_, sp) return sp == "Lion" and 2 or 99 end,
	GetAnimalSpeciesFertility = function() return 0.6 end,
	GetMatingResearchBonus = function() return 0.1 end,
	CalculateProbabilityOfBreedingEvent = function(_, _, _, ff, fm, f, b) return (ff * 7 + fm) / 100 * f + b end,
	GetSpaceRequirementsInHabitatForSpecies = function(_, h) return { nLandArea = 400 + h, nClimbArea = 20 } end,
}
local APIS = {
	animals = animals,
	habitat = {
		GetAllCompleteHabitats = function() return HABS end,
		GetHabitatIDFromEntityID = function(_, h) return h + 1000 end,
		IsAquarium = function(_, h) return h == 100 end,
		IsAquariumGateBelowWaterLevel = function() return true end,
		GetHabitatSpeciesOverallNavAreaData = function(_, h)
			nCalls = nCalls + 1
			if h == 105 then return true end
			return false, { nLandArea = h * 10, nWaterArea = 3 }
		end,
		GetNumberOfAdultsOfGivenSpecies = function(_, h) return h % 4 end,
	},
	park = {
		Salinity_Saltwater = 3,
		GetSalinity = function() return 3 end,
		GetTradeCentreMaxCapacity = function() return 150 end,
		GetNumberOfAnimalsInTradeCentre = function() return 7 end,
		GetTimeOfMonth = function()
			return { Valid = function() return true end, Year = function() return 71 end, Month = function() return 2 end, Prop = function() return 0.5 end }
		end,
	},
	facilities = { GetTradeCentres = function() return { [900] = true } end },
	franchise = { PlanetHubType_FranchiseOnline = 1, GetPlanetHubType = function() return bFranchise and 1 or 2 end },
	wildterritory = { SocialGroupType_MixedGroup = 5,
		GetTerritorySocialGroupsForSpecies = function() return { { nSocialGroupType = 5, sNameSymbol = "MixedGroup", nMale = 2, nFemale = 6 } } end },
}
api = {
	world = { GetWorldAPIs = function() return APIS end },
	time = { GetPerformanceTimer = function() return 0 end, PerformanceTimeToMilliseconds = function() return 0 end },
	ui2 = { GetEntityName = function(e) return e == 900 and "Trade Centre" or e == 103 and "Lion \"01\" \195\169" or nil end },
	planetHub = { GetAdultsOfSpeciesInStorageSplitByGender = function() return { { "a", "b" }, { "c" } } end },
	database = {
		GetPreparedStatementInstance = function(_, s) return s end, BindComplete = function() end, Step = function() end,
		GetAllResults = function(s)
			if bBreak then error("database down") end
			return DB[s]
		end,
		IsReadyForResult = function() return false end,
	},
}
assert(loadfile("pack/ZooBreedingMaster/Main/zbm.facts.lua"))("ZBM.Facts")
assert(loadfile("pack/ZooBreedingMaster/Main/zbm.fetch.lua"))("ZBM.Fetch")
local Facts = package.loaded["ZBM.Facts"]

-- the game calls a page's listener with AddEventListener's last argument (the view), then the page's value
local tSent, fnAsk = {}, nil
Facts.Attach({
	AddEventListener = function(_, sEvent, _, fn, oSelf) if sEvent == "ZBM_Ask" then fnAsk = function(v) fn(oSelf, v) end end end,
	TriggerEventAtNextAdvance = function(_, sEvent, sId, i, n, s) tSent[#tSent + 1] = { sEvent, sId, i, n, s } end,
})
-- the answer to an ask, and the frames it took
local function ask(s)
	tSent = {}
	fnAsk(s)
	for nFrames = 1, 400 do
		Facts.Tick()
		local t = tSent[#tSent]
		if t ~= nil and t[3] == t[4] then
			local sText = ""
			for _, x in ipairs(tSent) do sText = sText .. x[5] end
			return parse(sText), nFrames, t[2]
		end
	end
end

local t, nFrames, sId = ask("z1\tzoo")
check(sId == "z1" and t.mode == "franchise" and t.year == 71 and t.month == 2 and t.monthProp == 0.5 and t.tcMax == 150 and t.tcCount == 7, "the zoo: its date, mode and trade centre")

t, nFrames, sId = ask("s1\tspecies\tLion\t7\t100,101")
local d, info = t.destinations, t.info
check(sId == "s1" and #d.habitats == 12 and d.habitats[4].name == "Lion \"01\" \195\169" and d.habitats[4].hid == "1103" and d.tradeCentre.name == "Trade Centre", "every habitat with its name and own id, and the trade centre")
local ok = d.bySpecies.Lion
check(ok["102"].ok == true and ok["101"].ok == false and ok["100"].ok == false and string.find(ok["100"].reason, "saltwater") ~= nil, "where the game lets them go; never into the wrong water")
check(info.leaderMale == true and info.leaderFemale == nil and info.sexMax.female == 8 and info.sexMaxFrom == "db" and info.mourningSeasons == 2 and info.interBirthYears == 1.5 and info.space.land.per == 60,
	"the game's species tables: leaders, the most of each sex, mourning, litters, space")
check(info.mating == "polygyny" and info.social.max == 18 and info.fertilityAges.infertility == 14 and info.breedingSeasons[4] == true and info.groups[1].kind == "mixed" and #info.conception == 7 and #info.conception[7] == 7,
	"its group, mating, ages, seasons and conception table")
local n = 0
for _ in pairs(info.habitats) do n = n + 1 end
check(n == 12 and info.habitats["103"].available.land == 1030 and info.habitats["105"].calculating == true, "the room of every habitat: the species' own, set aside or allowed")
check(t.errors == nil, "nothing failed")
check(nFrames >= 8 * 3, "in steps, one frame in three (" .. nFrames .. " frames)")

local s = ask("t1\tstored\tLion,Crab")
check(table.concat(s.stored.Lion, " ") == "a b c" and table.concat(s.stored.Crab, " ") == "a b c", "the stored adults of a list of species, by GUID")
-- one whose body is in this zoo still, and one listed on the Market, can't be brought
local fnBody = animals.AnimalGUIDToEntityID
animals.AnimalGUIDToEntityID = function(_, guid) return guid == "a" and 7 or 0 end
animals.GetMarketAnimalCompareMatesData = function(_, guid, nKind) return { bForSale = guid == "c" and nKind == 2 } end
s = ask("t3\tstored\tLion")
check(table.concat(s.stored.Lion, " ") == "b", "but for the ones already here, and the ones listed on the Market")
animals.AnimalGUIDToEntityID, animals.GetMarketAnimalCompareMatesData = fnBody, nil
local fnStored = api.planetHub.GetAdultsOfSpeciesInStorageSplitByGender
api.planetHub.GetAdultsOfSpeciesInStorageSplitByGender = function(sSpecies)
	local tMales = {}
	for i = 1, sSpecies == "Lion" and 45 or 0 do tMales[i] = "m" .. i end
	return { tMales, {} }
end
s = ask("t4\tstored\tCrab,Lion,Crab")
check(#s.stored.Lion == 45 and s.stored.Lion[45] == "m45" and #s.stored.Crab == 0, "many, in steps, and none")
-- the breeders of one species, as the planner reads animals (plan Z9)
local function gene(s)
	local t = {}
	for i = 1, 12 do t[i] = string.sub(s, i, i) end
	return t
end
local G12 = { tFertility = gene("AAAAAABBBBBB"), tImmunity = gene("CCCCCCCCCCCC"), tSize = gene("ABABABABABAB"), tLongevity = gene("DDDDDDDDDDDD") }
animals.AnimalGUIDToEntityID = function(_, guid) return guid == "m4" and 9 or 0 end
animals.GetMarketAnimalCompareMatesData = function(_, guid, nKind)
	return nKind == 2 and { sName = "N" .. guid, nGender = guid == "m2" and 1 or 0, nMaturity = guid == "m3" and 5 or guid == "m5" and 0 or 2, bForSale = guid == "m6" } or nil
end
animals.GetMarketAnimalGenes = function(_, guid, nKind) if guid == "m7" then return nil end return nKind == 2 and G12 or nil end
local fnParents, nParents = animals.GetParents, 0
animals.GetParents = function(_, guid)
	nParents = nParents + 1
	local tOf = { m1 = { "p2", "p1" }, m2 = { "p1", 0 }, p1 = { "q1" }, q1 = { "r1" }, r1 = { "t1" }, t1 = { "u1" } }
	return tOf[guid] or {}
end
s = ask("t5\tstock\tLion")
check(#s.animals == 40 and s.animals[1].guid == "m1" and s.animals[2].guid == "m2" and s.animals[3].guid == "m8", "not one that can't breed (too young, infertile), is here, is listed, or has no genes told")
local a = s.animals[1]
check(a.name == "Nm1" and a.sex == 0 and a.maturity == 2 and a.genes.F == "AAAAAABBBBBB" and a.genes.S == "ABABABABABAB" and table.concat(a.par, " ") == "p1 p2", "name, sex, stage of life, genes, parents")
check(table.concat(s.anc.p1, " ") == "q1" and #s.anc.p2 == 0 and table.concat(s.anc.r1, " ") == "t1" and s.anc.t1 ~= nil and s.anc.u1 == nil, "their ancestors' parents, four generations up")
api.planetHub.GetAdultsOfSpeciesInStorageSplitByGender = function()
	local tMales = {}
	for i = 1, 200 do tMales[i] = "x" .. i end
	return { tMales, {} }
end
check(#ask("t6\tstock\tLion").animals == 150, "150 at most")
bFranchise = false
check(#ask("t7\tstock\tLion").animals == 0, "none offline")
bFranchise = true
check(ask("t8\tstock\t") == nil, "an ask with no species is refused")
animals.AnimalGUIDToEntityID, animals.GetMarketAnimalCompareMatesData, animals.GetMarketAnimalGenes, animals.GetParents = fnBody, nil, nil, fnParents
api.planetHub.GetAdultsOfSpeciesInStorageSplitByGender = fnStored
check(ask("t2\tstored\t") ~= nil, "an empty list is answered")

nCalls = 0
fnAsk("s2\tspecies\tLion\t7\t")
local nMost, nBusy, nPrev = 0, 0, 0
for _ = 1, 60 do
	nPrev = nCalls
	Facts.Tick()
	nMost = math.max(nMost, nCalls - nPrev)
	nBusy = nBusy + (nCalls > nPrev and 1 or 0)
end
check(nMost == 8 and nBusy == 2, "at most 8 habitats' room a step")

-- PZ2QoL's own code on the same game
local sRef = os.getenv("PZ2QOL")
local fnKin = sRef and sRef ~= "" and loadfile((string.gsub(sRef, "[/\\]$", "")) .. "/mods/PZ2QoL/Main/pz2qol.kin.lua")
if fnKin then
	fnKin("PZ2QoL.Kin")
	local Kin = package.loaded["PZ2QoL.Kin"]
	Kin._ParkWorld = function() return APIS end
	local tOut = {}
	local oUI = { TriggerEventAtNextAdvance = function(_, sEvent, _, s) tOut[sEvent] = parse(s) end }
	Kin:Destinations(oUI, "r", "7")
	Kin:SpeciesInfo(oUI, "r", "Lion", "100,101,102,103,104,105,106,107,108,109,110,111")
	local bOk, sWhy = same(t.destinations, tOut.PZ2QoL_KinDestinationsResult, "destinations")
	check(bOk, "the places as PZ2QoL's: " .. tostring(sWhy))
	bOk, sWhy = same(t.info, tOut.PZ2QoL_KinSpeciesResult, "info")
	check(bOk, "the rules as PZ2QoL's: " .. tostring(sWhy))
	print("compared with PZ2QoL: 1 of 1")
else
	print("skipped: 0 of 1 compared (set PZ2QOL to the PZ2QoL checkout)")
end

-- Find a habitat: one animal sent from storage (place). A lion cub at the trade centre, its parents in habitat 103 with a
-- zebra in 104; 102 too crowded, 106 out of a keeper's reach, 100 and 101 not allowed
local tSaved = {}
for _, k in ipairs({ "EntityIDToAnimalGUID", "GetSpecies", "AnimalGUIDToEntityID", "GetParents" }) do tSaved[k] = animals[k] end
local tGuidOf = { [7] = "g7", [21] = "g21", [22] = "g22", [30] = "g30" }
local tHabOf = { [21] = 103, [22] = 103, [30] = 104 }
animals.EntityIDToAnimalGUID = function(_, e) return tGuidOf[e] end
animals.GetSpecies = function(_, e) return e == 30 and "Zebra" or tGuidOf[e] and "Lion" or nil end
animals.AnimalGUIDToEntityID = function(_, g) return ({ g21 = 21, g22 = 22 })[g] or 0 end
animals.GetParents = function(_, g) return g == "g7" and { "g21", "g22" } or { "", "" } end
animals.GetName = function(_, e) return e == 7 and "Kesi" or "Other" end
animals.IsAlive = function() return true end
animals.CurrentLocationType_Habitat, animals.CurrentLocationType_TradeCentre = 1, 2
animals.GetCurrentLocationType = function(_, e) return tHabOf[e] and 1 or 2 end
animals.GetAnimalTransportData = function() return { bHasTransportJob = false } end
animals.GetAssignedHabitatEntityID = function(_, e) return tHabOf[e] or 0 end
APIS.habitat.GetAnimalsInHabitat = function(_, h) return h == 103 and { 21, 22 } or h == 104 and { 30 } or {} end
APIS.habitat.IsHabitatTooCrowded = function(_, h) return h == 102 end
APIS.staff = { CanStaffDeliverAnimalToFacility = function(_, _, h) return h ~= 106 end }
APIS.franchise.IsDatabaseOperationInProgress = function() return false end
local p
p, nFrames, sId = ask("p1\tplace\t7")
local tHab = {}
for _, h in ipairs(p.habitats) do tHab[h.id] = h end
check(sId == "p1" and p.id == "7" and p.species == "Lion" and p.name == "Kesi" and p.guid == "g7" and p.alive == true and p.lt == "trade" and p.moving == false and p.assigned == "" and p.busy == false and p.mode == "franchise",
	"place: the animal, where it is, its GUID for the move")
check(#p.parentHabs == 1 and p.parentHabs[1] == "103", "place: its parents' habitat, once")
check(#p.habitats == 12 and tHab["103"].ok == true and tHab["103"].same == 2 and tHab["103"].total == 2 and tHab["104"].same == 0 and tHab["104"].total == 1, "place: every finished habitat, its animals and those of its species")
check(tHab["101"].ok == false and tHab["100"].ok == false and string.find(tHab["100"].reason, "saltwater") ~= nil and tHab["101"].same == nil, "place: where the game doesn't let it go, and why")
check(tHab["102"].crowded == true and tHab["103"].crowded == false and tHab["106"].reach == false and tHab["103"].reach == true, "place: too crowded, out of a keeper's reach")
check(nFrames >= 5 * 3 and p.errors == nil, "place: in steps, 8 habitats a step (" .. nFrames .. " frames)")
check(ask("p2\tplace\t999").gone == true, "place: one no longer in the zoo is gone")
-- a zoo of 9 habitats: one more than a step's 8, so the last step has one
local tNine = { table.unpack(HABS, 1, 9) }
local fnAll = APIS.habitat.GetAllCompleteHabitats
APIS.habitat.GetAllCompleteHabitats = function() return tNine end
local p9 = ask("p4\tplace\t7")
check(#p9.habitats == 9 and p9.habitats[9].id == "108", "place: 9 habitats, every one in the answer")
APIS.habitat.GetAllCompleteHabitats = fnAll
local fnAnimals = APIS.animals
APIS.animals = nil
check(ask("p3\tplace\t7").error == "nopark", "place: no park")
APIS.animals = fnAnimals
check(Facts.Ask({}, "x\tplace\t") == false and Facts.Ask({}, "x\tplace\tseven") == false, "place: an ask with no animal is refused")
-- PZ2QoL's own StorageSend.Facts on the same game: the same, but for its trade-centre fields (its Bring to the trade
-- centre's) and ZBM's GUID (for zbm.moves.lua)
local fnSend = fnKin and loadfile((string.gsub(sRef, "[/\\]$", "")) .. "/mods/PZ2QoL/Main/pz2qol.storagesend.lua")
if fnSend then
	package.loaded["pz2qol.kin"] = package.loaded["PZ2QoL.Kin"]
	fnSend("PZ2QoL.StorageSend")
	local tRef
	package.loaded["PZ2QoL.StorageSend"]:Facts({ TriggerEventAtNextAdvance = function(_, _, _, s) tRef = parse(s) end }, "r", "7")
	for _, k in ipairs({ "boxed", "claimed", "tc", "tcMax", "tcNow" }) do tRef[k] = nil end
	p.guid = nil
	local bOk, sWhy = same(p, tRef, "place")
	check(bOk, "place: as PZ2QoL's: " .. tostring(sWhy))
	print("compared with PZ2QoL: 1 of 1 (place)")
else
	print("skipped: 0 of 1 compared (place; set PZ2QOL to the PZ2QoL checkout)")
end
for k, fn in pairs(tSaved) do animals[k] = fn end

-- no table for a species: the API's own limits, and why
local c = ask("s3\tspecies\tCrab\t7\t")
check(c.info.sexMax.female == 9 and c.info.sexMaxFrom == nil and c.info.leaderMale == nil and c.info.matingRaw == "99", "no mixed-group row: the API's limits; a rule ZBM can't read is told")
bFranchise = false
check(ask("s4\tstored\tLion,Crab").stored.Lion == nil, "offline: storage isn't asked")
bFranchise = true

-- a step that fails
animals.GetSpeciesFertilityBounds = nil
APIS.habitat.GetAllCompleteHabitats = function() return nil end
APIS.habitat.GetHabitats = function() return nil end
local e = ask("s5\tspecies\tLion\t8\t")
check(e ~= nil and #e.destinations.habitats == 0 and e.info.fertilityAges == nil and e.info.social.max == 18, "what the game doesn't give is left out")
local fnTrade = APIS.franchise
APIS.franchise = nil
e = ask("z2\tzoo")
check(e ~= nil and e.mode == "unknown" and e.year == 71, "no franchise API: the mode unknown")
APIS.franchise = fnTrade

APIS.habitat.GetAllCompleteHabitats = function() return setmetatable({}, { __pairs = function() error("no habitats today") end }) end
e = ask("s7\tspecies\tLion\t7\t")
check(e ~= nil and e.info.social.max == 18 and type(e.errors) == "table" and string.find(table.concat(e.errors, " "), "places: ", 1, true) ~= nil and string.find(e.errors[1], "no habitats today", 1, true) ~= nil, "a step that fails is named in the answer's errors; the steps after it go on")
APIS.habitat.GetAllCompleteHabitats = function() return HABS end

check(Facts.Ask({}, "x\tnope") == false and Facts.Ask({}, "") == false and Facts.Ask({}, "x\tspecies\t") == false, "an ask it can't read is refused")
tSent = {}
fnAsk("s6\tspecies\tLion\t7\t")
Facts.Tick()
Facts.OnWorld("park-close")
for _ = 1, 100 do Facts.Tick() end
check(#tSent == 0, "the park closed: its asks are gone")

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)
