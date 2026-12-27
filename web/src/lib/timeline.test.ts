import assert from "node:assert/strict";
import test from "node:test";
import {
	decadeCounts,
	filterTimeline,
	type TimelineEntry,
} from "./timeline.ts";

const entry = (
	id: string,
	year: number,
	over: Partial<TimelineEntry>,
): TimelineEntry => ({
	id,
	type: "Marriage",
	topic: "marriage",
	year,
	date: String(year),
	action: "were married",
	place: "",
	people: [
		{
			key: "I0001",
			name: "Peter",
			line: "ashgrove",
			proof: "Proven",
			text: "",
		},
	],
	documents: [],
	...over,
});

const entries = [
	entry("E1", 1845, {}),
	entry("E2", 1860, { topic: "home", documents: ["O1"] }),
	entry("E3", 1861, { topic: "vital", documents: ["O2"] }),
	entry("E4", 1870, { topic: "home" }),
];
const ids = (show: "main" | "all" | "scan" | "home", lines = ["ashgrove"]) =>
	filterTimeline(entries, { lines, show, q: "" }).map(({ id }) => id);

test("main events are the big topics and what has a scan, births and deaths aside", () => {
	assert.deepEqual(ids("main"), ["E1", "E2"]);
	assert.deepEqual(ids("scan"), ["E2", "E3"]);
	assert.deepEqual(ids("home"), ["E2", "E4"]);
	assert.deepEqual(ids("all", ["tolliver"]), []);
});

test("empty decades between two events are kept", () => {
	assert.deepEqual(decadeCounts(entries), [
		{ decade: 1840, count: 1 },
		{ decade: 1850, count: 0 },
		{ decade: 1860, count: 2 },
		{ decade: 1870, count: 1 },
	]);
});
