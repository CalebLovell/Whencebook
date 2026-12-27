import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	ancestorTree,
	linesAncestorTree,
	listAncestors,
	logDoc,
	mapData,
	overview,
	personDetail,
	proofDoc,
	proofSummary,
	searchIndex,
} from "~/lib/family.server.ts";
import {
	ancestorTreeSchema,
	chartRootSchema,
	mapDataSchema,
	overviewSchema,
	personDetailSchema,
	personSummarySchema,
	proofSummarySchema,
	searchEntrySchema,
} from "~/lib/family.ts";
import { lineIdSchema, structureSchema } from "~/lib/lines.ts";
import { personKeySchema } from "~/lib/person-key.ts";
import { researchIndex } from "~/lib/research.server.ts";
import {
	proofDocSchema,
	proofSlugSchema,
	researchIndexSchema,
} from "~/lib/research.ts";
import { structure } from "~/lib/structure.server.ts";

/** The families and lines, worked out from the tree: the browser loads them once. */
export const fetchStructure = createServerFn({ method: "GET" }).handler(() =>
	structureSchema.parse(structure()),
);

export const fetchAncestors = createServerFn({ method: "GET" })
	.validator(z.object({ lines: z.array(lineIdSchema) }))
	.handler(({ data }) =>
		z.array(personSummarySchema).parse(listAncestors(data.lines)),
	);

export const fetchAncestorTree = createServerFn({ method: "GET" })
	.validator(
		z.object({
			root: chartRootSchema,
			generations: z.number().int().min(1).max(30),
		}),
	)
	.handler(({ data }) =>
		ancestorTreeSchema.parse(ancestorTree(data.root, data.generations)),
	);

export const fetchLinesTree = createServerFn({ method: "GET" })
	.validator(
		z.object({
			lines: z.array(lineIdSchema).min(1),
			generations: z.number().int().min(1).max(30),
		}),
	)
	.handler(({ data }) =>
		ancestorTreeSchema.parse(linesAncestorTree(data.lines, data.generations)),
	);

export const fetchOverview = createServerFn({ method: "GET" }).handler(() =>
	overviewSchema.parse(overview()),
);

export const fetchMapData = createServerFn({ method: "GET" })
	.validator(z.object({ lines: z.array(lineIdSchema) }))
	.handler(({ data }) => mapDataSchema.parse(mapData(data.lines)));

export const fetchPerson = createServerFn({ method: "GET" })
	.validator(z.object({ key: personKeySchema }))
	.handler(({ data }) =>
		personDetailSchema.nullable().parse(personDetail(data.key)),
	);

export const fetchProofSummary = createServerFn({ method: "GET" }).handler(() =>
	proofSummarySchema.parse(proofSummary()),
);

export const fetchSearchIndex = createServerFn({ method: "GET" }).handler(() =>
	z.array(searchEntrySchema).parse(searchIndex()),
);

export const fetchLogDoc = createServerFn({ method: "GET" })
	.validator(z.object({ slug: proofSlugSchema }))
	.handler(({ data }) => proofDocSchema.nullable().parse(logDoc(data.slug)));

export const fetchProofDoc = createServerFn({ method: "GET" })
	.validator(z.object({ slug: proofSlugSchema }))
	.handler(({ data }) => proofDocSchema.nullable().parse(proofDoc(data.slug)));

export const fetchResearchIndex = createServerFn({ method: "GET" }).handler(
	() => researchIndexSchema.parse(researchIndex()),
);
