import { yearOf } from "~/lib/dates.ts";
import {
	CROSSING_TYPES,
	ENSLAVING,
	isSlaveSchedule,
	MILITARY_TYPE,
} from "~/lib/event-kinds.ts";
import type {
	GrampsEvent,
	GrampsPerson,
	GrampsTree,
} from "~/lib/gramps.server.ts";
import { home } from "~/lib/manifest.server.ts";
import {
	GRAVE_EXPECTED_FROM,
	type Markers,
	peopleCountIn,
	type Religion,
	type Service,
	type War,
} from "~/lib/markers.ts";

const ARRIVAL_TYPES = CROSSING_TYPES;
const MILITARY_TYPES = new Set([MILITARY_TYPE]);
const FIND_A_GRAVE = /find\s*a\s*grave|findagrave/i;
const NOT_A_COUNTRY = new Set([
	"USA",
	"United States",
	"United States of America",
]);

function primaryEvents(tree: GrampsTree, person: GrampsPerson) {
	return person.eventRefs
		.filter((ref) => ref.role === "Primary")
		.map((ref) => tree.events.get(ref.handle))
		.filter((event): event is GrampsEvent => event !== undefined);
}

function firstOf(events: GrampsEvent[], ...types: string[]) {
	for (const type of types) {
		const found = events.find((event) => event.type === type);
		if (found) return found;
	}
	return null;
}

/** The Country above a place, or the top of its hierarchy when none is typed Country. */
export function countryOf(tree: GrampsTree, placeHandle: string | null) {
	let place = placeHandle ? tree.places.get(placeHandle) : undefined;
	let top = place;
	while (place) {
		if (place.type === "Country") return place.name;
		top = place;
		place = place.parent ? tree.places.get(place.parent) : undefined;
	}
	return top?.name ?? "";
}

const AMERICAN_TOP =
	/^(USA|United States( of America)?|America|American Colonies|Colonial America)$|colony of|province of/i;
const BIRTH_TYPES = new Set(["Birth", "Baptism", "Christening"]);

function earliest(years: (number | null)[]) {
	const known = years.filter((year): year is number => year !== null);
	return known.length > 0 ? Math.min(...known) : null;
}

/** Whether a place is in the family's home country (the manifest's `home.countries`;
 * the "us" pack also knows the colonial names). */
export function inAmerica(tree: GrampsTree, placeHandle: string | null) {
	if (placeHandle === null) return false;
	const country = countryOf(tree, placeHandle);
	const h = home();
	return (
		h.countries.some((name) => name.toLowerCase() === country.toLowerCase()) ||
		(h.pack === "us" && AMERICAN_TOP.test(country))
	);
}

/**
 * For an immigrant with no arrival record: the year of the first record of
 * them in America, their own (not their birth) or a child's birth there.
 * They had arrived by then.
 */
function firstRecordInAmerica(
	tree: GrampsTree,
	person: GrampsPerson,
	events: GrampsEvent[],
) {
	const own = events
		.filter(
			(event) =>
				!BIRTH_TYPES.has(event.type) && inAmerica(tree, event.placeHandle),
		)
		.map((event) => yearOf(event.date));
	const childBirths = person.parentIn
		.map((handle) => tree.families.get(handle))
		.flatMap((family) => family?.children ?? [])
		.map((handle) => tree.people.get(handle))
		.filter((child) => child !== undefined)
		.flatMap((child) => {
			const birth = firstOf(primaryEvents(tree, child), ...BIRTH_TYPES);
			return birth && inAmerica(tree, birth.placeHandle)
				? [yearOf(birth.date)]
				: [];
		});
	return earliest([...own, ...childBirths]);
}

const CLERGY_TITLE = /^(Rev\.?|Reverend|Pastor|Bishop)\b/i;
const CLERGY_WORK =
	/\b(minister|pastor|preacher|clergy(man)?|chaplain|priest|missionary|evangelist|rabbi)\b/i;

/** Why we call someone a minister: a title, an ordination or their work. */
function clergyOf(person: GrampsPerson, events: GrampsEvent[]) {
	const named = person.names.find(
		(name) => CLERGY_TITLE.test(name.title) || CLERGY_TITLE.test(name.first),
	);
	if (named) return "Titled Reverend in the tree";
	if (events.some((event) => event.type === "Ordination")) return "Ordained";
	const work = events.find(
		(event) =>
			["Occupation", "Elected", "Education", "Religion"].includes(event.type) &&
			CLERGY_WORK.test(event.description),
	);
	return work ? work.description.replace(/\s+/g, " ").trim() : "";
}

/** The words that name each church, tried in this order within one record. */
const RELIGION_WORDS: [Religion, RegExp][] = [
	[
		"quaker",
		/\bQuakers?\b|\bMonthly Meeting\b|\bFriends'? Meeting\b|\b(a|the) Friends?\b|\bFriends of\b/,
	],
	["methodist", /\bMethodis[tm]/i],
	["presbyterian", /\bPresbyter(y|ian)/i],
	["baptist", /\bBaptists?\b/],
	["lutheran", /\bLutheran|\bEvangelical\b/i],
	["moravian", /\bMoravian|\bUnitas Fratrum\b/i],
	["mennonite", /\bMennonite|\bAmish\b/i],
	["reformed", /\bReformed\b|\bHuguenot/i],
	["catholic", /\b(Roman )?Catholic\b/i],
	["congregational", /\bCongregational|\bPuritans?\b/i],
	["jewish", /\bJewish\b|\bSynagogue\b/i],
	[
		"anglican",
		/\bAnglican\b|\bChurch of England\b|\bvestry(man|men)?\b|\bProtestant Episcopal\b|\bEpiscopal Church\b(?!, South)/i,
	],
];
const RELIGION_TYPES = new Set([
	"Religion",
	"Ordination",
	"Baptism",
	"Christening",
	"Confirmation",
	"Occupation",
	"Education",
]);

/** The church one record names: whichever name comes first in its words. */
function religionIn(text: string): Religion | null {
	let best: { religion: Religion; at: number } | null = null;
	for (const [religion, words] of RELIGION_WORDS) {
		// Methodist Episcopal is Methodist, not Anglican.
		if (religion === "anglican" && /Methodist Episcopal/i.test(text)) continue;
		const at = text.search(words);
		if (at >= 0 && (best === null || at < best.at)) best = { religion, at };
	}
	return best?.religion ?? null;
}

/** The churches someone's own records name, earliest first. */
function religionsOf(tree: GrampsTree, events: GrampsEvent[]): Religion[] {
	const found = events
		.filter((event) => RELIGION_TYPES.has(event.type))
		.flatMap((event) => {
			const place = event.placeHandle
				? (tree.places.get(event.placeHandle)?.title ?? "")
				: "";
			const religion = religionIn(`${event.description} ${place}`);
			return religion ? [{ religion, year: yearOf(event.date) ?? 9999 }] : [];
		})
		.sort((a, b) => a.year - b.year)
		.map((item) => item.religion);
	return [...new Set(found)];
}

function inYears(year: number | null, from: number, to: number) {
	return year !== null && year >= from && year <= to;
}

/** Which war a military event belongs to, from its words and then its date. */
export function warOf(text: string, year: number | null): War | null {
	// A draft card is a registration, not service.
	if (/draft|registered for/i.test(text)) return null;
	if (/not clear whether/i.test(text)) return null;
	if (/colonial soldier|french and indian/i.test(text)) return "colonial";
	if (
		/revolution|continental|independence|patriot|king'?s mountain|flying camp|cornwallis/i.test(
			text,
		)
	)
		return "revolution";
	if (/1812/.test(text)) return "war1812";
	if (
		/\bCSA\b|confedera|war between the states|civil war|union army/i.test(text)
	)
		return "civilWar";
	if (/world war i\b|world war 1\b/i.test(text)) return "ww1";
	if (/world war ii|world war 2/i.test(text)) return "ww2";
	if (inYears(year, 1754, 1763)) return "colonial";
	if (inYears(year, 1775, 1784)) return "revolution";
	if (inYears(year, 1812, 1815)) return "war1812";
	if (inYears(year, 1861, 1865)) return "civilWar";
	if (inYears(year, 1917, 1918)) return "ww1";
	if (inYears(year, 1941, 1945)) return "ww2";
	return "other";
}

function sideOf(text: string) {
	if (/\bCSA\b|confedera|war between the states/i.test(text))
		return "Confederate";
	if (/union army|federal army/i.test(text)) return "Union";
	return "";
}

function serviceOf(events: GrampsEvent[]): Service[] {
	const byWar = new Map<War, Service>();
	for (const event of events) {
		if (!MILITARY_TYPES.has(event.type)) continue;
		const year = yearOf(event.date);
		const war = warOf(event.description, year);
		if (!war) continue;
		const known = byWar.get(war);
		const detail = event.description.replace(/\s+/g, " ").trim();
		if (known) {
			if (detail && !known.detail.includes(detail)) {
				known.detail = [known.detail, detail].filter(Boolean).join(" ");
			}
			known.side ||= war === "civilWar" ? sideOf(event.description) : "";
			if (known.year === null) known.year = year;
		} else {
			byWar.set(war, {
				war,
				side: war === "civilWar" ? sideOf(event.description) : "",
				year,
				detail,
			});
		}
	}
	// A plain "Military record" adds nothing next to a named war.
	if (byWar.size > 1) byWar.delete("other");
	return [...byWar.values()].sort(
		(a, b) => (a.year ?? 9999) - (b.year ?? 9999),
	);
}

const RECORD_NAME: Record<string, string> = {
	Census: "Slave schedule",
	Probate: "Estate",
	Residence: "Household",
};

function enslaverOf(tree: GrampsTree, events: GrampsEvent[]) {
	return events
		.filter(
			(event) => isSlaveSchedule(event) || ENSLAVING.test(event.description),
		)
		.map((event) => {
			const place = event.placeHandle
				? tree.places.get(event.placeHandle)
				: undefined;
			const count = peopleCountIn(event.description);
			return {
				year: yearOf(event.date),
				count,
				record: RECORD_NAME[event.type] ?? event.type,
				place: place?.title || place?.name || "",
				text: event.description.replace(/\s+/g, " ").trim(),
			};
		})
		.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
}

function sourceTitles(tree: GrampsTree, citationHandles: string[]) {
	return citationHandles.flatMap((handle) => {
		const citation = tree.citations.get(handle);
		if (!citation) return [];
		const source = citation.sourceHandle
			? tree.sources.get(citation.sourceHandle)
			: undefined;
		return [source?.title ?? "", citation.page];
	});
}

/** Whether the person or any of their own events cites Find a Grave. */
export function citesFindAGrave(tree: GrampsTree, person: GrampsPerson) {
	const citations = [
		...person.citationHandles,
		...primaryEvents(tree, person).flatMap((event) => event.citationHandles),
	];
	return sourceTitles(tree, citations).some((text) => FIND_A_GRAVE.test(text));
}

const NEW_ENGLAND =
	/^(Massachusetts|Connecticut|Rhode Island|New Hampshire|Maine|Plymouth|New Haven)( Bay)?( Colony)?$/i;
const NEW_NETHERLAND = /^(New York|New Jersey|Delaware)$/i;

/** The State, Province or Colony a place lies in, or "". */
function colonyOf(tree: GrampsTree, placeHandle: string | null) {
	let place = placeHandle ? tree.places.get(placeHandle) : undefined;
	while (place) {
		if (["State", "Province", "Colony"].includes(place.type)) return place.name;
		place = place.parent ? tree.places.get(place.parent) : undefined;
	}
	return "";
}

/**
 * The flag a colonist lived under: New England's pine-tree ensign, the
 * Calvert banner in Maryland, the Dutch flag in New Netherland before 1664,
 * and otherwise the red ensign (English before the 1707 union, British after).
 */
function colonialFlag(colony: string, year: number | null) {
	if (NEW_ENGLAND.test(colony)) return "New England ensign";
	if (/^Maryland$/i.test(colony)) return "Calvert banner";
	if (NEW_NETHERLAND.test(colony) && year !== null && year < 1664)
		return "New Netherland";
	return year !== null && year >= 1707
		? "British red ensign"
		: "English red ensign";
}

/** Has a father or mother in the tree (in any family they are a child of). */
function hasParents(tree: GrampsTree, person: GrampsPerson) {
	return person.childOf.some((handle) => {
		const family = tree.families.get(handle);
		return Boolean(family?.father || family?.mother);
	});
}

function endFlagOf(
	tree: GrampsTree,
	person: GrampsPerson,
	events: GrampsEvent[],
	origin: Markers["origin"],
	bornYear: number | null,
): Markers["endFlag"] {
	if (person.tags.includes("Immigrant")) {
		const proof = person.attributes.find(
			(attribute) => attribute.type === "Birthplace proof",
		)?.value;
		return {
			kind: "immigrant",
			flag: origin?.country ?? "",
			label: origin
				? origin.arrived === null
					? `Born in ${origin.country || "Abroad"}`
					: `${origin.country || "Abroad"} · ${origin.arrivedBy ? "in America by" : "arrived"} ${origin.arrived}`
				: "Immigrant",
			faded: proof === "Unproven",
		};
	}
	// Only where the line really stops: no parents in the tree.
	if (hasParents(tree, person)) return null;
	if (person.tags.includes("Brick wall")) {
		// A brick wall in the colonial era flies the colony's flag of the day;
		// colonial is an era, not where a line ends (the user, 2026-12-08).
		const placed = [
			firstOf(events, ...BIRTH_TYPES),
			...events.filter((event) => inAmerica(tree, event.placeHandle)),
		].find((event) => event && colonyOf(tree, event.placeHandle) !== "");
		const colony = placed ? colonyOf(tree, placed.placeHandle) : "";
		const year = bornYear ?? yearOf(placed?.date ?? null);
		if (colony && year !== null && year < 1776) {
			return {
				kind: "colonial",
				flag: colonialFlag(colony, year),
				label: `Colonial ${colony} · brick wall: parents not found`,
				faded: false,
			};
		}
		return {
			kind: "brickWall",
			flag: "Brick wall",
			label: "Brick wall: parents not found",
			faded: false,
		};
	}
	return null;
}

export function markersOf(tree: GrampsTree, person: GrampsPerson): Markers {
	const events = primaryEvents(tree, person);
	const birth = firstOf(events, "Birth", "Baptism", "Christening");
	const death = firstOf(events, "Death", "Burial");
	const burial = firstOf(events, "Burial");
	const bornYear = yearOf(birth?.date ?? null);
	const diedYear = yearOf(death?.date ?? null);

	let origin: Markers["origin"] = null;
	if (person.tags.includes("Immigrant")) {
		// The first birth, baptism or christening that has a place.
		const born = [...BIRTH_TYPES]
			.map((type) => events.find((event) => event.type === type))
			.find((event) => event?.placeHandle);
		const country = countryOf(tree, born?.placeHandle ?? null);
		const arrivals = events.filter((event) => ARRIVAL_TYPES.has(event.type));
		const recorded = earliest(arrivals.map((event) => yearOf(event.date)));
		// An arrival dated "before 1668" says they were here by then, not that they came that year.
		const recordedBefore = arrivals.some(
			(event) =>
				yearOf(event.date) === recorded &&
				event.date?.kind === "single" &&
				event.date.qualifier === "before",
		);
		const firstInAmerica =
			recorded === null ? firstRecordInAmerica(tree, person, events) : null;
		origin = {
			country: country && !NOT_A_COUNTRY.has(country) ? country : "",
			arrived: recorded ?? firstInAmerica,
			arrivedBy:
				(recorded === null && firstInAmerica !== null) || recordedBefore,
		};
	}

	const findAGrave = citesFindAGrave(tree, person);
	const burialPlace = burial?.placeHandle
		? tree.places.get(burial.placeHandle)
		: undefined;
	const grave: Markers["grave"] =
		burial || findAGrave
			? "found"
			: diedYear !== null && diedYear >= GRAVE_EXPECTED_FROM
				? "missing"
				: null;
	const graveDetail = burial
		? burialPlace?.type === "Cemetery"
			? burialPlace.name
			: burialPlace?.title || burial.description || "Burial recorded"
		: findAGrave
			? "Find a Grave"
			: "";

	const unions = person.parentIn
		.map((handle) => tree.families.get(handle))
		.filter((family) => family !== undefined)
		.flatMap((family) => {
			const spouseHandle =
				family.father === person.handle ? family.mother : family.father;
			const spouse = spouseHandle ? tree.people.get(spouseHandle) : undefined;
			const name = spouse?.names[0];
			const spouseName = name
				? [name.first, name.surnames.join(" ")].filter(Boolean).join(" ")
				: "";
			return family.eventHandles
				.map((handle) => tree.events.get(handle))
				.filter(
					(event): event is GrampsEvent =>
						event?.type === "Marriage" || event?.type === "Divorce",
				)
				.map((event) => ({
					year: yearOf(event.date),
					kind:
						event.type === "Divorce"
							? ("divorced" as const)
							: ("married" as const),
					spouse: spouseName,
				}));
		})
		.filter(
			(union, index, all) =>
				all.findIndex(
					(other) =>
						other.year === union.year &&
						other.kind === union.kind &&
						other.spouse === union.spouse,
				) === index,
		)
		.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));

	return {
		origin,
		endFlag: endFlagOf(tree, person, events, origin, bornYear),
		service: serviceOf(events),
		grave,
		graveDetail,
		enslaver: enslaverOf(tree, events),
		clergy: clergyOf(person, events),
		religions: religionsOf(tree, events),
		bornYear,
		diedYear,
		unions,
	};
}
