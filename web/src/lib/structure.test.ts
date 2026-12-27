import assert from "node:assert/strict";
import test from "node:test";
import type {
	GrampsFamily,
	GrampsPerson,
	GrampsTree,
} from "~/lib/gramps.server.ts";
import {
	chartFamilies,
	planFamilies,
	shownLink,
} from "~/lib/structure.server.ts";

/** A tree of handles and links, enough for the line planning. */
function build(
	people: string[],
	families: {
		id: string;
		father?: string;
		mother?: string;
		children: [string, string, string][];
	}[],
	home: string,
): GrampsTree {
	const byHandle = new Map<string, GrampsPerson>();
	for (const name of people) {
		byHandle.set(name, {
			handle: name,
			id: name,
			private: false,
			gender: "U",
			names: [
				{
					type: "Birth Name",
					title: "",
					first: name,
					call: "",
					nick: "",
					surnames: [name],
					suffix: "",
				},
			],
			eventRefs: [],
			objectHandles: [],
			childOf: [],
			parentIn: [],
			noteHandles: [],
			citationHandles: [],
			tags: [],
			attributes: [],
		});
	}
	const fams = new Map<string, GrampsFamily>();
	for (const f of families) {
		const family: GrampsFamily = {
			handle: f.id,
			id: f.id,
			relationship: "Married",
			father: f.father ?? null,
			mother: f.mother ?? null,
			children: f.children.map(([child]) => child),
			childRelations: new Map(
				f.children.map(([child, father, mother]) => [
					child,
					{ father, mother },
				]),
			),
			childCitations: new Map(),
			eventHandles: [],
		};
		fams.set(f.id, family);
		for (const [child] of f.children) byHandle.get(child)?.childOf.push(f.id);
		for (const parent of [f.father, f.mother])
			if (parent) byHandle.get(parent)?.parentIn.push(f.id);
	}
	return {
		home,
		mediaPath: "",
		people: byHandle,
		peopleById: byHandle,
		families: fams,
		events: new Map(),
		places: new Map(),
		objects: new Map(),
		objectsById: new Map(),
		notes: new Map(),
		citations: new Map(),
		sources: new Map(),
	} as GrampsTree;
}

/**
 * A step-parent's family starts the lines above the step-parent alone. The
 * step-parent's wife is the Home Person's grandmother, whose own parents already
 * start lines under her first family, and they must not start them twice.
 */
test("a head reached through two families starts only one line", () => {
	const tree = build(
		[
			"home",
			"mother",
			"grandfather",
			"grandmother",
			"stepgrandfather",
			"gf-father",
			"gf-mother",
			"gm-father",
			"gm-mother",
			"step-father",
			"step-mother",
		],
		[
			{
				id: "F-home",
				mother: "mother",
				children: [["home", "Birth", "Birth"]],
			},
			{
				id: "F-grand",
				father: "grandfather",
				mother: "grandmother",
				children: [["mother", "Birth", "Birth"]],
			},
			{
				id: "F-step",
				father: "stepgrandfather",
				mother: "grandmother",
				children: [["mother", "Stepchild", "Birth"]],
			},
			{
				id: "F-gf",
				father: "gf-father",
				mother: "gf-mother",
				children: [["grandfather", "Birth", "Birth"]],
			},
			{
				id: "F-gm",
				father: "gm-father",
				mother: "gm-mother",
				children: [["grandmother", "Birth", "Birth"]],
			},
			{
				id: "F-sgf",
				father: "step-father",
				mother: "step-mother",
				children: [["stepgrandfather", "Birth", "Birth"]],
			},
		],
		"home",
	);
	const plans = planFamilies(tree, tree.people.get("home") as GrampsPerson);
	const roots = plans.flatMap((plan) => plan.roots.map((person) => person.id));
	assert.deepEqual(
		[...roots].sort(),
		[
			"gf-father",
			"gf-mother",
			"gm-father",
			"gm-mother",
			"step-father",
			"step-mother",
		],
		"every great-grandparent starts one line, and nobody starts two",
	);
	assert.equal(roots.length, new Set(roots).size, "no line is planned twice");
	const stepFamily = plans.find((plan) =>
		plan.roots.some((person) => person.id === "step-father"),
	);
	assert.deepEqual(
		stepFamily?.roots.map((person) => person.id),
		["step-father", "step-mother"],
		"the step-parent's family holds only the lines above the step-parent",
	);
});

test("a line starts at the oldest known person when nobody is known above them", () => {
	const tree = build(
		["home", "father", "mother", "grandfather", "grandmother", "great"],
		[
			{
				id: "F-home",
				father: "father",
				mother: "mother",
				children: [["home", "Birth", "Birth"]],
			},
			{
				id: "F-father",
				father: "grandfather",
				mother: "grandmother",
				children: [["father", "Birth", "Birth"]],
			},
			{
				id: "F-grandfather",
				father: "great",
				children: [["grandfather", "Birth", "Birth"]],
			},
		],
		"home",
	);
	const plans = planFamilies(tree, tree.people.get("home") as GrampsPerson);
	assert.deepEqual(
		plans.map((plan) => plan.roots.map((person) => person.id)),
		[["great", "grandmother"], ["mother"]],
	);
});

/**
 * The overview draws a step-parent's family apart, under By marriage, so the
 * chart itself leaves it out; an adoptive family, which stands for a whole set
 * of parents, stays in.
 */
test("the chart leaves out a step-parent's family and keeps an adoptive one", () => {
	const tree = build(
		[
			"child",
			"birth-father",
			"birth-mother",
			"adoptive-father",
			"adoptive-mother",
			"stepfather",
		],
		[
			{
				id: "F-birth",
				father: "birth-father",
				mother: "birth-mother",
				children: [["child", "Birth", "Birth"]],
			},
			{
				id: "F-adoptive",
				father: "adoptive-father",
				mother: "adoptive-mother",
				children: [["child", "Adopted", "Adopted"]],
			},
			{
				id: "F-step",
				father: "stepfather",
				mother: "birth-mother",
				children: [["child", "Stepchild", "Birth"]],
			},
		],
		"child",
	);
	const drawn = chartFamilies(
		tree,
		tree.people.get("child") as GrampsPerson,
	).map((family) => family.id);
	assert.deepEqual(drawn, ["F-birth", "F-adoptive"]);
});

/** `preferences.plain_parent_labels`: the same families, without a label on either. */
test("plain labels show birth and adoptive families alike", () => {
	const tree = build(
		["home", "mother", "bf", "bm", "af", "am", "step", "bff", "aff", "sf"],
		[
			{ id: "F0", mother: "mother", children: [["home", "Birth", "Birth"]] },
			{
				id: "F1",
				father: "bf",
				mother: "bm",
				children: [["mother", "Birth", "Birth"]],
			},
			{
				id: "F2",
				father: "af",
				mother: "am",
				children: [["mother", "Adopted", "Adopted"]],
			},
			{ id: "F3", father: "bff", children: [["bf", "Birth", "Birth"]] },
			{ id: "F4", father: "aff", children: [["af", "Birth", "Birth"]] },
			{ id: "F5", father: "sf", children: [["af", "Stepchild", "Birth"]] },
		],
		"home",
	);
	const home = tree.people.get("home") as GrampsPerson;
	const notes = (plain: boolean) =>
		planFamilies(tree, home, plain).map((plan) => plan.note);
	assert.deepEqual(notes(false), [
		"Birth family",
		"Adoptive family",
		"By marriage",
	]);
	assert.deepEqual(notes(true), ["", "", "By marriage"]);
	assert.equal(shownLink("Adopted", true), "Birth");
	assert.equal(shownLink("Adopted", false), "Adopted");
	assert.equal(shownLink("Stepchild", true), "Stepchild");
});
