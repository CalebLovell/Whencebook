import type { DocumentKind } from "~/lib/documents.ts";
import {
	type GrampsCitation,
	type GrampsObject,
	type GrampsTree,
	loadTree,
	mediaPathOf,
} from "~/lib/gramps.server.ts";
import { showRecentCensus } from "~/lib/manifest.server.ts";
import { PROOF_ATTRIBUTE } from "~/lib/proof.ts";
import { imageFileFilter } from "~/lib/structure.server.ts";

export interface DocumentRecord {
	object: GrampsObject;
	title: string;
	kind: DocumentKind;
	citations: GrampsCitation[];
	/** People by handle, each with the facts about them that rest on this image. */
	people: Map<string, Set<string>>;
	/** The page may list living people: show the scan, not what its citations say. */
	mayNameLiving: boolean;
}

interface DocumentIndex {
	byId: Map<string, DocumentRecord>;
	/** Object IDs of the images on each citation, by the citation's handle. */
	byCitation: Map<string, string[]>;
}

/** The folder a scan is filed in (`media/documents/<folder>/`) says what it is. */
const KIND_BY_FOLDER: Record<string, DocumentKind> = {
	census: "census",
	probate: "probate",
	land: "land",
	marriages: "marriage",
	vital: "vital",
	military: "military",
	church: "church",
	newspapers: "newspaper",
	books: "book",
};

const KIND_BY_SOURCE: [RegExp, DocumentKind][] = [
	[/census|slave schedule/i, "census"],
	[/\bwills?\b|probate|estate|administrat/i, "probate"],
	[/newspaper|obituar/i, "newspaper"],
	[
		/military|\bwars?\b|revolution|pension|draft|soldier|muster|\bdar\b|veteran|headstone application/i,
		"military",
	],
	[/marriage/i, "marriage"],
	[/church|parish|baptism|lutheran|quaker|friends/i, "church"],
	[/birth|death|vital|social security|find a grave|cemeter|burial/i, "vital"],
	[/deed|\bland\b|grant|patent|\btax/i, "land"],
	[/history of|genealog|memoir|chronicle/i, "book"],
];

/** A paper saved with someone's photos is told by its own name. */
const KIND_BY_NAME: [RegExp, DocumentKind][] = [
	[/\bcensus\b/i, "census"],
	[/\bobit/i, "newspaper"],
	[/marriage|wedding certificate/i, "marriage"],
	[/(birth|death) (certificate|record)/i, "vital"],
	[/service records?|pension|draft (card|registration)/i, "military"],
];

function kindOf(object: GrampsObject, sources: string[]): DocumentKind {
	const folder = /(?:^|\/)documents\/([^/]+)\//.exec(object.src)?.[1];
	const filed = folder ? KIND_BY_FOLDER[folder] : undefined;
	if (filed) return filed;
	if (sources.length === 0) {
		return (
			KIND_BY_NAME.find(([pattern]) => pattern.test(object.description))?.[1] ??
			"photo"
		);
	}
	const text = sources.join(" ");
	return KIND_BY_SOURCE.find(([pattern]) => pattern.test(text))?.[1] ?? "other";
}

/** A description that is only a file's path or a scan's number says nothing to a reader. */
function plainDescription(object: GrampsObject) {
	const { description } = object;
	return description.includes("/home/") ||
		description.startsWith("/") ||
		!/[A-Za-z]{3}/.test(description)
		? ""
		: description;
}

/** "Ancestry.com, Tennessee, Death Records, 1908-1958 (Provo, UT, USA: ...)" → the collection's own name. */
function shortSource(title: string) {
	return title.replace(/^Ancestry\.com, /, "").replace(/ \(.*\)\.?$/, "");
}

function citationUses(tree: GrampsTree) {
	const uses = new Map<string, [person: string, fact: string][]>();
	const add = (citations: string[], person: string | null, fact: string) => {
		if (!person) return;
		for (const citation of citations) {
			const known = uses.get(citation);
			if (known) known.push([person, fact]);
			else uses.set(citation, [[person, fact]]);
		}
	};
	for (const person of tree.people.values()) {
		add(person.citationHandles, person.handle, "");
		for (const attribute of person.attributes) {
			add(
				attribute.citationHandles,
				person.handle,
				attribute.type === PROOF_ATTRIBUTE ? "Our ancestor" : attribute.type,
			);
		}
		for (const ref of person.eventRefs) {
			const event = tree.events.get(ref.handle);
			if (event) add(event.citationHandles, person.handle, event.type);
		}
	}
	for (const family of tree.families.values()) {
		for (const handle of family.eventHandles) {
			const event = tree.events.get(handle);
			if (!event) continue;
			add(event.citationHandles, family.father, event.type);
			add(event.citationHandles, family.mother, event.type);
		}
		for (const [child, citations] of family.childCitations) {
			add(citations, child, "Parents");
			add(citations, family.father, "Child");
			add(citations, family.mother, "Child");
		}
	}
	return uses;
}

const LIFETIME = 90;

/** A census page of the last ninety years names whole households who may be living. */
function isRecentCensus(kind: DocumentKind, texts: string[]) {
	if (kind !== "census") return false;
	const since = new Date().getFullYear() - LIFETIME;
	return texts.some((text) => {
		const year = /^(?:Year: )?.{0,40}?\b(1[789]\d\d|20\d\d)\b(?!\s*[-–])/.exec(
			text,
		)?.[1];
		return year !== undefined && Number(year) > since;
	});
}

/**
 * Who is named beside a picture or scan, or null when the site leaves it out:
 * one tied to a living person, or a census page recent enough to list living
 * households. A family can choose to show its census pages all the same
 * (`preferences.show_recent_census`); the living are still never named.
 */
export function shownPeople<T>(
	people: Map<string, T>,
	scan: { census: boolean; recent: boolean; showRecentCensus: boolean },
	isLiving: (person: string) => boolean,
): { people: Map<string, T>; mayNameLiving: boolean } | null {
	const shown = new Map([...people].filter(([person]) => !isLiving(person)));
	const mayNameLiving = scan.recent || shown.size < people.size;
	if (mayNameLiving && !(scan.census && scan.showRecentCensus)) return null;
	return { people: shown, mayNameLiving };
}

const indexes = new WeakMap<GrampsTree, DocumentIndex>();

/** Every picture and scan the site may show (see `shownPeople`). */
export function documentIndex(): DocumentIndex {
	const tree = loadTree();
	const known = indexes.get(tree);
	if (known) return known;

	const isShowable = imageFileFilter(tree);
	const uses = citationUses(tree);
	const draft = new Map<
		string,
		{ citations: GrampsCitation[]; people: Map<string, Set<string>> }
	>();
	const entry = (handle: string) => {
		const existing = draft.get(handle);
		if (existing) return existing;
		const created = { citations: [], people: new Map<string, Set<string>>() };
		draft.set(handle, created);
		return created;
	};
	const link = (object: string, person: string, fact: string) => {
		const { people } = entry(object);
		const facts = people.get(person) ?? new Set<string>();
		if (fact) facts.add(fact);
		people.set(person, facts);
	};
	for (const person of tree.people.values()) {
		for (const object of person.objectHandles) link(object, person.handle, "");
		for (const ref of person.eventRefs) {
			const event = tree.events.get(ref.handle);
			for (const object of event?.objectHandles ?? []) {
				link(object, person.handle, event?.type ?? "");
			}
		}
	}
	for (const citation of tree.citations.values()) {
		for (const object of citation.objectHandles) {
			entry(object).citations.push(citation);
			for (const [person, fact] of uses.get(citation.handle) ?? []) {
				link(object, person, fact);
			}
		}
	}

	const byId = new Map<string, DocumentRecord>();
	const byCitation = new Map<string, string[]>();
	for (const [handle, { citations, people }] of draft) {
		const object = tree.objects.get(handle);
		if (!object || !isShowable(object)) continue;
		const sources = citations
			.map((citation) => tree.sources.get(citation.sourceHandle ?? "")?.title)
			.filter((title): title is string => Boolean(title));
		const kind = kindOf(object, sources);
		const shown = shownPeople(
			people,
			{
				census: kind === "census",
				recent: isRecentCensus(kind, [
					object.description,
					...sources,
					...citations.map(({ page }) => page),
				]),
				showRecentCensus: showRecentCensus(),
			},
			(key) => tree.people.get(key)?.private === true,
		);
		if (!shown) continue;
		byId.set(object.id, {
			object,
			title:
				plainDescription(object) || shortSource(sources[0] ?? "") || "Untitled",
			kind,
			citations,
			...shown,
		});
		for (const citation of citations) {
			const ids = byCitation.get(citation.handle);
			if (ids) ids.push(object.id);
			else byCitation.set(citation.handle, [object.id]);
		}
	}
	const built = { byId, byCitation };
	indexes.set(tree, built);
	return built;
}

export function documentFile(objectId: string) {
	const record = documentIndex().byId.get(objectId);
	if (!record) return null;
	return {
		path: mediaPathOf(loadTree(), record.object.src),
		mime: record.object.mime,
	};
}
