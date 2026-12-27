import { z } from "zod";
import { type LineId, lineIdSchema } from "~/lib/lines.ts";
import { proofLevelSchema } from "~/lib/proof.ts";

// The direct ancestors' dated events as one timeline, for /timeline.

export const TIMELINE_TOPICS = [
	"crossing",
	"military",
	"marriage",
	"calling",
	"property",
	"home",
	"vital",
	"other",
] as const;
export const timelineTopicSchema = z.enum(TIMELINE_TOPICS);
export type TimelineTopic = z.infer<typeof timelineTopicSchema>;

export const timelineShowSchema = z.enum([
	"main",
	"all",
	"scan",
	...TIMELINE_TOPICS,
]);
export type TimelineShow = z.infer<typeof timelineShowSchema>;

export const TIMELINE_SHOW_LABEL: Record<TimelineShow, string> = {
	main: "Main events",
	all: "Everything",
	scan: "With a scan",
	crossing: "Crossings",
	military: "Military",
	marriage: "Marriages",
	calling: "Work and church",
	property: "Land, wills and courts",
	home: "Homes and census",
	vital: "Births and deaths",
	other: "Other",
};

const MAIN_TOPICS = new Set<TimelineTopic>([
	"crossing",
	"military",
	"marriage",
]);

export const timelineEntrySchema = z.object({
	id: z.string(),
	type: z.string(),
	topic: timelineTopicSchema,
	year: z.number(),
	date: z.string(),
	/** What happened, after the names: "were married", "came to America". */
	action: z.string(),
	place: z.string(),
	people: z.array(
		z.object({
			key: z.string(),
			name: z.string(),
			line: lineIdSchema.nullable(),
			proof: proofLevelSchema.nullable(),
			/** The event's own words about them. */
			text: z.string(),
		}),
	),
	/** Object IDs of the scans of its records. */
	documents: z.array(z.string()),
});
export type TimelineEntry = z.infer<typeof timelineEntrySchema>;

/** The main events: crossings, service and marriages, and whatever else has a scan, births and deaths aside. */
function isShown(entry: TimelineEntry, show: TimelineShow) {
	if (show === "all") return true;
	if (show === "scan") return entry.documents.length > 0;
	if (show === "main") {
		return (
			MAIN_TOPICS.has(entry.topic) ||
			(entry.documents.length > 0 && entry.topic !== "vital")
		);
	}
	return entry.topic === show;
}

export function filterTimeline(
	entries: TimelineEntry[],
	{ lines, show, q }: { lines: LineId[]; show: TimelineShow; q: string },
) {
	const words = q.toLowerCase().split(/\s+/).filter(Boolean);
	return entries.filter((entry) => {
		if (!isShown(entry, show)) return false;
		if (!entry.people.some(({ line }) => line && lines.includes(line))) {
			return false;
		}
		if (words.length === 0) return true;
		const text = [
			entry.year,
			entry.type,
			entry.place,
			...entry.people.flatMap(({ name, text }) => [name, text]),
		]
			.join(" ")
			.toLowerCase();
		return words.every((word) => text.includes(word));
	});
}

export function centuryOf(year: number) {
	return Math.floor(year / 100) * 100;
}

export function decadeOf(year: number) {
	return Math.floor(year / 10) * 10;
}

/** How many events each decade has, every decade from the first to the last included. */
export function decadeCounts(entries: TimelineEntry[]) {
	if (entries.length === 0) return [];
	const counts = new Map<number, number>();
	for (const { year } of entries) {
		const decade = decadeOf(year);
		counts.set(decade, (counts.get(decade) ?? 0) + 1);
	}
	const first = Math.min(...counts.keys());
	const last = Math.max(...counts.keys());
	return Array.from({ length: (last - first) / 10 + 1 }, (_, index) => {
		const decade = first + index * 10;
		return { decade, count: counts.get(decade) ?? 0 };
	});
}
