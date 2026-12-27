import {
	isSlaveSchedule,
	MILITARY_TYPE,
	TRAVEL_TYPES,
	WORK_TYPES,
} from "~/lib/event-kinds.ts";
import { home } from "~/lib/manifest.server.ts";
import type { Markers } from "~/lib/markers.ts";
import { peopleCount, peopleCountIn, serviceLabel } from "~/lib/markers.ts";
import { isBlood } from "~/lib/structure.server.ts";

// A short life story written from the tree's own events. It only says what
// the tree records, so it stays in step with the research without anyone
// rewriting it.

export interface BioEvent {
	type: string;
	date: string;
	place: string;
	description: string;
}

export interface BioInput {
	name: string;
	sex: "M" | "F" | "U";
	birth: BioEvent | null;
	death: BioEvent | null;
	burial: { cemetery: string; place: string } | null;
	father: string | null;
	mother: string | null;
	marriages: {
		spouse: string | null;
		date: string;
		place: string;
		children: {
			name: string;
			year: number | null;
			sex: "M" | "F" | "U";
			/** Living (Private): counted, never named. */
			living: boolean;
			/** How the child is tied to this person: Birth, Stepchild, Adopted, Foster. */
			relation: string;
		}[];
	}[];
	events: BioEvent[];
	immigrant: boolean;
	markers: Markers;
}

const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)";
const FULL_DATE = new RegExp(`^\\d{1,2} ${MONTH} \\d{3,4}$`);

/** "7 Jan 1858" → "on 7 Jan 1858", "abt 1715" → "about 1715". */
export function datePhrase(date: string): string {
	const value = date.trim();
	if (!value) return "";
	const qualified = /^(est|calc|abt|bef|aft)\s+(.+)$/.exec(value);
	if (qualified) {
		const [, qualifier, rest = ""] = qualified;
		const inner = datePhrase(rest).replace(/^(on|in|about) /, "");
		if (qualifier === "bef") return `before ${inner}`;
		if (qualifier === "aft") return `after ${inner}`;
		return `about ${inner}`;
	}
	const between = /^bet (.+) and (.+)$/.exec(value);
	if (between) return `between ${between[1]} and ${between[2]}`;
	const span = /^(.+) to (.+)$/.exec(value);
	if (span) return `from ${span[1]} to ${span[2]}`;
	if (FULL_DATE.test(value)) return `on ${value}`;
	return `in ${value}`;
}

function shortPlace(place: string) {
	return place.replace(/, USA$/, "").trim();
}

function yearIn(text: string) {
	const match = /(\d{4})/.exec(text);
	return match ? Number(match[1]) : null;
}

/** "1883 to 1884" → "1883–1884"; a single date → its year. */
function yearSpan(text: string) {
	const years = [...new Set(text.match(/\d{4}/g) ?? [])];
	if (years.length === 0) return "";
	return years.length > 1 ? `${years[0]}–${years.at(-1)}` : (years[0] ?? "");
}

function sentence(text: string) {
	const trimmed = text.trim().replace(/\s+/g, " ").replace(/\.;/g, ";");
	if (!trimmed) return "";
	const capital = trimmed[0]?.toUpperCase() + trimmed.slice(1);
	return /[.!?…]$/.test(capital) ? capital : `${capital}.`;
}

function joinList(items: string[]) {
	if (items.length <= 1) return items.join("");
	return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/**
 * Long descriptions are cut at a colon, or at a word near 220 characters.
 * Sentences about a photo ("The picture shows …") are left out: some
 * descriptions came from photo captions.
 */
function trimDescription(text: string) {
	let value = text
		.replace(/\s+/g, " ")
		.trim()
		.split(/(?<=[.!?])\s+/)
		.filter(
			(part) => !/\b(picture|photo|photograph)\b|\bfrom left\b/i.test(part),
		)
		.join(" ");
	// A description written as sentences is told whole (up to a long limit).
	if (isSentence(value)) {
		return value.length > 600
			? `${value.slice(0, 600).replace(/\s+\S*$/, "")}…`
			: value;
	}
	if (value.length > 140 && value.includes(": ")) {
		value = value.slice(0, value.indexOf(": "));
	}
	if (value.length > 220) {
		value = `${value.slice(0, 220).replace(/\s+\S*$/, "")}…`;
	}
	return value;
}

/** A description already written as a sentence (not "Label: text"). */
function isSentence(text: string) {
	// "Of Albemarle County: bought …" is a label, not a sentence; "In 1850
	// he enslaved 3 people: …" is a sentence.
	const label = /^([^.:]{1,40}): /.exec(text)?.[1];
	return FULL_SENTENCE.test(text) && !(label && label.split(/\s+/).length <= 3);
}

/** Descriptions that are already sentences about the person. */
const FULL_SENTENCE =
	/^(He|She|His|Her|They|In|On|From|By|After|Before|During|Early|Late|When|While)\b|\b(was|were|is|served|enlisted|registered|represented|received|owned|volunteered|applied|arrived|departed|sailed|appointed|lived|bought|sold|moved|worked|farmed|led|fought|married|joined)\b/;

const EVENT_LABEL: Record<string, string> = {
	Occupation: "Work",
	Education: "Schooling",
	Graduation: "Schooling",
	"Military Service": "Military service",
	Property: "Land",
	Probate: "Estate",
	Will: "Will",
	Naturalization: "Naturalization",
	Elected: "Public office",
	Religion: "Faith",
	Retirement: "Retired",
	Ordination: "Ordination",
	Court: "Court",
	"Medical Information": "Health",
	"Tax list": "Taxes",
};

/** Where someone lived; a description written as a sentence is told in full. */
const HOME_EVENTS = new Set(["Residence", "Census"]);

/** "son"/"daughter"/"child", with the step, adopted or foster word in front. */
const RELATION_WORD: Record<string, string> = {
	Stepchild: "step",
	Adopted: "adopted ",
	Foster: "foster ",
	Sponsored: "sponsored ",
};

/** "a" or "an", by the word that follows. */
function article(word: string) {
	return /^[aeiou]/i.test(word) ? "an" : "a";
}

function kindOf(sex: string | undefined, relation: string, plural = false) {
	const word =
		sex === "M"
			? "son"
			: sex === "F"
				? "daughter"
				: plural
					? "children"
					: "child";
	const prefix = RELATION_WORD[relation] ?? "";
	return `${prefix}${plural && word !== "children" ? `${word}s` : word}`;
}

/**
 * "They had a son, John (1801)." or "Their children included Mary (1763), …".
 * `they`/`their` change the subject for children with no other parent in the
 * tree ("He also had …", "His other children included …"). A child who is not
 * this person's by blood is told as a stepchild or an adopted child, never
 * folded in with the rest: the website says what the tree says.
 */
export function childrenSentence(
	children: BioInput["marriages"][number]["children"],
	they = "They",
	their = "Their",
) {
	if (!children.length) return "";
	const blood = children.filter((child) => isBlood(child.relation));
	const groups = new Map<string, typeof children>();
	for (const child of children) {
		if (isBlood(child.relation)) continue;
		groups.set(child.relation, [...(groups.get(child.relation) ?? []), child]);
	}
	const sentence = (group: typeof children, relation: string) => {
		const named = [...group]
			.filter((child) => !child.living)
			.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999))
			.map((child) =>
				child.year ? `${child.name} (${child.year})` : child.name,
			);
		if (!named.length) {
			const kind = kindOf(group[0]?.sex, relation);
			return group.length === 1
				? ` ${they} had ${article(kind)} ${kind}.`
				: ` ${they} had ${group.length} ${kindOf(undefined, relation, true)}.`;
		}
		if (group.length === 1) {
			const kind = kindOf(group[0]?.sex, relation);
			return ` ${they} had ${article(kind)} ${kind}, ${named[0]}.`;
		}
		return ` ${their} ${kindOf(undefined, relation, true)} included ${joinList(named)}.`;
	};
	return [
		blood.length ? sentence(blood, "Birth") : "",
		...[...groups].map(([relation, group]) => sentence(group, relation)),
	].join("");
}

/** Told after the death: what became of the estate. */
const AFTER_DEATH = new Set(["Probate"]);

/** A sentence and the year it belongs to (null: undated, told last). */
interface Told {
	year: number | null;
	text: string;
}

/** Journeys of someone born here (an immigrant's crossing is told above). */
const TRAVEL = TRAVEL_TYPES;

export function writeBio(input: BioInput): string[] {
	const he = input.sex === "M" ? "he" : input.sex === "F" ? "she" : "they";
	const He = he[0]?.toUpperCase() + he.slice(1);
	const his = input.sex === "M" ? "his" : input.sex === "F" ? "her" : "their";
	const was = he === "they" ? "were" : "was";
	const child =
		input.sex === "M" ? "son" : input.sex === "F" ? "daughter" : "child";

	// Birth, parents and the crossing, told as the tree has them. How sure we
	// are of each belongs on the proofs and sources, never in the story.
	const first: string[] = [];
	const bornWhen = datePhrase(input.birth?.date ?? "");
	const birthPlace = shortPlace(input.birth?.place ?? "");
	const bornWhere = birthPlace ? ` in ${birthPlace}` : "";
	const parents = [input.father, input.mother].filter(Boolean) as string[];
	const parentText = parents.length
		? `, the ${child} of ${parents.join(" and ")}`
		: "";

	if (bornWhen || bornWhere) {
		const verb = input.birth?.type === "Birth" ? "born" : "baptized";
		first.push(
			`${input.name} was ${verb}${bornWhen ? ` ${bornWhen}` : ""}${bornWhere}${parentText}.`,
		);
	} else if (parentText) {
		first.push(`${input.name} was the ${child} of ${parents.join(" and ")}.`);
	}

	const origin = input.markers.origin;
	const homeName = home().name;
	if (input.immigrant) {
		const from = origin?.country ? ` from ${origin.country}` : "";
		if (origin?.arrived && !origin.arrivedBy) {
			first.push(`${He} came to ${homeName}${from} in ${origin.arrived}.`);
		} else if (origin?.arrived) {
			first.push(
				`${He} came to ${homeName}${from} and ${was} here by ${origin.arrived}.`,
			);
		} else {
			first.push(`${He} came to ${homeName}${from}.`);
		}
	}

	// Where they lived, in order, from residences and censuses.
	const seen = new Set<string>();
	const lived: string[] = [];
	for (const event of input.events) {
		if (!HOME_EVENTS.has(event.type) || !event.place) continue;
		if (isSentence(event.description.trim())) continue;
		const place = shortPlace(event.place);
		if (seen.has(place) || place === shortPlace(input.birth?.place ?? "")) {
			continue;
		}
		seen.add(place);
		const years = yearSpan(event.date);
		lived.push(years ? `${place} (${years})` : place);
	}
	if (lived.length) {
		const more = lived.length > 4 ? " and elsewhere" : "";
		first.push(`${He} lived in ${joinList(lived.slice(0, 4))}${more}.`);
	}

	const family: string[] = [];

	// Marriages and children.
	const ordinal = ["first", "second", "third", "fourth"];
	const role =
		input.sex === "F" ? "husband" : input.sex === "M" ? "wife" : "spouse";
	// In date order: the tree's family list isn't always.
	const sorted = [...input.marriages].sort(
		(a, b) => (yearIn(a.date) ?? 9999) - (yearIn(b.date) ?? 9999),
	);
	// A family with no spouse, date or place is children whose other parent
	// isn't known, not a marriage: told after the marriages.
	const unpartnered = (m: (typeof sorted)[number]) =>
		!m.spouse && !m.date && !m.place;
	const marriages = sorted.filter((m) => !unpartnered(m));
	marriages.forEach((marriage, index) => {
		const spouse = marriage.spouse ?? "";
		const when = [
			datePhrase(marriage.date),
			marriage.place ? `in ${shortPlace(marriage.place)}` : "",
		]
			.filter(Boolean)
			.join(" ");
		const who = !spouse
			? ""
			: marriages.length > 1
				? ` ${his} ${ordinal[index] ?? "next"} ${role}, ${spouse}${when ? "," : ""}`
				: ` ${spouse}`;
		const age = ageAt(input, marriage.date);
		family.push(
			`${He} married${who}${when ? ` ${when}` : ""}${age}.${childrenSentence(marriage.children)}`,
		);
	});
	for (const other of sorted.filter(unpartnered)) {
		const also = marriages.length > 0;
		const text = childrenSentence(
			other.children,
			also ? `${He} also` : He,
			also
				? `${his[0]?.toUpperCase()}${his.slice(1)} other`
				: `${his[0]?.toUpperCase()}${his.slice(1)}`,
		).trim();
		if (text) family.push(text);
	}

	// Work, schooling, service, land and estate, in the records' own words.
	const second: string[] = [];
	const described = input.events.filter(
		(event) =>
			(EVENT_LABEL[event.type] && event.description.trim()) ||
			(HOME_EVENTS.has(event.type) && isSentence(event.description.trim())),
	);
	// In date order, so journeys fall between the work they came with.
	const dated: Told[] = [];
	// What happened to the estate is told after the death.
	const afterDeath: Told[] = [];
	for (const event of described) {
		const told = AFTER_DEATH.has(event.type) ? afterDeath : dated;
		const text = trimDescription(event.description).replace(/\.$/, "");
		const years = /\d{4}/.test(text) ? "" : yearSpan(event.date);
		const year = yearIn(event.date);
		if (isSentence(text)) {
			told.push({ year, text: sentence(text) });
		} else if (event.type === "Ordination" && /^ordained/i.test(text)) {
			told.push({
				year,
				text: sentence(`${text}${years ? ` (${years})` : ""}`),
			});
		} else {
			told.push({
				year,
				text: `${EVENT_LABEL[event.type]}${years ? ` (${years})` : ""}: ${sentence(text)}`,
			});
		}
	}
	if (!input.immigrant) dated.push(...travel(input, He));
	// Slave schedules, in date order with the rest of the life: told from the
	// event, never with the schedule's name.
	for (const event of input.events) {
		if (!isSlaveSchedule(event)) continue;
		const year = yearIn(event.date);
		const text = event.description.trim();
		if (isSentence(text)) continue; // told with the other described events
		const count = peopleCountIn(text);
		dated.push({
			year,
			text: `${year ? `In ${year} ` : ""}${he} enslaved ${count ? peopleCount(count) : "people"}.`.replace(
				/^./,
				(c) => c.toUpperCase(),
			),
		});
	}
	dated.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
	// The same fact recorded twice (two event types, one description) is told once.
	second.push(...new Set(dated.map((told) => told.text)));
	const militaryDescribed = described.some(
		(event) => event.type === MILITARY_TYPE,
	);
	if (!militaryDescribed && input.markers.service.length) {
		const wars = [
			...new Set(
				input.markers.service
					.filter((service) => service.war !== "other")
					.map(serviceLabel),
			),
		];
		second.push(
			wars.length
				? `${He} served in the ${joinList(wars)}.`
				: `${He} ${was === "were" ? "have" : "has"} a military record.`,
		);
	}
	if (
		input.markers.clergy &&
		!described.some((event) => WORK_TYPES.has(event.type))
	) {
		second.push(`${He} ${was} a minister.`);
	}

	// Death and burial.
	const third: string[] = [];
	const diedWhen = datePhrase(input.death?.date ?? "");
	const diedWhere = input.death?.place
		? ` in ${shortPlace(input.death.place)}`
		: "";
	const age = ageAtDeath(input);
	if (diedWhen || diedWhere) {
		third.push(
			`${He} died ${diedWhen}${diedWhere}${age}.`.replace("died  ", "died "),
		);
	}
	if (input.burial) {
		const { cemetery, place } = input.burial;
		const where =
			cemetery && !place.startsWith(cemetery)
				? `${cemetery}, ${place}`
				: place || cemetery;
		if (where) third.push(`${He} ${was} buried in ${shortPlace(where)}.`);
	}

	afterDeath.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
	third.push(...new Set(afterDeath.map((told) => told.text)));

	// Paragraphs by stage of life: origins, family, a working life, the end.
	return [first, family, second, third]
		.map((part) => part.join(" "))
		.filter(Boolean);
}

/**
 * Journeys, in date order: "He went to Belgian Congo in 1930
 * (traveling by ship …). He left from Kestrel on 3 May 1911." One
 * sentence per journey; a description that is already a sentence is told as
 * it stands.
 */
function travel(input: BioInput, He: string): Told[] {
	const out: Told[] = [];
	const told = new Set<string>();
	for (const event of input.events) {
		if (!event || !TRAVEL.has(event.type)) continue;
		const text = trimDescription(event.description).replace(/\.$/, "");
		const place = shortPlace(event.place);
		const when = datePhrase(event.date);
		if (text && isSentence(text)) {
			out.push({ year: yearIn(event.date), text: sentence(text) });
			continue;
		}
		if (!place) continue;
		const key = `${place}|${yearIn(event.date)}`;
		if (told.has(key)) continue;
		told.add(key);
		// Census-style or "Recorded as …" descriptions add nothing to a sentence.
		const detail =
			/^(age|relation|marital|recorded as)\b/i.test(text) || !text
				? ""
				: ` (${/^\w+ing\b/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text})`;
		const verb =
			event.type === "Arrival" ? `arrived at ${place}` : `left from ${place}`;
		out.push({
			year: yearIn(event.date),
			text: `${He} ${verb}${when ? ` ${when}` : ""}${detail}.`,
		});
	}
	return out;
}

/** ", aged 24" when both years are known exactly enough. */
function ageAt(input: BioInput, date: string) {
	const born = input.birth?.type === "Birth" ? input.birth.date : "";
	const bornYear = yearIn(born);
	const atYear = yearIn(date);
	const vague = /^(bef|aft|bet|est|calc|abt)/;
	if (bornYear === null || atYear === null || atYear < bornYear) return "";
	if (vague.test(born) || vague.test(date)) return "";
	if (FULL_DATE.test(born) && FULL_DATE.test(date)) {
		const age =
			(new Date(date).getTime() - new Date(born).getTime()) /
			(365.2425 * 24 * 3600 * 1000);
		return Number.isFinite(age) ? `, aged ${Math.floor(age)}` : "";
	}
	return "";
}

function ageAtDeath(input: BioInput) {
	const born = input.birth?.type === "Birth" ? input.birth.date : "";
	const died = input.death?.date ?? "";
	const bornYear = yearIn(born);
	const diedYear = yearIn(died);
	if (bornYear === null || diedYear === null || diedYear < bornYear) return "";
	if (FULL_DATE.test(born) && FULL_DATE.test(died)) {
		const age =
			(new Date(died).getTime() - new Date(born).getTime()) /
			(365.2425 * 24 * 3600 * 1000);
		if (Number.isFinite(age)) return `, aged ${Math.floor(age)}`;
	}
	if (
		/^(bef|aft|bet|est|calc|abt)/.test(born) ||
		/^(bef|aft|bet|est|calc|abt)/.test(died)
	) {
		return "";
	}
	return `, aged about ${diedYear - bornYear}`;
}
