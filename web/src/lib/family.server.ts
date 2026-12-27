import { type BioEvent, writeBio } from "~/lib/bio.server.ts";
import {
	formatDate,
	formatYear,
	lifespan,
	sortKeyOf,
	yearOf,
} from "~/lib/dates.ts";
import { documentIndex } from "~/lib/document-index.server.ts";
import { CROSSING_TYPES, displayKind } from "~/lib/event-kinds.ts";
import type {
	AncestorTree,
	ChartSlot,
	LifeEvent,
	LineSummary,
	MapData,
	MapPerson,
	MapPoint,
	Overview,
	OverviewNode,
	PersonDetail,
	PersonLink,
	PersonSummary,
	ProofCounts,
	ProofSummary,
	SearchEntry,
} from "~/lib/family.ts";
import {
	type GrampsEvent,
	type GrampsPerson,
	type GrampsTree,
	mediaPathOf,
} from "~/lib/gramps.server.ts";
import type { LineId } from "~/lib/lines.ts";
import {
	familyName,
	home as homeOf,
	plainParentLabels,
} from "~/lib/manifest.server.ts";
import { citesFindAGrave, inAmerica, markersOf } from "~/lib/markers.server.ts";
import { arrivalDecade } from "~/lib/people-filter.ts";
import { PROOF_ATTRIBUTE } from "~/lib/proof.ts";
import {
	isLogNote,
	isOpenNote,
	logDocument,
	type NoteText,
	openNote,
	proofDocument,
	proofSlugOf,
	proofsFor,
	researchLog,
} from "~/lib/research.server.ts";
import {
	type Grade,
	PROOF_QUESTION_ATTRIBUTE,
	type ProofDoc,
	type Research,
	type ResearchStatus,
} from "~/lib/research.ts";
import {
	attributeLevel,
	BY_MARRIAGE,
	bloodParents,
	chartFamilies,
	type Indexed,
	index,
	linkType,
	mainParents,
	shownLink,
} from "~/lib/structure.server.ts";

const TITLE_PREFIX =
	/^(Rev\.|Dr\.|Col\.|Capt\.|Lt\.|Maj\.|Judge|General|Gen\.|Lady|Sir|Hon\.)\s+/;

const ARRIVAL_EVENTS = CROSSING_TYPES;

function parentsOf(tree: GrampsTree, person: GrampsPerson) {
	return mainParents(tree, person);
}

export function personName(person: GrampsPerson) {
	const name = person.names[0];
	if (!name) return "(no name)";
	return (
		[name.title, name.first, name.surnames.join(" "), name.suffix]
			.filter(Boolean)
			.join(" ")
			.replace(/\s+/g, " ")
			.trim() || "(no name)"
	);
}

function shortNameOf(person: GrampsPerson) {
	const name = person.names[0];
	if (!name) return "(no name)";
	const first = (name.call || name.first)
		.replace(TITLE_PREFIX, "")
		.split(" ")[0];
	return [first, name.surnames.join(" ")].filter(Boolean).join(" ") || "?";
}

function eventsOf(tree: GrampsTree, person: GrampsPerson, ...types: string[]) {
	return person.eventRefs
		.filter((ref) => ref.role === "Primary")
		.map((ref) => tree.events.get(ref.handle))
		.filter(
			(event): event is GrampsEvent =>
				event !== undefined && types.includes(event.type),
		);
}

function firstEvent(tree: GrampsTree, person: GrampsPerson, type: string) {
	return eventsOf(tree, person, type)[0] ?? null;
}

function placeTitle(tree: GrampsTree, event: GrampsEvent | null) {
	if (!event?.placeHandle) return "";
	return tree.places.get(event.placeHandle)?.title ?? "";
}

function mediaUrl(objectId: string) {
	return `/media/${objectId}`;
}

/** Pictures filed with a person that don't show their face. */
const NOT_A_FACE =
	/headstone|gravestone|\bgraves?\b|memorial|monument|marker|cemetery|obit|newspaper|marriage|certificate|notice|proof|chain|parents|\bwill\b|estate|house|homestead|clock|census|record|family/i;

/** Whether a picture's own title says it is of this person. */
function namesThem(title: string, person: GrampsPerson) {
	const name = person.names[0];
	const words = title.toLowerCase();
	const given = (name?.first ?? "")
		.toLowerCase()
		.split(/[^\p{L}]+/u)
		.filter((part) => part.length > 2);
	return (
		!NOT_A_FACE.test(title) &&
		given.some((part) => words.includes(part)) &&
		(name?.surnames ?? []).some((part) => words.includes(part.toLowerCase()))
	);
}

/** A picture titled with the person's own name, so of them and not their grave. */
function portraitOf(indexed: Indexed, person: GrampsPerson) {
	return person.objectHandles
		.filter((handle) => indexed.servableObjects.has(handle))
		.map((handle) => indexed.tree.objects.get(handle))
		.find((object) => object && namesThem(object.description, person));
}

function profilePhoto(indexed: Indexed, person: GrampsPerson) {
	const portrait = portraitOf(indexed, person);
	if (portrait) return mediaUrl(portrait.id);
	const handle = person.objectHandles.find((h) =>
		indexed.servableObjects.has(h),
	);
	const object = handle ? indexed.tree.objects.get(handle) : undefined;
	return object ? mediaUrl(object.id) : null;
}

export function summarize(
	indexed: Indexed,
	person: GrampsPerson,
): PersonSummary {
	const { tree } = indexed;
	const birth =
		firstEvent(tree, person, "Birth") ?? firstEvent(tree, person, "Baptism");
	const death =
		firstEvent(tree, person, "Death") ?? firstEvent(tree, person, "Burial");
	const entry = indexed.direct.get(person.handle);
	return {
		key: person.id,
		hasPage: !person.private,
		name: personName(person),
		shortName: shortNameOf(person),
		surname: person.names[0]?.surnames.join(" ") ?? "",
		sex: person.gender,
		born: formatYear(birth?.date ?? null),
		died: formatYear(death?.date ?? null),
		birthPlace: placeTitle(tree, birth),
		deathPlace: placeTitle(tree, firstEvent(tree, person, "Death")),
		photo: profilePhoto(indexed, person),
		line: entry?.line ?? null,
		generation: entry?.generation ?? null,
		immigrant: person.tags.includes("Immigrant"),
		openLine: person.tags.includes("Open line"),
		lifeStory: person.tags.includes("Life story"),
		flag: person.tags.includes("Date conflict")
			? "dateConflict"
			: person.tags.includes("Review")
				? "question"
				: null,
		ancestorProof: entry
			? entry.proof
			: // The Home Person's own family below the great-grandparents is known to the family.
				(attributeLevel(person, PROOF_ATTRIBUTE) ??
				(indexed.homePath.has(person.handle) ? "Proven" : null)),
		markers: markersOf(tree, person),
	};
}

export function personLink(indexed: Indexed, person: GrampsPerson): PersonLink {
	const summary = summarize(indexed, person);
	return {
		key: summary.key,
		name: summary.name,
		lifespan: lifespan(summary.born, summary.died),
		bornYear: summary.markers.bornYear,
		direct: indexed.direct.has(person.handle),
	};
}

function directPeople(lines: readonly LineId[]) {
	const indexed = index();
	return [...indexed.direct.entries()]
		.filter(([, entry]) => lines.includes(entry.line))
		.map(([handle, entry]) => ({
			indexed,
			entry,
			person: indexed.tree.people.get(handle) as GrampsPerson,
		}));
}

function allLines() {
	return index().structure.lines.map((line) => line.id);
}

export function listAncestors(lines: LineId[]): PersonSummary[] {
	const order = allLines();
	return directPeople(lines)
		.map(({ indexed, person }) => summarize(indexed, person))
		.sort(
			(a, b) =>
				order.indexOf(a.line ?? "") - order.indexOf(b.line ?? "") ||
				(a.generation ?? 0) - (b.generation ?? 0) ||
				a.name.localeCompare(b.name),
		);
}

const NO_COUNTS: ProofCounts = {
	Proven: 0,
	Probable: 0,
	Possible: 0,
	Unproven: 0,
	notGraded: 0,
};

export function proofSummary(): ProofSummary {
	const byLine = new Map<LineId, ProofCounts>();
	const byGeneration = new Map<number, ProofCounts>();
	for (const { entry } of directPeople(allLines())) {
		const column = entry.proof ?? "notGraded";
		for (const [map, key] of [
			[byLine, entry.line],
			[byGeneration, entry.generation],
		] as const) {
			const counts = (map as Map<typeof key, ProofCounts>).get(key) ?? {
				...NO_COUNTS,
			};
			counts[column] += 1;
			(map as Map<typeof key, ProofCounts>).set(key, counts);
		}
	}
	return {
		byLine: allLines().flatMap((line) => {
			const counts = byLine.get(line);
			return counts ? [{ line, counts }] : [];
		}),
		byGeneration: [...byGeneration.entries()]
			.sort(([a], [b]) => a - b)
			.map(([generation, counts]) => ({ generation, counts })),
	};
}

/** A person by key; "me" is the Home Person. */
function findPerson(key: string) {
	const indexed = index();
	const id = key === "me" ? indexed.structure.homeKey : key;
	const person = id ? indexed.tree.peopleById.get(id) : undefined;
	return person ? { indexed, person } : null;
}

function branchFrom(
	indexed: Indexed,
	root: GrampsPerson,
	generations: number,
	start: { ahnen: number; generation: number } = {
		ahnen: 1,
		generation: 0,
	},
): ChartSlot[] {
	const slots: ChartSlot[] = [];
	const walk = (person: GrampsPerson, ahnen: number, generation: number) => {
		const summary = summarize(indexed, person);
		slots.push({ kind: "person", ahnen, generation, person: summary });
		if (summary.immigrant || generation >= generations) return;
		const { father, mother } = parentsOf(indexed.tree, person);
		const parents = [
			["father", father],
			["mother", mother],
		] as const;
		parents.forEach(([role, parent], index) => {
			const parentAhnen = ahnen * 2 + index;
			if (parent) walk(parent, parentAhnen, generation + 1);
			else
				slots.push({
					kind: "unknown",
					ahnen: parentAhnen,
					generation: generation + 1,
					role,
					childName: summary.name,
				});
		});
	};
	walk(root, start.ahnen, start.generation);
	return slots;
}

/** One person's ancestors. */
export function ancestorTree(root: string, generations: number): AncestorTree {
	const found = findPerson(root);
	if (!found) return { root: null, branches: [] };
	const summary = summarize(found.indexed, found.person);
	return {
		root: summary,
		branches: [
			{
				line: summary.line,
				slots: branchFrom(found.indexed, found.person, generations),
			},
		],
	};
}

/** The chosen lines, each from its root; one line is drawn as one person's tree. */
export function linesAncestorTree(
	lines: LineId[],
	generations: number,
): AncestorTree {
	const indexed = index();
	const rootKey = (line: LineId) =>
		indexed.structure.lines.find((candidate) => candidate.id === line)
			?.rootKey ?? "";
	const [only] = lines;
	if (lines.length === 1 && only)
		return ancestorTree(rootKey(only), generations);
	return {
		root: null,
		branches: lines.map((line) => {
			const person = indexed.tree.peopleById.get(rootKey(line));
			return {
				line,
				slots: person ? branchFrom(indexed, person, generations) : [],
			};
		}),
	};
}

/** Each line at a glance: its root, size, immigrants and how far back it goes. */
export function lineSummaries(): LineSummary[] {
	return index().structure.lines.flatMap(({ id: line, rootKey }) => {
		const found = findPerson(rootKey);
		if (!found) return [];
		const people = directPeople([line]).map(({ indexed, person }) =>
			summarize(indexed, person),
		);
		const immigrants = people.filter((person) => person.immigrant);
		const countries = new Map<string, number>();
		for (const person of immigrants) {
			const country = person.markers.origin?.country ?? "";
			countries.set(country, (countries.get(country) ?? 0) + 1);
		}
		const arrivals = immigrants
			.map((person) => person.markers.origin?.arrived ?? null)
			.filter((year): year is number => year !== null);
		return [
			{
				line,
				root: summarize(found.indexed, found.person),
				ancestors: people.length,
				immigrants: immigrants.length,
				countries: [...countries.entries()]
					.sort((a, b) => b[1] - a[1])
					.map(([country, count]) => ({ country, count })),
				earliestArrival: arrivals.length ? Math.min(...arrivals) : null,
				depth: Math.max(0, ...people.map((person) => person.generation ?? 0)),
			},
		];
	});
}

const TAG_OF_LINK: Record<string, string> = {
	Adopted: "Adoptive",
	Birth: "Birth",
	Stepchild: "Step",
};

/**
 * The overview: the Home Person, their parents and grandparents (every set of parents for
 * anyone who has more than one), and at the grandparents the lines their own
 * parents start. Lines joined by marriage (a step-parent's) are listed apart.
 */
/** How many immigrants came in each decade, every decade from the first to the last. */
function arrivalsByDecade(people: PersonSummary[]) {
	const decades = people.map(arrivalDecade).filter((decade) => decade !== null);
	if (decades.length === 0) return [];
	const first = Math.min(...decades);
	const last = Math.max(...decades);
	return Array.from({ length: (last - first) / 10 + 1 }, (_, index) => {
		const decade = first + index * 10;
		return { decade, count: decades.filter((d) => d === decade).length };
	});
}

const FACES = 12;

export function overview(): Overview {
	const everyone = listAncestors(allLines());
	const lines = lineSummaries();
	const indexed = index();
	const { tree, structure } = indexed;
	const plain = plainParentLabels();
	const home = structure.homeKey
		? tree.peopleById.get(structure.homeKey)
		: undefined;
	const lineOfRoot = new Map(
		structure.lines.map((line) => [line.rootKey, line.id]),
	);
	const node = (
		person: GrampsPerson | undefined,
		depth: number,
		tag = "",
	): OverviewNode => {
		if (!person) return { person: null, tag, parents: [], lines: [] };
		const summary = summarize(indexed, person);
		if (depth === 2) {
			return {
				person: summary,
				tag,
				parents: [],
				lines: bloodParents(tree, person)
					.map((parent) => lineOfRoot.get(parent.id))
					.filter((line): line is string => line !== undefined),
			};
		}
		const families = chartFamilies(tree, person);
		const parents =
			families.length > 1
				? families.flatMap((family) =>
						(["father", "mother"] as const).flatMap((role) => {
							const handle = family[role];
							if (!handle) return [];
							const type = linkType(family, person.handle, role);
							return [
								node(
									tree.people.get(handle),
									depth + 1,
									plain && shownLink(type, plain) === "Birth"
										? ""
										: (TAG_OF_LINK[type] ?? type),
								),
							];
						}),
					)
				: (() => {
						const { father, mother } = parentsOf(tree, person);
						return [node(father, depth + 1), node(mother, depth + 1)];
					})();
		return { person: summary, tag, parents, lines: [] };
	};
	return {
		family: familyName(),
		homeName: homeOf().name,
		arrivals: arrivalsByDecade(everyone),
		faces: everyone
			.filter((summary) => {
				const person = tree.peopleById.get(summary.key);
				return (
					summary.hasPage && person && portraitOf(indexed, person) !== undefined
				);
			})
			.sort((a, b) => (a.generation ?? 0) - (b.generation ?? 0))
			.filter(
				(summary, position, all) =>
					all.findIndex((other) => other.photo === summary.photo) === position,
			)
			.slice(0, FACES),
		tree: home ? node(home, 0) : null,
		byMarriage: structure.families
			.filter((family) => family.note === BY_MARRIAGE)
			.flatMap((family) => family.lines),
		lines,
	};
}

/** A place's coordinates, or its nearest enclosing place's (approximate). */
function locate(tree: GrampsTree, placeHandle: string | null): MapPoint | null {
	const first = placeHandle ? tree.places.get(placeHandle) : undefined;
	let place = first;
	while (place) {
		if (place.lat !== null && place.lng !== null)
			return {
				title: first?.title ?? place.title,
				lat: place.lat,
				lng: place.lng,
				approximate: place !== first,
				level: place.type,
			};
		place = place.parent ? tree.places.get(place.parent) : undefined;
	}
	return null;
}

const BIRTH_EVENTS = ["Birth", "Baptism", "Christening"];
const LIVED_EVENTS = new Set([
	...BIRTH_EVENTS,
	"Residence",
	"Census",
	"Arrival",
	"Immigration",
	"Marriage",
	"Occupation",
	"Military Service",
	"Property",
	"Probate",
	"Will",
	"Naturalization",
	"Death",
	"Burial",
]);

/** A person's own events and their marriages, earliest first. */
function datedEventsOf(tree: GrampsTree, person: GrampsPerson) {
	const own = person.eventRefs
		.filter((ref) => ref.role === "Primary")
		.map((ref) => tree.events.get(ref.handle));
	const marriages = person.parentIn
		.map((handle) => tree.families.get(handle))
		.flatMap((family) => family?.eventHandles ?? [])
		.map((handle) => tree.events.get(handle))
		.filter((event) => event?.type === "Marriage");
	return [...own, ...marriages]
		.filter((event): event is GrampsEvent => event !== undefined)
		.sort((a, b) => sortKeyOf(a.date).localeCompare(sortKeyOf(b.date)));
}

/** Where an immigrant is first found in America, and when. */
function firstInAmerica(
	tree: GrampsTree,
	person: GrampsPerson,
	events: GrampsEvent[],
) {
	const inUS = (event: GrampsEvent) => inAmerica(tree, event.placeHandle);
	const arrival = events.find(
		(event) => ARRIVAL_EVENTS.has(event.type) && inUS(event),
	);
	const own = events.find(
		(event) =>
			!BIRTH_EVENTS.includes(event.type) && yearOf(event.date) && inUS(event),
	);
	const childBirth = person.parentIn
		.map((handle) => tree.families.get(handle))
		.flatMap((family) => family?.children ?? [])
		.map((handle) => tree.people.get(handle))
		.flatMap((child) => {
			const birth = child
				? BIRTH_EVENTS.map((type) => firstEvent(tree, child, type)).find(
						Boolean,
					)
				: null;
			return birth && inUS(birth) ? [birth] : [];
		})
		.sort((a, b) => sortKeyOf(a.date).localeCompare(sortKeyOf(b.date)))[0];
	const found = [arrival, own, childBirth].find(
		(event) => event && locate(tree, event.placeHandle),
	);
	return found ? (locate(tree, found.placeHandle) as MapPoint) : null;
}

export function mapData(lines: LineId[]): MapData {
	const crossings: MapData["crossings"] = [];
	const births: MapData["births"] = [];
	const graves = new Map<string, MapData["graves"][number]>();
	const events: MapData["events"] = [];
	let unplaced = 0;

	for (const { indexed, entry, person } of directPeople(lines)) {
		const { tree } = indexed;
		const summary = summarize(indexed, person);
		const mapPerson: MapPerson = {
			key: summary.key,
			name: summary.name,
			hasPage: summary.hasPage,
			line: entry.line,
			generation: entry.generation,
			proof: entry.proof,
			lifespan: lifespan(summary.born, summary.died),
		};
		const own = datedEventsOf(tree, person);
		const child = entry.childHandle
			? tree.people.get(entry.childHandle)
			: undefined;

		const birth = own.find((event) => BIRTH_EVENTS.includes(event.type));
		const birthPoint = birth ? locate(tree, birth.placeHandle) : null;
		if (birthPoint)
			births.push({
				person: mapPerson,
				year: yearOf(birth?.date ?? null),
				point: birthPoint,
				childKey: child?.id ?? null,
			});

		const origin = summary.markers.origin;
		if (origin) {
			const departure = own.find(
				(event) =>
					(event.type === "Emigration" || event.type === "Departure") &&
					!inAmerica(tree, event.placeHandle),
			);
			const abroad =
				birth && !inAmerica(tree, birth.placeHandle) ? birthPoint : null;
			crossings.push({
				person: mapPerson,
				country: origin.country,
				year: origin.arrived,
				yearBy: origin.arrivedBy,
				from:
					abroad ?? (departure ? locate(tree, departure.placeHandle) : null),
				to: firstInAmerica(tree, person, own),
			});
		}

		const burial = own.find((event) => event.type === "Burial");
		const burialPoint = burial ? locate(tree, burial.placeHandle) : null;
		if (burial && burialPoint) {
			const place = burial.placeHandle
				? tree.places.get(burial.placeHandle)
				: undefined;
			const grave = graves.get(burialPoint.title) ?? {
				point: burialPoint,
				cemetery: place?.type === "Cemetery",
				people: [],
			};
			grave.people.push({
				person: mapPerson,
				date: formatDate(burial.date),
				findAGrave: citesFindAGrave(tree, person),
			});
			graves.set(burialPoint.title, grave);
		}

		for (const event of own) {
			if (!LIVED_EVENTS.has(event.type) || !event.placeHandle) continue;
			const point = locate(tree, event.placeHandle);
			if (!point) {
				unplaced += 1;
				continue;
			}
			const year = yearOf(event.date);
			if (year === null) continue;
			events.push({
				person: mapPerson,
				type: event.type,
				year,
				point,
			});
		}
	}
	return {
		crossings,
		births,
		graves: [...graves.values()],
		events,
		unplaced,
	};
}

function noteTexts(tree: GrampsTree, handles: string[]): NoteText[] {
	return handles
		.map((handle) => tree.notes.get(handle))
		.filter((note) => note !== undefined && note.type !== "GEDCOM import")
		.map((note) => ({ type: note?.type ?? "", text: note?.text.trim() ?? "" }))
		.filter((note) => note.text);
}

export function personDetail(key: string): PersonDetail | null {
	const found = findPerson(key);
	// Living people have no page.
	if (!found || found.person.private) return null;
	const { indexed, person } = found;
	const { tree } = indexed;
	const summary = summarize(indexed, person);

	const sources: PersonDetail["sources"] = [];
	const sourceNumber = new Map<string, number>();
	const cite = (handles: string[]) =>
		handles.flatMap((handle) => {
			const citation = tree.citations.get(handle);
			if (!citation) return [];
			const source = citation.sourceHandle
				? tree.sources.get(citation.sourceHandle)
				: undefined;
			const title = source?.title || "Untitled source";
			const id = `${title}\u0000${citation.page}`;
			let number = sourceNumber.get(id);
			if (number === undefined) {
				number = sources.length + 1;
				sourceNumber.set(id, number);
				sources.push({
					number,
					title,
					page: citation.page,
					confidence: citation.confidence,
					documents: [],
				});
			}
			const { documents } = sources[number - 1];
			for (const id of documentIndex().byCitation.get(handle) ?? []) {
				if (!documents.includes(id)) documents.push(id);
			}
			return [number];
		});

	cite(person.citationHandles);

	const spouseByEvent = new Map<string, string>();
	for (const handle of person.parentIn) {
		const family = tree.families.get(handle);
		if (!family) continue;
		const spouseHandle =
			family.father === person.handle ? family.mother : family.father;
		const spouse = spouseHandle ? tree.people.get(spouseHandle) : undefined;
		for (const eventHandle of family.eventHandles) {
			if (spouse) spouseByEvent.set(eventHandle, personName(spouse));
		}
	}
	const preferred = {
		birth: firstEvent(tree, person, "Birth")?.handle ?? null,
		death: firstEvent(tree, person, "Death")?.handle ?? null,
	};
	const toLifeEvent = (event: GrampsEvent): LifeEvent => ({
		type: displayKind(event, preferred),
		date: formatDate(event.date),
		year: yearOf(event.date),
		place: placeTitle(tree, event),
		description: event.description,
		spouse: spouseByEvent.get(event.handle) ?? "",
		sourceNumbers: [...new Set(cite(event.citationHandles))],
	});

	const familyEvents = person.parentIn
		.map((handle) => tree.families.get(handle))
		.flatMap((family) => family?.eventHandles ?? []);
	const allEvents = [
		...person.eventRefs
			.filter((ref) => ref.role === "Primary")
			.map((ref) => ref.handle),
		...familyEvents,
	]
		.map((handle) => tree.events.get(handle))
		.filter((event): event is GrampsEvent => event !== undefined)
		.sort((a, b) => sortKeyOf(a.date).localeCompare(sortKeyOf(b.date)));

	const burialEvent = firstEvent(tree, person, "Burial");
	const burialPlace = burialEvent?.placeHandle
		? tree.places.get(burialEvent.placeHandle)
		: undefined;
	const burialPoint = burialEvent
		? locate(tree, burialEvent.placeHandle)
		: null;

	const { father, mother } = parentsOf(tree, person);
	const ancestorSources = [
		...new Set(
			cite(
				person.attributes.find((a) => a.type === PROOF_ATTRIBUTE)
					?.citationHandles ?? [],
			),
		),
	];
	const parents = [father, mother]
		.filter((parent): parent is GrampsPerson => parent !== undefined)
		.map((parent) => personLink(indexed, parent));

	const families = person.parentIn
		.map((handle) => tree.families.get(handle))
		.filter((family) => family !== undefined)
		.map((family) => {
			const spouseHandle =
				family.father === person.handle ? family.mother : family.father;
			const spouse = spouseHandle ? tree.people.get(spouseHandle) : undefined;
			const familyEvent = (type: string) => {
				const event = family.eventHandles
					.map((handle) => tree.events.get(handle))
					.find((candidate) => candidate?.type === type);
				return event
					? [formatDate(event.date), placeTitle(tree, event)]
							.filter(Boolean)
							.join(", ") || "Date not known"
					: "";
			};
			return {
				spouse: spouse ? personLink(indexed, spouse) : null,
				marriage: familyEvent("Marriage"),
				divorce: familyEvent("Divorce"),
				children: family.children
					.map((handle) => tree.people.get(handle))
					.filter((child) => child !== undefined)
					.map((child) => personLink(indexed, child)),
			};
		});

	const allNotes = noteTexts(tree, person.noteHandles);
	const portrait = portraitOf(indexed, person);
	const photos = person.objectHandles
		.filter((handle) => indexed.servableObjects.has(handle))
		.map((handle) => tree.objects.get(handle))
		.filter((object) => object !== undefined)
		.sort((a, b) => Number(b === portrait) - Number(a === portrait))
		.map((object) => ({
			id: object.id,
			inViewer: documentIndex().byId.has(object.id),
			description: object.description.startsWith("/") ? "" : object.description,
			date: formatDate(object.date),
		}));

	const records = [...documentIndex().byId.values()]
		.filter(
			({ object, people }) =>
				people.has(person.handle) &&
				!person.objectHandles.includes(object.handle),
		)
		.map(({ object, title }) => ({
			id: object.id,
			inViewer: true,
			description: title,
			date: formatDate(object.date),
		}))
		.sort((a, b) => a.date.localeCompare(b.date));

	const descent: PersonLink[] = [];
	let childHandle = indexed.direct.get(person.handle)?.childHandle ?? null;
	while (childHandle) {
		const child = tree.people.get(childHandle);
		if (!child) break;
		descent.unshift(personLink(indexed, child));
		childHandle = indexed.direct.get(childHandle)?.childHandle ?? null;
	}

	const otherNames = person.names
		.slice(1)
		.map((name) =>
			[name.title, name.first, name.surnames.join(" "), name.suffix]
				.filter(Boolean)
				.join(" "),
		);

	return {
		...summary,
		otherNames,
		photos,
		records,
		events: allEvents.map(toLifeEvent),
		burial: burialEvent
			? {
					place: placeTitle(tree, burialEvent),
					cemetery:
						burialPlace?.type === "Cemetery"
							? burialPlace.name
							: burialEvent.description,
					date: formatDate(burialEvent.date),
					description: burialEvent.description,
					lat: burialPoint?.lat ?? null,
					lng: burialPoint?.lng ?? null,
					approximate: burialPoint?.approximate ?? false,
				}
			: null,
		arrivals: allEvents
			.filter((event) => ARRIVAL_EVENTS.has(event.type))
			.map(toLifeEvent),
		parents,
		families,
		notes: allNotes.filter((note) => !isOpenNote(note) && !isLogNote(note)),
		sources,
		ancestorSources,
		descent,
		bio: writeBio({
			name: summary.name,
			sex: person.gender,
			birth: bioEvent(
				firstEvent(tree, person, "Birth") ??
					firstEvent(tree, person, "Baptism") ??
					firstEvent(tree, person, "Christening"),
			),
			death: bioEvent(firstEvent(tree, person, "Death")),
			burial: burialEvent
				? {
						cemetery: burialPlace?.type === "Cemetery" ? burialPlace.name : "",
						place: placeTitle(tree, burialEvent),
					}
				: null,
			father: storyParent(father),
			mother: storyParent(mother),
			marriages: person.parentIn
				.map((handle) => tree.families.get(handle))
				.filter((family) => family !== undefined)
				.map((family) => {
					const spouseHandle =
						family.father === person.handle ? family.mother : family.father;
					const spouse = spouseHandle
						? tree.people.get(spouseHandle)
						: undefined;
					const marriage = family.eventHandles
						.map((handle) => tree.events.get(handle))
						.find((event) => event?.type === "Marriage");
					return {
						spouse: spouse ? personName(spouse) : null,
						date: formatDate(marriage?.date ?? null),
						place: marriage ? placeTitle(tree, marriage) : "",
						children: family.children
							.map((handle) => tree.people.get(handle))
							.filter((child) => child !== undefined)
							.map((child) => ({
								name: child.names[0]?.first || personName(child),
								year: yearOf(
									firstEvent(tree, child, "Birth")?.date ??
										firstEvent(tree, child, "Baptism")?.date ??
										null,
								),
								sex: child.gender,
								living: child.private,
								relation: shownLink(
									linkType(
										family,
										child.handle,
										family.father === person.handle ? "father" : "mother",
									),
									plainParentLabels(),
								),
							})),
					};
				}),
			events: allEvents.map((event) => bioEvent(event) as BioEvent),
			immigrant: summary.immigrant,
			markers: summary.markers,
		}),
		research: researchOf(indexed, person, allNotes),
	};

	/**
	 * Parents the story names. It leaves out an immigrant's parents (abroad, out
	 * of scope) and a parent whose own link to this person is graded Unproven;
	 * the Family card and the proofs still show them.
	 */
	function storyParent(parent: GrampsPerson | null | undefined) {
		if (!parent || summary.immigrant) return null;
		const ownLink =
			indexed.direct.get(parent.handle)?.childHandle === person.handle;
		if (ownLink && attributeLevel(parent, PROOF_ATTRIBUTE) === "Unproven") {
			return null;
		}
		return personName(parent);
	}

	function bioEvent(event: GrampsEvent | undefined): BioEvent | null {
		if (!event) return null;
		return {
			type: event.type,
			date: formatDate(event.date),
			place: placeTitle(tree, event),
			description: event.description,
		};
	}
}

function researchOf(
	indexed: Indexed,
	person: GrampsPerson,
	notes: NoteText[],
): Research {
	const grades: Grade[] = [];
	const entry = indexed.direct.get(person.handle);
	const own = attributeLevel(person, PROOF_QUESTION_ATTRIBUTE.ancestor);
	if (entry || own) {
		grades.push({ question: "ancestor", level: entry ? entry.proof : own });
	}
	const immigrant = person.tags.includes("Immigrant");
	for (const question of ["birthplace", "arrival"] as const) {
		const level = attributeLevel(person, PROOF_QUESTION_ATTRIBUTE[question]);
		if (level || immigrant) grades.push({ question, level });
	}
	return {
		status: statusOf(indexed, person, notes),
		grades,
		proofs: proofsFor(proofSlugsOf(indexed.tree, person)),
		open: notes.filter(isOpenNote).map(openNote),
		log: researchLog(notes.filter(isLogNote)),
	};
}

const LOG_SLUG = /research\/log\/([A-Za-z0-9-]+)\.md/g;
/** Sources that carry a fact over without a record: an imported tree, or what a relative said. */
const CARRIED_SOURCES = ["Earlier family trees", "Told by the family"];

/** The written case behind a person's grade. */
function writtenCase(tree: GrampsTree, person: GrampsPerson) {
	if (proofSlugsOf(tree, person).length) return "proof" as const;
	const statement = noteTexts(tree, person.noteHandles).some(
		(note) => note.type === "Proof statement",
	);
	return statement ? ("statement" as const) : ("none" as const);
}

function strongEnough(person: GrampsPerson) {
	const level = attributeLevel(person, PROOF_ATTRIBUTE);
	return level === "Proven" || level === "Probable";
}

/** Where the research on one person stands. */
function statusOf(
	indexed: Indexed,
	person: GrampsPerson,
	notes: NoteText[],
): ResearchStatus {
	const { tree } = indexed;
	const research = notes.filter((note) => note.type === "Research");
	const lifeResearched = person.tags.includes("Life story");
	const slugs = [
		...new Set(
			research
				.flatMap((note) => [...note.text.matchAll(LOG_SLUG)].map((m) => m[1]))
				.filter((slug): slug is string => Boolean(slug)),
		),
	].sort((a, b) => b.localeCompare(a));
	const logs = slugs
		.map((slug) => ({ slug, title: logDocument(slug)?.title ?? slug }))
		.filter((log) => log.title);
	const lineEnd = person.tags.includes("Immigrant")
		? ("immigrant" as const)
		: person.tags.includes("Brick wall")
			? ("brickWall" as const)
			: bloodParents(tree, person).length
				? ("parents" as const)
				: ("open" as const);
	const own = person.eventRefs
		.filter((ref) => ref.role === "Primary")
		.map((ref) => tree.events.get(ref.handle))
		.filter((event): event is GrampsEvent => event !== undefined);
	const carried = own.filter(
		(event) =>
			event.citationHandles.length > 0 &&
			event.citationHandles.every((handle) => {
				const citation = tree.citations.get(handle);
				const source = citation?.sourceHandle
					? tree.sources.get(citation.sourceHandle)
					: undefined;
				return CARRIED_SOURCES.some((title) => source?.title.startsWith(title));
			}),
	).length;
	const written = writtenCase(tree, person);
	const base = {
		written,
		lifeResearched,
		logs,
		lineEnd,
		carried,
		facts: own.length,
	};
	if (!indexed.direct.has(person.handle)) {
		return { kind: "collateral", doubtfulLink: null, ...base };
	}
	// Doubtful: a written case that is only Possible or Unproven, theirs or that
	// of anyone between them and the line's head.
	let doubtfulLink: ResearchStatus["doubtfulLink"] = null;
	let at: GrampsPerson | undefined = person;
	while (at) {
		if (!strongEnough(at) && writtenCase(tree, at) !== "none") {
			const link = personLink(indexed, at);
			doubtfulLink = { key: link.key, name: link.name };
			break;
		}
		const below: string | null =
			indexed.direct.get(at.handle)?.childHandle ?? null;
		at = below ? tree.people.get(below) : undefined;
	}
	const kind = doubtfulLink
		? "doubtful"
		: written === "none"
			? "noCase"
			: !lifeResearched
				? "lifeOpen"
				: lineEnd === "open"
					? "openEnd"
					: "done";
	return { kind, doubtfulLink, ...base };
}

/** The written proofs Gramps attaches to a person, by slug. */
function proofSlugsOf(tree: GrampsTree, person: GrampsPerson) {
	return person.objectHandles
		.map((handle) => tree.objects.get(handle))
		.filter((object) => object?.mime === "text/markdown")
		.map((object) => proofSlugOf(object?.src ?? ""))
		.filter((slug): slug is string => slug !== null);
}

/** Everyone with a page (not the living), for the search in the sidebar. */
export function searchIndex(): SearchEntry[] {
	const indexed = index();
	return [...indexed.tree.people.values()]
		.filter((person) => !person.private)
		.map((person) => {
			const summary = summarize(indexed, person);
			return {
				key: summary.key,
				name: summary.name,
				otherNames: person.names
					.slice(1)
					.map((name) =>
						[name.first, name.surnames.join(" ")].filter(Boolean).join(" "),
					),
				lifespan: lifespan(summary.born, summary.died),
				line: summary.line,
				direct: indexed.direct.has(person.handle),
			};
		});
}

/** A written proof, with the people Gramps attaches it to. */
export function proofDoc(slug: string): ProofDoc | null {
	const proof = proofDocument(slug);
	if (!proof) return null;
	const indexed = index();
	const people = [...indexed.tree.people.values()]
		.filter((person) => proofSlugsOf(indexed.tree, person).includes(slug))
		.map((person) => {
			const link = personLink(indexed, person);
			return { key: link.key, name: link.name, lifespan: link.lifespan };
		});
	return { slug, title: proof.title, blocks: proof.blocks, people };
}

/** A research log, with the people whose notes name it. */
export function logDoc(slug: string): ProofDoc | null {
	const log = logDocument(slug);
	if (!log) return null;
	const indexed = index();
	const needle = `research/log/${slug}.md`;
	const people = [...indexed.tree.people.values()]
		.filter(
			(person) =>
				!person.private &&
				noteTexts(indexed.tree, person.noteHandles).some((note) =>
					note.text.includes(needle),
				),
		)
		.map((person) => {
			const link = personLink(indexed, person);
			return { key: link.key, name: link.name, lifespan: link.lifespan };
		});
	return { slug, title: log.title, blocks: log.blocks, people };
}

export function mediaFile(objectId: string) {
	const indexed = index();
	const object = indexed.tree.objectsById.get(objectId);
	if (!object || !indexed.servableObjects.has(object.handle)) return null;
	return { path: mediaPathOf(indexed.tree, object.src), mime: object.mime };
}

/** A Gramps picture's URL for the story, or null when it can't be served. */
export function storyPhotoUrl(objectId: string) {
	return mediaFile(objectId) ? mediaUrl(objectId) : null;
}

/** A person for the story's margin: null for living people and unknown keys. */
export function storyPerson(key: string) {
	const found = findPerson(key);
	if (!found || found.person.private) return null;
	const summary = summarize(found.indexed, found.person);
	const line = summary.line
		? found.indexed.structure.lines.find((info) => info.id === summary.line)
		: undefined;
	return {
		key: summary.key,
		name: summary.name,
		lifespan: lifespan(summary.born, summary.died),
		photo: summary.photo,
		line: line ? `${line.name} line` : null,
	};
}

export function personLinks(keys: string[]): PersonLink[] {
	return keys.flatMap((key) => {
		const found = findPerson(key);
		return found ? [personLink(found.indexed, found.person)] : [];
	});
}
