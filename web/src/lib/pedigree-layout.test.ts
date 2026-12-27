import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChartSlot } from "./family.ts";
import { onTheWayTo } from "./pedigree-layout.ts";

const slots = [1, 2, 3, 4, 5, 6, 11].map(
	(ahnen) =>
		({ kind: "person", ahnen, person: { key: `I${ahnen}` } }) as ChartSlot,
);

test("opens everyone between the first person and the people picked", () => {
	const way = onTheWayTo(slots, (person) => person.key === "I11");
	assert.deepEqual(
		[...way].sort((a, b) => a - b),
		[1, 2, 5],
	);
});

test("opens nothing when nobody is picked", () => {
	assert.equal(onTheWayTo(slots, () => false).size, 0);
});
