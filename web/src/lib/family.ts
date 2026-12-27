import { z } from "zod";
import { lineIdSchema } from "~/lib/lines.ts";
import { markersSchema } from "~/lib/markers.ts";
import { personKeySchema } from "~/lib/person-key.ts";
import { proofLevelSchema } from "~/lib/proof.ts";
import { researchSchema } from "~/lib/research.ts";

/** A person a chart can start from instead of the chosen lines. */
export const chartRootSchema = personKeySchema;

export const sexSchema = z.enum(["M", "F", "U"]);

export const personSummarySchema = z.object({
	key: z.string(),
	/** Living people (Private in Gramps) are drawn on charts but have no page. */
	hasPage: z.boolean(),
	name: z.string(),
	shortName: z.string(),
	surname: z.string(),
	sex: sexSchema,
	born: z.string(),
	died: z.string(),
	birthPlace: z.string(),
	deathPlace: z.string(),
	photo: z.string().nullable(),
	line: lineIdSchema.nullable(),
	generation: z.number().nullable(),
	immigrant: z.boolean(),
	openLine: z.boolean(),
	/** The full life story is written (Life story tag in Gramps). */
	lifeStory: z.boolean(),
	/**
	 * A specific open problem with a research note: dates that can't both be
	 * right, or a question (Review tag, kept only with a "REVIEW:" note).
	 */
	flag: z.enum(["dateConflict", "question"]).nullable(),
	/**
	 * How sure we are that this person is our ancestor: their own grade
	 * (null: not a direct ancestor).
	 */
	ancestorProof: proofLevelSchema.nullable(),
	/** Country of origin, war service, grave and key dates for the cards. */
	markers: markersSchema,
});
export type PersonSummary = z.infer<typeof personSummarySchema>;

export const parentRoleSchema = z.enum(["father", "mother"]);

export const chartSlotSchema = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("person"),
		ahnen: z.number(),
		generation: z.number(),
		person: personSummarySchema,
	}),
	z.object({
		kind: z.literal("unknown"),
		ahnen: z.number(),
		generation: z.number(),
		role: parentRoleSchema,
		childName: z.string(),
	}),
]);
export type ChartSlot = z.infer<typeof chartSlotSchema>;

export const chartBranchSchema = z.object({
	line: lineIdSchema.nullable(),
	slots: z.array(chartSlotSchema),
});
export type ChartBranch = z.infer<typeof chartBranchSchema>;

export const ancestorTreeSchema = z.object({
	root: personSummarySchema.nullable(),
	branches: z.array(chartBranchSchema),
});
export type AncestorTree = z.infer<typeof ancestorTreeSchema>;

/** A point on the map: a place's coordinates, or its nearest enclosing place's. */
export const mapPointSchema = z.object({
	title: z.string(),
	lat: z.number(),
	lng: z.number(),
	/** The coordinates are an enclosing place's (a county's or a state's). */
	approximate: z.boolean(),
	/** The Gramps place type the coordinates belong to ("City", "County", "State"). */
	level: z.string(),
});
export type MapPoint = z.infer<typeof mapPointSchema>;

export const mapPersonSchema = z.object({
	key: z.string(),
	name: z.string(),
	hasPage: z.boolean(),
	line: lineIdSchema,
	generation: z.number(),
	proof: proofLevelSchema.nullable(),
	lifespan: z.string(),
});
export type MapPerson = z.infer<typeof mapPersonSchema>;

export const mapDataSchema = z.object({
	/** Each immigrant: where they were born abroad and where they are first found in America. */
	crossings: z.array(
		z.object({
			person: mapPersonSchema,
			country: z.string(),
			year: z.number().nullable(),
			/** No arrival record: `year` is the first record of them in America. */
			yearBy: z.boolean(),
			from: mapPointSchema.nullable(),
			to: mapPointSchema.nullable(),
		}),
	),
	/** Every direct ancestor's birthplace, with the child they descend through. */
	births: z.array(
		z.object({
			person: mapPersonSchema,
			year: z.number().nullable(),
			point: mapPointSchema,
			childKey: z.string().nullable(),
		}),
	),
	/** Burials grouped by place: a cemetery, or the town or county when that's all we have. */
	graves: z.array(
		z.object({
			point: mapPointSchema,
			cemetery: z.boolean(),
			people: z.array(
				z.object({
					person: mapPersonSchema,
					date: z.string(),
					findAGrave: z.boolean(),
				}),
			),
		}),
	),
	/** Every dated, placed event of a direct ancestor: where the lines lived, when. */
	events: z.array(
		z.object({
			person: mapPersonSchema,
			type: z.string(),
			year: z.number(),
			point: mapPointSchema,
		}),
	),
	/** Events with a place that has no coordinates anywhere up its hierarchy. */
	unplaced: z.number(),
});
export type MapData = z.infer<typeof mapDataSchema>;

export const personLinkSchema = z.object({
	key: z.string(),
	name: z.string(),
	lifespan: z.string(),
	bornYear: z.number().nullable(),
	direct: z.boolean(),
});
export type PersonLink = z.infer<typeof personLinkSchema>;

export const lifeEventSchema = z.object({
	type: z.string(),
	date: z.string(),
	year: z.number().nullable(),
	place: z.string(),
	description: z.string(),
	/** The spouse, for a marriage or divorce. */
	spouse: z.string(),
	sourceNumbers: z.array(z.number()),
});
export type LifeEvent = z.infer<typeof lifeEventSchema>;

const pictureSchema = z.object({
	id: z.string(),
	/** False for a picture a living person is in too: it opens on its own. */
	inViewer: z.boolean(),
	description: z.string(),
	date: z.string(),
});
export type Picture = z.infer<typeof pictureSchema>;

export const personDetailSchema = personSummarySchema.extend({
	otherNames: z.array(z.string()),
	photos: z.array(pictureSchema),
	/** Scans of the records cited for them. */
	records: z.array(pictureSchema),
	events: z.array(lifeEventSchema),
	burial: z
		.object({
			place: z.string(),
			cemetery: z.string(),
			date: z.string(),
			description: z.string(),
			lat: z.number().nullable(),
			lng: z.number().nullable(),
			approximate: z.boolean(),
		})
		.nullable(),
	arrivals: z.array(lifeEventSchema),
	parents: z.array(personLinkSchema),
	families: z.array(
		z.object({
			spouse: personLinkSchema.nullable(),
			marriage: z.string(),
			divorce: z.string(),
			children: z.array(personLinkSchema),
		}),
	),
	notes: z.array(z.object({ type: z.string(), text: z.string() })),
	sources: z.array(
		z.object({
			number: z.number(),
			title: z.string(),
			page: z.string(),
			confidence: z.number(),
			/** Object IDs of the scans of it. */
			documents: z.array(z.string()),
		}),
	),
	/** The evidence that they are our ancestor: source numbers from `sources`. */
	ancestorSources: z.array(z.number()),
	descent: z.array(personLinkSchema),
	/** A short life story written from the tree's events, one paragraph per item. */
	bio: z.array(z.string()),
	/** How sure we are: grades, written proofs, open items and the research log. */
	research: researchSchema,
});
export type PersonDetail = z.infer<typeof personDetailSchema>;

export const proofCountsSchema = z.object({
	Proven: z.number(),
	Probable: z.number(),
	Possible: z.number(),
	Unproven: z.number(),
	notGraded: z.number(),
});
export type ProofCounts = z.infer<typeof proofCountsSchema>;

/** The direct ancestors counted by how sure we are of them, per line and per generation. */
export const proofSummarySchema = z.object({
	byLine: z.array(z.object({ line: lineIdSchema, counts: proofCountsSchema })),
	/** Generation 0 is the great-grandparents; -1 the mother's parents. */
	byGeneration: z.array(
		z.object({ generation: z.number(), counts: proofCountsSchema }),
	),
});
export type ProofSummary = z.infer<typeof proofSummarySchema>;

/** One entry in the site-wide search: everyone with a page. */
export const searchEntrySchema = z.object({
	key: z.string(),
	name: z.string(),
	otherNames: z.array(z.string()),
	lifespan: z.string(),
	line: lineIdSchema.nullable(),
	direct: z.boolean(),
});
export type SearchEntry = z.infer<typeof searchEntrySchema>;

/** One line at a glance, for the overview. */
export const lineSummarySchema = z.object({
	line: lineIdSchema,
	root: personSummarySchema,
	ancestors: z.number(),
	immigrants: z.number(),
	/** Immigrants' countries, most first. */
	countries: z.array(z.object({ country: z.string(), count: z.number() })),
	earliestArrival: z.number().nullable(),
	/** How many generations the line reaches above its root. */
	depth: z.number(),
});
export type LineSummary = z.infer<typeof lineSummarySchema>;

/**
 * One box in the overview: a person, their parents to the right, and at the
 * grandparents the lines their parents start.
 */
export interface OverviewNode {
	person: PersonSummary | null;
	/** "Adoptive" or "Birth" where a person has more than one set of parents. */
	tag: string;
	parents: OverviewNode[];
	lines: string[];
}

export const overviewNodeSchema: z.ZodType<OverviewNode> = z.lazy(() =>
	z.object({
		person: personSummarySchema.nullable(),
		tag: z.string(),
		parents: z.array(overviewNodeSchema),
		lines: z.array(lineIdSchema),
	}),
);

/** The overview: the Home Person up to the line roots, and the lines joined by marriage. */
export const overviewSchema = z.object({
	/** The family's name and what the story calls home, from family.json. */
	family: z.string(),
	homeName: z.string(),
	/** Immigrants by the decade they came, or were first recorded here. */
	arrivals: z.array(z.object({ decade: z.number(), count: z.number() })),
	/** Direct ancestors with a portrait, nearest generations first. */
	faces: z.array(personSummarySchema),
	tree: overviewNodeSchema.nullable(),
	byMarriage: z.array(lineIdSchema),
	lines: z.array(lineSummarySchema),
});
export type Overview = z.infer<typeof overviewSchema>;
