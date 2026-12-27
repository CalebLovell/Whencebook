import { formatDate, sortKeyOf, yearOf } from "~/lib/dates.ts";
import { documentIndex } from "~/lib/document-index.server.ts";
import {
	CROSSING_TYPES,
	isSlaveSchedule,
	MILITARY_TYPE,
} from "~/lib/event-kinds.ts";
import { personName } from "~/lib/family.server.ts";
import type {
	GrampsEvent,
	GrampsPerson,
	GrampsTree,
} from "~/lib/gramps.server.ts";
import { home } from "~/lib/manifest.server.ts";
import { warOf } from "~/lib/markers.server.ts";
import { WAR_LABEL } from "~/lib/markers.ts";
import { index } from "~/lib/structure.server.ts";
import type { TimelineEntry, TimelineTopic } from "~/lib/timeline.ts";

const TOPIC_BY_TYPE: Record<string, TimelineTopic> = {
	Marriage: "marriage",
	"Marriage Banns": "marriage",
	"Marriage License": "marriage",
	"Marriage Contract": "marriage",
	Divorce: "marriage",
	Occupation: "calling",
	Ordination: "calling",
	Religion: "calling",
	Elected: "calling",
	Retirement: "calling",
	Education: "calling",
	Graduation: "calling",
	Degree: "calling",
	Confirmation: "calling",
	Property: "property",
	Probate: "property",
	Will: "property",
	Court: "property",
	"Tax list": "property",
	Residence: "home",
	Census: "home",
	Birth: "vital",
	Baptism: "vital",
	Christening: "vital",
	Death: "vital",
	Burial: "vital",
	"Cause Of Death": "vital",
};

function topicOf(event: GrampsEvent): TimelineTopic {
	if (CROSSING_TYPES.has(event.type)) return "crossing";
	if (event.type === MILITARY_TYPE) return "military";
	return TOPIC_BY_TYPE[event.type] ?? "other";
}

/** The first of several people carries the verb's number: "was" or "were". */
function actionOf(event: GrampsEvent, people: number) {
	const was = people > 1 ? "were" : "was";
	const year = yearOf(event.date);
	if (isSlaveSchedule(event)) return "held people in slavery";
	switch (event.type) {
		case "Immigration":
			return `came to ${home().name}`;
		case "Arrival":
			return "arrived by ship";
		case "Emigration":
		case "Departure":
			return "set out";
		case "Marriage":
			return people > 1 ? "were married" : "married";
		case "Marriage License":
			return "took out a marriage license";
		case "Marriage Banns":
			return "had their banns read";
		case "Divorce":
			return people > 1 ? "were divorced" : "divorced";
		case "Birth":
			return `${was} born`;
		case "Baptism":
		case "Christening":
			return `${was} baptized`;
		case "Death":
			return "died";
		case "Burial":
			return `${was} buried`;
		case "Census":
			return `${was} in the ${year} census`;
		case "Ordination":
			return `${was} ordained`;
		case "Naturalization":
			return `${was} naturalized`;
		case "Graduation":
			return "graduated";
		case "Retirement":
			return "retired";
		case MILITARY_TYPE: {
			const war = warOf(event.description, year);
			return war && war !== "other" ? WAR_LABEL[war] : "Military record";
		}
		default:
			return event.type;
	}
}

interface Draft {
	event: GrampsEvent;
	year: number;
	documents: string[];
	people: Map<string, { person: GrampsPerson; text: string }>;
}

/** Everyone who shared a journey, or a household on one census page, is told together. */
function groupKey(event: GrampsEvent, documents: string[]) {
	const when = event.date ? formatDate(event.date) : "";
	if (CROSSING_TYPES.has(event.type) && event.placeHandle) {
		return [event.type, when, event.placeHandle, event.description].join("|");
	}
	if (
		event.type === "Census" &&
		documents.length > 0 &&
		!isSlaveSchedule(event)
	) {
		return ["Census", when, event.placeHandle, documents.join(",")].join("|");
	}
	return event.handle;
}

function eventHandlesOf(tree: GrampsTree, person: GrampsPerson) {
	return [
		...person.eventRefs
			.filter((ref) => ref.role === "Primary")
			.map((ref) => ref.handle),
		...person.parentIn.flatMap(
			(handle) => tree.families.get(handle)?.eventHandles ?? [],
		),
	];
}

/** Every dated event of the direct ancestors, oldest first. */
export function timeline(): TimelineEntry[] {
	const { tree, direct } = index();
	const { byCitation } = documentIndex();
	const familyByEvent = new Map(
		[...tree.families.values()].flatMap((family) =>
			family.eventHandles.map((handle) => [handle, family] as const),
		),
	);
	const drafts = new Map<string, Draft>();
	for (const handle of direct.keys()) {
		const ancestor = tree.people.get(handle);
		if (!ancestor || ancestor.private) continue;
		for (const eventHandle of eventHandlesOf(tree, ancestor)) {
			const event = tree.events.get(eventHandle);
			const year = yearOf(event?.date ?? null);
			if (!event || year === null) continue;
			const family = familyByEvent.get(eventHandle);
			const couple = family
				? [family.father, family.mother]
						.map((spouse) => tree.people.get(spouse ?? ""))
						.filter((spouse) => spouse !== undefined)
				: [ancestor];
			if (couple.some((person) => person.private)) continue;
			const documents = [
				...new Set(
					event.citationHandles.flatMap(
						(citation) => byCitation.get(citation) ?? [],
					),
				),
			].sort();
			const key = groupKey(event, documents);
			const draft = drafts.get(key) ?? {
				event,
				year,
				documents,
				people: new Map(),
			};
			for (const person of couple) {
				if (!draft.people.has(person.handle)) {
					draft.people.set(person.handle, {
						person,
						text: event.description.trim(),
					});
				}
			}
			drafts.set(key, draft);
		}
	}
	return [...drafts.values()]
		.sort(
			(a, b) =>
				a.year - b.year ||
				sortKeyOf(a.event.date).localeCompare(sortKeyOf(b.event.date)),
		)
		.map(({ event, year, documents, people }) => ({
			id: event.id,
			type: isSlaveSchedule(event) ? "Slave schedule" : event.type,
			topic: topicOf(event),
			year,
			date: formatDate(event.date),
			action: actionOf(event, people.size),
			place: tree.places.get(event.placeHandle ?? "")?.title ?? "",
			people: [...people.values()].map(({ person, text }) => ({
				key: person.id,
				name: personName(person),
				line: direct.get(person.handle)?.line ?? null,
				proof: direct.get(person.handle)?.proof ?? null,
				text,
			})),
			documents,
		}));
}
