import assert from "node:assert/strict";
import { test } from "node:test";
import type { PersonSummary } from "./family.ts";
import { filterCounts, matchesFilter } from "./people-filter.ts";

function person(
	immigrantFrom: string | null,
	ancestorProof: PersonSummary["ancestorProof"],
	clergy = "",
) {
	return {
		immigrant: immigrantFrom !== null,
		ancestorProof,
		lifeStory: false,
		markers: {
			origin: immigrantFrom === null ? null : { country: immigrantFrom },
			clergy,
			grave: null,
		},
	} as unknown as PersonSummary;
}

const people = [
	person("England", "Proven"),
	person("", "Possible"),
	person(null, "Proven", "Minister"),
];

test("a filter's choices are all met at once", () => {
	const shown = (filter: Parameters<typeof matchesFilter>[1]) =>
		people.map((p) => matchesFilter(p, filter));
	assert.deepEqual(shown({}), [true, true, true]);
	assert.deepEqual(shown({ mark: "immigrant" }), [true, true, false]);
	assert.deepEqual(shown({ mark: "immigrant", proof: "Proven" }), [
		true,
		false,
		false,
	]);
	assert.deepEqual(shown({ country: "unknown" }), [false, true, false]);
});

test("each count keeps the other choices", () => {
	const counts = filterCounts(people, { proof: "Proven" });
	assert.equal(counts.everyone, 2);
	assert.equal(counts.marks.immigrant, 1);
	assert.equal(counts.marks.clergy, 1);
	assert.equal(counts.anyProof, 3);
	assert.deepEqual(counts.countries, [["England", 1]]);
});
