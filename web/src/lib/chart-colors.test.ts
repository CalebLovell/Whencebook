import assert from "node:assert/strict";
import { test } from "node:test";
import { coloredCountries, countriesAbove } from "./chart-colors.ts";
import type { AncestorTree, LineSummary } from "./family.ts";

const slot = (ahnen: number, country?: string) => ({
	kind: "person",
	ahnen,
	generation: Math.floor(Math.log2(ahnen)),
	person: {
		key: `I${ahnen}`,
		immigrant: country !== undefined,
		markers: { origin: country === undefined ? null : { country } },
	},
});

test("a person takes the countries of every immigrant above them", () => {
	const tree = {
		root: null,
		branches: [
			{
				line: "ashgrove",
				slots: [
					slot(1),
					slot(2),
					slot(3, "Germany"),
					slot(4, "England"),
					slot(5, ""),
				],
			},
		],
	} as unknown as AncestorTree;
	const above = countriesAbove(tree);
	assert.deepEqual([...(above.get("I1") ?? [])], ["England", "Germany"]);
	assert.deepEqual([...(above.get("I2") ?? [])], ["England"]);
	assert.deepEqual([...(above.get("I5") ?? [])], []);
});

test("the most common countries over every line get the colours", () => {
	const lines = [
		{ countries: [{ country: "England", count: 2 }] },
		{
			countries: [
				{ country: "Germany", count: 5 },
				{ country: "", count: 9 },
				{ country: "England", count: 1 },
			],
		},
	] as unknown as LineSummary[];
	assert.deepEqual(coloredCountries(lines), ["Germany", "England"]);
});
