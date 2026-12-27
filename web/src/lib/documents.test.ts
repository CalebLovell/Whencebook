import assert from "node:assert/strict";
import test from "node:test";
import { shownPeople } from "./document-index.server.ts";
import { type DocumentSummary, filterDocuments } from "./documents.ts";

const document = (id: string, over: Partial<DocumentSummary>) => ({
	id,
	title: "",
	kind: "census" as const,
	date: "",
	year: null,
	lines: [],
	people: [],
	transcribed: false,
	text: "",
	...over,
});

const ALL = { lines: null, kind: undefined, q: "", person: undefined };
const documents = [
	document("O1", { lines: ["ashgrove"], text: "1880 census peter" }),
	document("O2", {
		kind: "photo",
		people: [{ key: "I0002", name: "Ann" }],
		text: "ann",
	}),
];
const ids = (filters: Partial<Parameters<typeof filterDocuments>[1]>) =>
	filterDocuments(documents, { ...ALL, ...filters }).map(({ id }) => id);

test("documents off every line show only when all lines are chosen", () => {
	assert.deepEqual(ids({}), ["O1", "O2"]);
	assert.deepEqual(ids({ lines: ["ashgrove"] }), ["O1"]);
});

test("kind, person and every word narrow the list", () => {
	assert.deepEqual(ids({ kind: "photo" }), ["O2"]);
	assert.deepEqual(ids({ person: "I0002" }), ["O2"]);
	assert.deepEqual(ids({ q: "Peter 1880" }), ["O1"]);
	assert.deepEqual(ids({ q: "peter ann" }), []);
});

/** Peter Ashgrove is dead, Ada is living, and both are on the page. */
test("a recent census page shows only when the family says so, and never names the living", () => {
	const people = new Map([
		["peter", 1],
		["ada", 2],
	]);
	const isLiving = (person: string) => person === "ada";
	const page = (census: boolean, recent: boolean, showRecentCensus: boolean) =>
		shownPeople(people, { census, recent, showRecentCensus }, isLiving);
	assert.equal(page(true, true, false), null);
	assert.equal(page(false, false, true), null);
	assert.deepEqual(page(true, true, true), {
		people: new Map([["peter", 1]]),
		mayNameLiving: true,
	});
	const dead = new Map([["peter", 1]]);
	const old = { census: true, recent: false, showRecentCensus: false };
	assert.deepEqual(shownPeople(dead, old, isLiving), {
		people: dead,
		mayNameLiving: false,
	});
	assert.equal(shownPeople(dead, { ...old, recent: true }, isLiving), null);
});
