import { formatDate, yearOf } from "~/lib/dates.ts";
import {
	type DocumentRecord,
	documentIndex,
} from "~/lib/document-index.server.ts";
import type { DocumentDetail, DocumentSummary } from "~/lib/documents.ts";
import { personLink } from "~/lib/family.server.ts";
import type { GrampsPerson } from "~/lib/gramps.server.ts";
import { type Indexed, index } from "~/lib/structure.server.ts";

function peopleOf(indexed: Indexed, record: DocumentRecord) {
	return [...record.people]
		.map(([handle, facts]) => ({
			person: indexed.tree.people.get(handle),
			facts,
		}))
		.filter(
			(entry): entry is { person: GrampsPerson; facts: Set<string> } =>
				entry.person !== undefined,
		)
		.map(({ person, facts }) => ({
			line: indexed.direct.get(person.handle)?.line ?? null,
			facts: [...facts],
			...personLink(indexed, person),
		}))
		.sort((a, b) => Number(b.direct) - Number(a.direct));
}

function notesOf(indexed: Indexed, record: DocumentRecord) {
	const notes = record.object.noteHandles
		.map((handle) => indexed.tree.notes.get(handle))
		.filter((note) => note !== undefined);
	const texts = (wanted: (type: string) => boolean) =>
		notes
			.filter((note) => wanted(note.type))
			.map((note) => note.text.trim())
			.filter(Boolean);
	return {
		summary: texts((type) => type === "Summary"),
		transcript: texts((type) => type === "Transcript"),
		notes: texts((type) => type !== "Summary" && type !== "Transcript"),
	};
}

/** The image's own date, or the one its citation's page starts with ("1860 census, ..."). */
function dateOf(record: DocumentRecord) {
	const { date } = record.object;
	if (date) return { date: formatDate(date), year: yearOf(date) };
	for (const { page } of record.citations) {
		const written = /^(?:Year: )?(1[5-9]\d\d)\b/.exec(page)?.[1];
		if (written) return { date: written, year: Number(written) };
	}
	return { date: "", year: null };
}

/** Citations of a page that may list the living go without their text, each source once. */
function citationsOf(indexed: Indexed, record: DocumentRecord) {
	const shown = new Map<
		string,
		{ title: string; page: string; confidence: number }
	>();
	for (const citation of record.citations) {
		const title =
			indexed.tree.sources.get(citation.sourceHandle ?? "")?.title ??
			"Untitled source";
		const page = record.mayNameLiving ? "" : citation.page;
		const key = record.mayNameLiving ? title : citation.handle;
		if (!shown.has(key)) {
			shown.set(key, { title, page, confidence: citation.confidence });
		}
	}
	return [...shown.values()];
}

/** Every picture and scan, oldest first and the undated last. */
export function listDocuments(): DocumentSummary[] {
	const indexed = index();
	return [...documentIndex().byId.values()]
		.map((record): DocumentSummary => {
			const people = peopleOf(indexed, record);
			const { summary, transcript } = notesOf(indexed, record);
			const lines = people.flatMap(({ line }) => (line ? [line] : []));
			return {
				id: record.object.id,
				title: record.title,
				kind: record.kind,
				...dateOf(record),
				lines: [...new Set(lines)],
				people: people.map(({ key, name }) => ({ key, name })),
				transcribed: transcript.length > 0,
				text: [
					record.title,
					...people.map(({ name }) => name),
					...citationsOf(indexed, record).flatMap(({ title, page }) => [
						title,
						page,
					]),
					...summary,
					...transcript,
				]
					.join(" ")
					.toLowerCase(),
			};
		})
		.sort(
			(a, b) =>
				(a.year ?? Number.POSITIVE_INFINITY) -
					(b.year ?? Number.POSITIVE_INFINITY) ||
				a.title.localeCompare(b.title, undefined, { numeric: true }) ||
				a.id.localeCompare(b.id),
		);
}

export function documentDetail(id: string): DocumentDetail | null {
	const record = documentIndex().byId.get(id);
	if (!record) return null;
	const indexed = index();
	return {
		id,
		title: record.title,
		kind: record.kind,
		date: dateOf(record).date,
		people: peopleOf(indexed, record).map(
			({ key, name, lifespan, direct, facts }) => ({
				key,
				name,
				lifespan,
				direct,
				facts,
			}),
		),
		citations: citationsOf(indexed, record),
		...notesOf(indexed, record),
	};
}
