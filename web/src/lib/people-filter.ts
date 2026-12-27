import { z } from "zod";
import type { PersonSummary } from "~/lib/family.ts";
import { PROOF_LEVELS, proofLevelSchema } from "~/lib/proof.ts";

/**
 * Which people stand out, in the URL and the same on every page that shows
 * them: People and the map leave the others out, the family tree fades them.
 */
export const PEOPLE_MARKS = ["immigrant", "clergy", "story", "grave"] as const;
export const peopleMarkSchema = z.enum(PEOPLE_MARKS);
export type PeopleMark = z.infer<typeof peopleMarkSchema>;

export const PEOPLE_MARK_LABEL: Record<PeopleMark, string> = {
	immigrant: "Immigrants",
	clergy: "Ministers",
	story: "Life stories",
	grave: "Known graves",
};

/** What the URL calls an immigrant's country when it isn't known. */
export const COUNTRY_UNKNOWN = "unknown";

export const peopleFilterShape = {
	mark: peopleMarkSchema.optional().catch(undefined),
	proof: proofLevelSchema.optional().catch(undefined),
	/** Immigrants from one country. */
	country: z.string().optional().catch(undefined),
};
export const peopleFilterSchema = z.object(peopleFilterShape);
export type PeopleFilter = z.infer<typeof peopleFilterSchema>;

function hasMark(person: PersonSummary, mark: PeopleMark) {
	switch (mark) {
		case "immigrant":
			return person.immigrant;
		case "clergy":
			return person.markers.clergy !== "";
		case "story":
			return person.lifeStory;
		case "grave":
			return person.markers.grave === "found";
	}
}

/** An immigrant's country as the URL has it; null for everyone else. */
export function countryOf(person: PersonSummary) {
	if (!person.immigrant) return null;
	return person.markers.origin?.country || COUNTRY_UNKNOWN;
}

/** The decade an immigrant came, or is first found here; null for everyone else. */
export function arrivalDecade({ immigrant, markers }: PersonSummary) {
	const year = immigrant ? markers.origin?.arrived : null;
	return year ? Math.floor(year / 10) * 10 : null;
}

export function isFiltered({ mark, proof, country }: PeopleFilter) {
	return Boolean(mark || proof || country);
}

export function matchesFilter(
	person: PersonSummary,
	{ mark, proof, country }: PeopleFilter,
) {
	return (
		(!mark || hasMark(person, mark)) &&
		(!proof || person.ancestorProof === proof) &&
		(!country || countryOf(person) === country)
	);
}

/** How many people each choice would show, with the other choices left as they are. */
export function filterCounts(people: PersonSummary[], filter: PeopleFilter) {
	const count = (next: PeopleFilter) =>
		people.filter((person) => matchesFilter(person, next)).length;
	const forMark = { ...filter, country: undefined };
	const countries = new Map<string, number>();
	for (const person of people) {
		const country = countryOf(person);
		if (country && matchesFilter(person, forMark))
			countries.set(country, (countries.get(country) ?? 0) + 1);
	}
	return {
		everyone: count({ ...forMark, mark: undefined }),
		marks: Object.fromEntries(
			PEOPLE_MARKS.map((mark) => [mark, count({ ...forMark, mark })]),
		) as Record<PeopleMark, number>,
		anyProof: count({ ...filter, proof: undefined }),
		proofs: Object.fromEntries(
			PROOF_LEVELS.map((proof) => [proof, count({ ...filter, proof })]),
		) as Record<(typeof PROOF_LEVELS)[number], number>,
		countries: [...countries.entries()].sort((a, b) => b[1] - a[1]),
	};
}
