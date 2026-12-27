import { z } from "zod";
import { type LineId, lineIdSchema } from "~/lib/lines.ts";

// Every picture and scan in the tree: photos linked from people, and scans of
// records linked from the citations they show.

export const DOCUMENT_KINDS = [
	"photo",
	"census",
	"probate",
	"land",
	"marriage",
	"vital",
	"military",
	"church",
	"newspaper",
	"book",
	"other",
] as const;
export const documentKindSchema = z.enum(DOCUMENT_KINDS);
export type DocumentKind = z.infer<typeof documentKindSchema>;

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
	photo: "Photos and papers",
	census: "Census",
	probate: "Wills and estates",
	land: "Land and tax",
	marriage: "Marriages",
	vital: "Births and deaths",
	military: "Military",
	church: "Church",
	newspaper: "Newspapers",
	book: "Books",
	other: "Other records",
};

export const documentIdSchema = z.string().regex(/^O\d+$/);

export const documentSummarySchema = z.object({
	id: documentIdSchema,
	title: z.string(),
	kind: documentKindSchema,
	date: z.string(),
	year: z.number().nullable(),
	lines: z.array(lineIdSchema),
	/** Direct ancestors first. */
	people: z.array(z.object({ key: z.string(), name: z.string() })),
	transcribed: z.boolean(),
	/** What the search box looks through, lower-case. */
	text: z.string(),
});
export type DocumentSummary = z.infer<typeof documentSummarySchema>;

export const documentDetailSchema = z.object({
	id: documentIdSchema,
	title: z.string(),
	kind: documentKindSchema,
	date: z.string(),
	people: z.array(
		z.object({
			key: z.string(),
			name: z.string(),
			lifespan: z.string(),
			direct: z.boolean(),
			/** The facts about them that rest on this record. */
			facts: z.array(z.string()),
		}),
	),
	citations: z.array(
		z.object({
			title: z.string(),
			page: z.string(),
			confidence: z.number(),
		}),
	),
	summary: z.array(z.string()),
	transcript: z.array(z.string()),
	notes: z.array(z.string()),
});
export type DocumentDetail = z.infer<typeof documentDetailSchema>;

export const documentFiltersSchema = z.object({
	lines: z.string().optional().catch(undefined),
	kind: documentKindSchema.optional().catch(undefined),
	q: z.string().default("").catch(""),
	person: z
		.string()
		.regex(/^I\d+$/)
		.optional()
		.catch(undefined),
});
export type DocumentFilters = z.infer<typeof documentFiltersSchema>;

/** `lines` is null when every line is chosen: documents of people off the lines show too. */
export function filterDocuments(
	documents: DocumentSummary[],
	{
		lines,
		kind,
		q,
		person,
	}: Omit<DocumentFilters, "lines"> & { lines: LineId[] | null },
) {
	const words = q.toLowerCase().split(/\s+/).filter(Boolean);
	return documents.filter(
		(document) =>
			(!kind || document.kind === kind) &&
			(!lines || document.lines.some((line) => lines.includes(line))) &&
			(!person || document.people.some(({ key }) => key === person)) &&
			words.every((word) => document.text.includes(word)),
	);
}
