import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
	dataRoot,
	type GrampsFamily,
	type GrampsObject,
	type GrampsPerson,
	type GrampsTree,
	loadTree,
	mediaPathOf,
} from "~/lib/gramps.server.ts";
import type { FamilyInfo, LineId, LineInfo, Structure } from "~/lib/lines.ts";
import { plainParentLabels } from "~/lib/manifest.server.ts";
import {
	PROOF_ATTRIBUTE,
	type ProofLevel,
	proofLevelSchema,
} from "~/lib/proof.ts";

/**
 * Everything the site works out from the Family tree, once per export:
 *
 * - **Lines** start at the Home Person's great-grandparents: the Home Person's parents'
 *   parents' parents, through each person's main parents. Where nobody is known above a
 *   grandparent (or a parent), the line starts at them, the oldest known person.
 * - **Families** group the lines. A parent of the Home Person's with more than one set of
 *   parents (an adopted parent: the adoptive and the birth family) brings one family per
 *   set, starting at those parents. Otherwise a parent brings one family of
 *   blood great-grandparents. A grandparent's non-blood link (a stepmother or
 *   adoptive parent above a grandparent) brings its own family, of the
 *   step- or adoptive parent alone. A family is named by its first line's
 *   surname; its note comes from the link type.
 * - **Direct ancestors** are reached from each line's first ancestor by blood
 *   links (not Adopted, Stepchild, Foster or Sponsored), through each person's
 *   main parents, stopping at anyone tagged Immigrant.
 */

const NOT_BLOOD = new Set([
	"Adopted",
	"Stepchild",
	"Foster",
	"Sponsored",
	"None",
]);
const NOTE_OF_LINK: Record<string, string> = {
	Birth: "Birth family",
	Adopted: "Adoptive family",
	Stepchild: "By marriage",
	Foster: "Foster family",
};

export interface DirectEntry {
	line: LineId;
	/** 0 at the great-grandparents; -1 for a family's parents below them. */
	generation: number;
	childHandle: string | null;
	/** How sure we are they are our ancestor: their own grade, never another's. */
	proof: ProofLevel | null;
}

export interface Indexed {
	tree: GrampsTree;
	structure: Structure;
	direct: Map<string, DirectEntry>;
	/** Ancestors of the Home Person by any link, with the Home Person. */
	homePath: Set<string>;
	servableObjects: Set<string>;
}

const PROOF_RANK: Record<ProofLevel, number> = {
	Unproven: 0,
	Possible: 1,
	Probable: 2,
	Proven: 3,
};

export function proofRank(level: ProofLevel) {
	return PROOF_RANK[level];
}

export function attributeLevel(person: GrampsPerson, type: string) {
	const value = person.attributes.find(
		(attribute) => attribute.type === type,
	)?.value;
	const parsed = proofLevelSchema.safeParse(value);
	return parsed.success ? parsed.data : null;
}

export function parentFamilies(tree: GrampsTree, person: GrampsPerson) {
	return person.childOf
		.map((handle) => tree.families.get(handle))
		.filter((family): family is GrampsFamily => family !== undefined);
}

/** How a child is tied to one parent of a family: Birth, Adopted, Stepchild... */
export function linkType(
	family: GrampsFamily,
	child: string,
	role: "father" | "mother",
) {
	return family.childRelations.get(child)?.[role] ?? "Birth";
}

export function isBlood(type: string) {
	return !NOT_BLOOD.has(type);
}

/** The person's main parents: the first family Gramps lists them in. */
export function mainParents(tree: GrampsTree, person: GrampsPerson) {
	const family = parentFamilies(tree, person)[0];
	const get = (handle: string | null | undefined) =>
		handle ? tree.people.get(handle) : undefined;
	return { family, father: get(family?.father), mother: get(family?.mother) };
}

/** The note the By marriage list is built from. */
export const BY_MARRIAGE = "By marriage";

/** A child link's type as the site words it: with plain labels, Adopted reads as Birth. */
export function shownLink(type: string, plain: boolean) {
	return plain && type === "Adopted" ? "Birth" : type;
}

/** A family's note, from its child link; with plain labels, birth and adoptive families have none. */
function noteOf(type: string, plain: boolean) {
	if (plain && shownLink(type, plain) === "Birth") return "";
	return NOTE_OF_LINK[type] ?? type;
}

/**
 * The parent families drawn in the overview's own chart: a step-parent's family
 * is listed apart under By marriage, so it is left out here, while an adoptive
 * or foster family, which stands for a set of parents of its own, is kept.
 */
export function chartFamilies(tree: GrampsTree, person: GrampsPerson) {
	return parentFamilies(tree, person).filter((family) => {
		const nonBlood = (["father", "mother"] as const)
			.map((role) => linkType(family, person.handle, role))
			.find((type) => !isBlood(type));
		return nonBlood === undefined || noteOf(nonBlood, false) !== BY_MARRIAGE;
	});
}

/** Blood parents, from the first family where the person is someone's blood child. */
export function bloodParents(tree: GrampsTree, person: GrampsPerson) {
	for (const family of parentFamilies(tree, person)) {
		const parents = (["father", "mother"] as const)
			.filter(
				(role) =>
					family[role] && isBlood(linkType(family, person.handle, role)),
			)
			.map((role) => tree.people.get(family[role] as string))
			.filter((parent): parent is GrampsPerson => parent !== undefined);
		if (parents.length) return parents;
	}
	return [];
}

function slug(text: string) {
	return (
		text
			.toLowerCase()
			.normalize("NFD")
			.replace(/[̀-ͯ]/g, "")
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-|-$/g, "") || "line"
	);
}

function surnameOf(person: GrampsPerson) {
	return person.names[0]?.surnames.join(" ") || person.names[0]?.first || "?";
}

interface FamilyPlan {
	note: string;
	/** Who the family's charts start at. */
	start: GrampsPerson[];
	/** The great-grandparents: each starts a line. */
	roots: GrampsPerson[];
}

/**
 * The great-grandparents above some grandparents: blood parents start lines in
 * this family (the grandparent does, when none are known); a step- or adoptive parent starts a family of their own. `seen`
 * holds every person already used as a root, so nobody starts two lines.
 */
function rootsAbove(
	tree: GrampsTree,
	grandparents: GrampsPerson[],
	seen: Set<string>,
	plain: boolean,
) {
	const roots: GrampsPerson[] = [];
	const others: FamilyPlan[] = [];
	for (const grandparent of grandparents) {
		const above = bloodParents(tree, grandparent);
		for (const parent of above.length ? above : [grandparent]) {
			if (seen.has(parent.handle)) continue;
			seen.add(parent.handle);
			roots.push(parent);
		}
		for (const family of parentFamilies(tree, grandparent)) {
			for (const role of ["father", "mother"] as const) {
				const handle = family[role];
				const person = handle ? tree.people.get(handle) : undefined;
				const type = linkType(family, grandparent.handle, role);
				if (!person || seen.has(person.handle) || isBlood(type)) continue;
				seen.add(person.handle);
				others.push({
					note: noteOf(type, plain),
					start: [person],
					roots: [person],
				});
			}
		}
	}
	return { roots, others };
}

export function planFamilies(
	tree: GrampsTree,
	home: GrampsPerson,
	plain = false,
): FamilyPlan[] {
	const plans: FamilyPlan[] = [];
	// One person starts one line: a head reached again through another family (the
	// wife's parents above both her husbands) is left to the family that had it first.
	const seen = new Set<string>();
	const { father, mother } = mainParents(tree, home);
	for (const parent of [father, mother]) {
		if (!parent) continue;
		const families = parentFamilies(tree, parent);
		if (!families.some((family) => family.father || family.mother)) {
			// Nobody known above them: the line starts at the parent.
			if (seen.has(parent.handle)) continue;
			seen.add(parent.handle);
			plans.push({ note: "", start: [parent], roots: [parent] });
		} else if (families.length > 1) {
			// One family per set of parents, starting at those parents.
			for (const family of families) {
				const start = (["father", "mother"] as const)
					.map((role) =>
						family[role] ? tree.people.get(family[role] as string) : undefined,
					)
					.filter((person): person is GrampsPerson => person !== undefined);
				const types = (["father", "mother"] as const).map((role) =>
					linkType(family, parent.handle, role),
				);
				const nonBlood = types.find((type) => !isBlood(type));
				const { roots, others } = rootsAbove(tree, start, seen, plain);
				plans.push({
					note: noteOf(nonBlood ?? "Birth", plain),
					start,
					roots,
				});
				plans.push(...others);
			}
		} else {
			const grandparents = [
				mainParents(tree, parent).father,
				mainParents(tree, parent).mother,
			].filter((person): person is GrampsPerson => person !== undefined);
			const { roots, others } = rootsAbove(tree, grandparents, seen, plain);
			plans.push({ note: "", start: roots, roots });
			plans.push(...others);
		}
	}
	return plans.filter((plan) => plan.roots.length > 0);
}

function buildStructure(tree: GrampsTree) {
	const home = tree.home ? tree.people.get(tree.home) : undefined;
	const families: FamilyInfo[] = [];
	const lines: LineInfo[] = [];
	const lineRoots = new Map<LineId, GrampsPerson>();
	const starts: { person: GrampsPerson; family: string }[] = [];
	if (home) {
		for (const plan of planFamilies(tree, home, plainParentLabels())) {
			const name = surnameOf(plan.roots[0] as GrampsPerson);
			let id = slug(name);
			while (families.some((family) => family.id === id)) id = `${id}-2`;
			const familyLines: LineId[] = [];
			for (const root of plan.roots) {
				let lineId = slug(surnameOf(root));
				if (lineRoots.has(lineId))
					lineId = slug(
						`${surnameOf(root)} ${root.names[0]?.first ?? root.id}`,
					);
				lineRoots.set(lineId, root);
				familyLines.push(lineId);
				lines.push({
					id: lineId,
					name: surnameOf(root),
					family: id,
					rootKey: root.id,
				});
			}
			families.push({
				id,
				name,
				note: plan.note,
				lines: familyLines,
				startKeys: plan.start.map((person) => person.id),
			});
			for (const person of plan.start) {
				if (!plan.roots.includes(person)) starts.push({ person, family: id });
			}
		}
	}
	const structure: Structure = { homeKey: home?.id ?? null, families, lines };
	return { structure, lineRoots, starts };
}

function blockedMediaFiles() {
	const ignore = path.join(dataRoot(), ".gitignore");
	if (!existsSync(ignore)) return new Set<string>();
	return new Set(
		readFileSync(ignore, "utf8")
			.split("\n")
			.map((line) => line.trim())
			// Files the data repo keeps out of git (photos of living people) are never shown.
			.filter((line) => line.startsWith("/") && /\.[A-Za-z0-9]+$/.test(line))
			.map((line) => path.join(dataRoot(), line)),
	);
}

/** Which images have a file that may be shown. */
export function imageFileFilter(tree: GrampsTree) {
	const blocked = blockedMediaFiles();
	return (object: GrampsObject) => {
		if (!object.mime.startsWith("image/")) return false;
		const file = mediaPathOf(tree, object.src);
		return (
			!blocked.has(file) &&
			existsSync(file) &&
			// The Ancestry exports list photos with no file ("."): skip them.
			statSync(file).isFile()
		);
	};
}

const indexes = new WeakMap<GrampsTree, Indexed>();

export function index(): Indexed {
	const tree = loadTree();
	const known = indexes.get(tree);
	if (known) return known;

	const { structure, lineRoots, starts } = buildStructure(tree);
	const direct = new Map<string, DirectEntry>();
	for (const [line, root] of lineRoots) {
		const walk = (
			person: GrampsPerson,
			generation: number,
			child: string | null,
		) => {
			if (direct.has(person.handle)) return;
			direct.set(person.handle, {
				line,
				generation,
				childHandle: child,
				proof: null,
			});
			if (person.tags.includes("Immigrant")) return;
			for (const parent of bloodParents(tree, person)) {
				walk(parent, generation + 1, person.handle);
			}
		};
		walk(root, 0, null);
	}

	// A family's parents below the great-grandparents (a parent's two sets
	// of parents) each belong to their father's line, or else their mother's.
	for (const { person } of starts) {
		const above = bloodParents(tree, person)
			.map((parent) => direct.get(parent.handle))
			.find((entry) => entry !== undefined && entry.generation === 0);
		if (!above) continue;
		direct.set(person.handle, {
			line: above.line,
			generation: -1,
			childHandle: null,
			proof: null,
		});
		for (const parent of bloodParents(tree, person)) {
			const entry = direct.get(parent.handle);
			if (entry && entry.generation === 0) entry.childHandle = person.handle;
		}
	}

	// Each person stands on their own grade: a weaker link further down
	// never lowers it (the user, 2026-12-03).
	for (const [handle, entry] of direct) {
		const person = tree.people.get(handle);
		entry.proof = person ? attributeLevel(person, PROOF_ATTRIBUTE) : null;
	}

	const homePath = new Set<string>();
	const stack = tree.home ? [tree.home] : [];
	while (stack.length) {
		const handle = stack.pop() as string;
		if (homePath.has(handle)) continue;
		homePath.add(handle);
		const person = tree.people.get(handle);
		if (!person) continue;
		for (const family of parentFamilies(tree, person)) {
			if (family.father) stack.push(family.father);
			if (family.mother) stack.push(family.mother);
		}
	}

	const isShowable = imageFileFilter(tree);
	const referenced = new Set<string>();
	for (const person of tree.people.values()) {
		for (const handle of person.objectHandles) referenced.add(handle);
	}
	for (const event of tree.events.values()) {
		for (const handle of event.objectHandles) referenced.add(handle);
	}
	const servableObjects = new Set<string>();
	for (const handle of referenced) {
		const object = tree.objects.get(handle);
		if (object && isShowable(object)) servableObjects.add(handle);
	}

	const indexed = { tree, structure, direct, homePath, servableObjects };
	indexes.set(tree, indexed);
	return indexed;
}

export function structure(): Structure {
	return index().structure;
}

export function lineRootKey(line: LineId) {
	return (
		structure().lines.find((candidate) => candidate.id === line)?.rootKey ?? ""
	);
}
