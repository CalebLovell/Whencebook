import assert from "node:assert/strict";
import test from "node:test";
import { childrenSentence } from "~/lib/bio.server.ts";

const child = (
	over: Partial<Parameters<typeof childrenSentence>[0][number]>,
) => ({
	name: "Child",
	year: null,
	sex: "U" as const,
	living: false,
	relation: "Birth",
	...over,
});

/** The story says what the tree says: a stepchild is never folded in with the rest. */
test("a step-child is told apart from the children of the body", () => {
	assert.equal(
		childrenSentence([
			child({ relation: "Stepchild", sex: "F", living: true }),
		]),
		" They had a stepdaughter.",
	);
	assert.equal(
		childrenSentence([
			child({ name: "Mary", year: 1801, sex: "F" }),
			child({ name: "Ann", year: 1805, sex: "F", relation: "Adopted" }),
		]),
		" They had a daughter, Mary (1801). They had an adopted daughter, Ann (1805).",
	);
	assert.equal(
		childrenSentence([
			child({ relation: "Stepchild", sex: "M", living: true }),
			child({ relation: "Stepchild", sex: "F", living: true }),
		]),
		" They had 2 stepchildren.",
	);
});
