import { z } from "zod";

// The family history chapters are Markdown files in ../history (NN-slug.md).
// The server turns them into this small block tree; only the few Markdown
// features the chapters use are supported.

export type Inline =
	| { kind: "text"; text: string }
	| { kind: "strong"; children: Inline[] }
	| { kind: "em"; children: Inline[] }
	| { kind: "code"; text: string }
	| { kind: "link"; href: string; external: boolean; children: Inline[] };

export const inlineSchema: z.ZodType<Inline> = z.lazy(() =>
	z.discriminatedUnion("kind", [
		z.object({ kind: z.literal("text"), text: z.string() }),
		z.object({ kind: z.literal("strong"), children: z.array(inlineSchema) }),
		z.object({ kind: z.literal("em"), children: z.array(inlineSchema) }),
		z.object({ kind: z.literal("code"), text: z.string() }),
		z.object({
			kind: z.literal("link"),
			href: z.string(),
			external: z.boolean(),
			children: z.array(inlineSchema),
		}),
	]),
);

export const blockSchema = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("heading"),
		level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
		id: z.string(),
		children: z.array(inlineSchema),
	}),
	z.object({ kind: z.literal("paragraph"), children: z.array(inlineSchema) }),
	z.object({ kind: z.literal("quote"), children: z.array(inlineSchema) }),
	z.object({
		kind: z.literal("list"),
		ordered: z.boolean(),
		items: z.array(z.array(inlineSchema)),
	}),
	z.object({
		kind: z.literal("table"),
		header: z.array(z.array(inlineSchema)),
		rows: z.array(z.array(z.array(inlineSchema))),
	}),
]);

export type Block = z.infer<typeof blockSchema>;

// Each chapter can have a visuals file, ../history/visuals/<slug>.json, that
// puts pictures, ships, maps and notes beside the text. The chapter's own
// Markdown is never touched: a segment is anchored to a heading id, to "top"
// (beside the title) or to a phrase from a paragraph, and its items stay
// beside the text from there to the next segment.

const stopSchema = z.object({
	label: z.string(),
	lat: z.number().min(-90).max(90),
	lng: z.number().min(-180).max(180),
});

/** One item as written in a visuals file. */
export const visualSourceSchema = z.discriminatedUnion("kind", [
	/** A picture from the Gramps tree, by its media object ID. */
	z.object({
		kind: z.literal("photo"),
		object: z.string().regex(/^O\d+$/),
		caption: z.string(),
	}),
	/** A picture from elsewhere, saved in ../history/images with its credit. */
	z.object({
		kind: z.literal("picture"),
		file: z.string().regex(/^[a-z0-9-]+\.(jpg|png)$/),
		caption: z.string(),
		credit: z.string(),
		source: z.url(),
	}),
	z.object({
		kind: z.literal("ship"),
		name: z.string(),
		date: z.string(),
		from: z.string(),
		to: z.string(),
		aboard: z.string().optional(),
		note: z.string().optional(),
	}),
	z.object({ kind: z.literal("fact"), title: z.string(), text: z.string() }),
	/** A person in the tree: their portrait and a link to their page. */
	z.object({ kind: z.literal("person"), key: z.string().regex(/^I\d+$/) }),
	z.object({
		kind: z.literal("journey"),
		title: z.string(),
		stops: z.array(stopSchema).min(2),
	}),
]);

export const visualsFileSchema = z.object({
	segments: z.array(
		z.object({
			at: z.string().min(1),
			/** Checked one by one, so one bad item doesn't hide the rest. */
			items: z.array(z.unknown()),
		}),
	),
});

/** One item as the page draws it, with pictures and people looked up. */
export const visualSchema = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("image"),
		src: z.string(),
		/** Gramps pictures have a smaller copy at `?thumb`. */
		thumb: z.boolean(),
		caption: z.array(inlineSchema),
		credit: z.string(),
		source: z.string().nullable(),
	}),
	z.object({
		kind: z.literal("ship"),
		name: z.string(),
		date: z.string(),
		from: z.string(),
		to: z.string(),
		aboard: z.string().nullable(),
		note: z.array(inlineSchema),
	}),
	z.object({
		kind: z.literal("fact"),
		title: z.string(),
		text: z.array(inlineSchema),
	}),
	z.object({
		kind: z.literal("person"),
		key: z.string(),
		name: z.string(),
		lifespan: z.string(),
		photo: z.string().nullable(),
		line: z.string().nullable(),
	}),
	z.object({
		kind: z.literal("journey"),
		title: z.string(),
		stops: z.array(stopSchema),
	}),
]);

export type Visual = z.infer<typeof visualSchema>;

/** The items shown beside the text from block `start` to the next segment. */
export const segmentSchema = z.object({
	start: z.number(),
	items: z.array(visualSchema),
});

export type Segment = z.infer<typeof segmentSchema>;

export const chapterSummarySchema = z.object({
	slug: z.string(),
	number: z.number(),
	title: z.string(),
	subtitle: z.string().nullable(),
	words: z.number(),
});

export type ChapterSummary = z.infer<typeof chapterSummarySchema>;

export const chapterSchema = chapterSummarySchema.extend({
	blocks: z.array(blockSchema),
	segments: z.array(segmentSchema),
	previous: chapterSummarySchema.nullable(),
	next: chapterSummarySchema.nullable(),
});

export type Chapter = z.infer<typeof chapterSchema>;

export const chapterSlugSchema = z
	.string()
	.regex(/^[a-z0-9-]{1,60}$/, "Not a chapter.");

export function readingMinutes(words: number) {
	return Math.max(1, Math.round(words / 230));
}
