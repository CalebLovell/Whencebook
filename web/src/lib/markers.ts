import { z } from "zod";

/** Wars told apart on cards. "other" is a military record that names no war. */
export const WARS = [
	"colonial",
	"revolution",
	"war1812",
	"civilWar",
	"ww1",
	"ww2",
	"other",
] as const;
export const warSchema = z.enum(WARS);
export type War = z.infer<typeof warSchema>;

export const WAR_LABEL: Record<War, string> = {
	colonial: "Colonial militia",
	revolution: "Revolutionary War",
	war1812: "War of 1812",
	civilWar: "Civil War",
	ww1: "World War I",
	ww2: "World War II",
	other: "Military record",
};

export const serviceSchema = z.object({
	war: warSchema,
	/** "Confederate" or "Union" for the Civil War, when the record says. */
	side: z.string(),
	year: z.number().nullable(),
	/** The event descriptions, for hover text. */
	detail: z.string(),
});
export type Service = z.infer<typeof serviceSchema>;

export const enslavedRecordSchema = z.object({
	year: z.number().nullable(),
	/** How many people the record counts, when it does. */
	count: z.number().nullable(),
	/** The kind of record: "Slave schedule", "Will", "Estate" and so on. */
	record: z.string(),
	place: z.string(),
	/** The record's own words, as written in the tree. */
	text: z.string(),
});
export type EnslavedRecord = z.infer<typeof enslavedRecordSchema>;

/** Churches told apart on cards, each with its own symbol. */
export const RELIGIONS = [
	"quaker",
	"methodist",
	"presbyterian",
	"baptist",
	"lutheran",
	"reformed",
	"anglican",
	"catholic",
	"moravian",
	"mennonite",
	"congregational",
	"jewish",
] as const;
export const religionSchema = z.enum(RELIGIONS);
export type Religion = z.infer<typeof religionSchema>;

export const RELIGION_LABEL: Record<Religion, string> = {
	quaker: "Quaker",
	methodist: "Methodist",
	presbyterian: "Presbyterian",
	baptist: "Baptist",
	lutheran: "Lutheran",
	reformed: "Reformed",
	anglican: "Anglican",
	catholic: "Catholic",
	moravian: "Moravian",
	mennonite: "Mennonite",
	congregational: "Congregational",
	jewish: "Jewish",
};

export const markersSchema = z.object({
	/**
	 * Immigrants only: the country of their birthplace ("" when unknown) and the
	 * year they arrived. With no arrival record, `arrived` is the first record of
	 * them in America and `arrivedBy` is true: they had arrived by then.
	 */
	origin: z
		.object({
			country: z.string(),
			arrived: z.number().nullable(),
			arrivedBy: z.boolean(),
		})
		.nullable(),
	/**
	 * The flag at the end of a line: an immigrant's country, or for a brick wall
	 * (Brick wall tag) the colony's flag of the day when they were born in the
	 * colonies before 1776, and otherwise a flag of bricks. Null for everyone else.
	 */
	endFlag: z
		.object({
			kind: z.enum(["immigrant", "colonial", "brickWall"]),
			/** Which flag to draw: a country, or a colonial or brick-wall flag. */
			flag: z.string(),
			/** Hover text: "England · arrived 1719", "Colonial Virginia · brick wall: parents not found". */
			label: z.string(),
			/** An immigrant whose birthplace is Unproven: the flag is faded. */
			faded: z.boolean(),
		})
		.nullable(),
	service: z.array(serviceSchema),
	/**
	 * "found": a burial event or a Find a Grave citation. "missing": neither, for
	 * someone who died in 1850 or later. null: died earlier or death year unknown.
	 */
	grave: z.enum(["found", "missing"]).nullable(),
	/** Cemetery or source name, for hover text. */
	graveDetail: z.string(),
	/**
	 * Records of the people they enslaved: slave schedules, and any other event
	 * of theirs (a will, an estate inventory, a census) whose words say so.
	 */
	enslaver: z.array(enslavedRecordSchema),
	/** Why they're marked as a minister ("" when not): title, ordination or work. */
	clergy: z.string(),
	/** The churches their records name, in date order. */
	religions: z.array(religionSchema),
	bornYear: z.number().nullable(),
	diedYear: z.number().nullable(),
	/** Marriages and divorces, in date order, for the life timeline. */
	unions: z.array(
		z.object({
			year: z.number().nullable(),
			kind: z.enum(["married", "divorced"]),
			spouse: z.string(),
		}),
	),
});
export type Markers = z.infer<typeof markersSchema>;

export function serviceLabel(service: Service) {
	const label = WAR_LABEL[service.war];
	return service.side ? `${label} (${service.side})` : label;
}

/** Year at which a grave is expected to be findable. */
export const GRAVE_EXPECTED_FROM = 1850;

export function arrivalText(origin: NonNullable<Markers["origin"]>) {
	if (origin.arrived === null) return "";
	return origin.arrivedBy ? `by ${origin.arrived}` : String(origin.arrived);
}

const NUMBER_WORDS = [
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
	"eleven",
	"twelve",
];
/** A number of people in a record: "3 people", "one slave", "two enslaved people". */
const PEOPLE_COUNT = new RegExp(
	`\\b(\\d+|${NUMBER_WORDS.join("|")})\\s+(?:enslaved\\s+)?(?:people|persons?|slaves?|enslaved)\\b`,
	"i",
);

/** How many people a record's words count, or null. */
export function peopleCountIn(text: string) {
	const found = PEOPLE_COUNT.exec(text)?.[1]?.toLowerCase();
	if (!found) return null;
	const word = NUMBER_WORDS.indexOf(found);
	return word >= 0 ? word + 1 : Number(found);
}

/** "1 person", "8 people". */
export function peopleCount(count: number) {
	return `${count} ${count === 1 ? "person" : "people"}`;
}

/**
 * One line for someone's enslaver records: "Enslaved 3 people in 1850, 8
 * people in 1860", or "Enslaved people in 1831, 1847" when no record counts them.
 */
export function enslaverLine(records: EnslavedRecord[]) {
	if (records.length === 0) return "";
	const uncounted = records.filter((record) => record.count === null);
	const years = [
		...new Set(
			uncounted
				.map((record) => record.year)
				.filter((year): year is number => year !== null),
		),
	];
	const parts: { year: number; text: string }[] = records
		.filter((record) => record.count !== null)
		.map((record) => ({
			year: record.year ?? 9999,
			text: `${peopleCount(record.count ?? 0)}${record.year ? ` in ${record.year}` : ""}`,
		}));
	if (uncounted.length > 0)
		parts.push({
			year: years[0] ?? 9999,
			text: years.length > 0 ? `people in ${years.join(", ")}` : "people",
		});
	parts.sort((a, b) => a.year - b.year);
	return `Enslaved ${parts.map((part) => part.text).join(", ")}`;
}
