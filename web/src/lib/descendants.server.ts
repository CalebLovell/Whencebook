import { statSync } from "node:fs";
import { formatDate, sortKeyOf, yearOf } from "~/lib/dates.ts";
import type {
	DescendantBranch,
	DescendantGroup,
	DescendantNode,
	DescendantPerson,
	DescendantsData,
} from "~/lib/descendants.ts";
import {
	familyFile,
	type GrampsEvent,
	type GrampsPerson,
	type GrampsTree,
} from "~/lib/gramps.server.ts";
import type { LineInfo } from "~/lib/lines.ts";
import { plainParentLabels } from "~/lib/manifest.server.ts";
import {
	bloodParents,
	type Indexed,
	index,
	parentFamilies,
} from "~/lib/structure.server.ts";

/**
 * Descendant views, from the Family tree. With "me", every line's section:
 * the great-grandparent's parents and all their children's families, down to
 * the living. A couple's descendants are drawn under the husband's line only.
 * Living people (Private in Gramps) are drawn but have no page.
 */

function nameOf(person: GrampsPerson) {
	const name = person.names[0];
	if (!name) return "(no name)";
	return (
		[
			name.title,
			name.first,
			name.nick ? `"${name.nick}"` : "",
			name.surnames.join(" "),
			name.suffix,
		]
			.filter(Boolean)
			.join(" ")
			.replace(/\s+/g, " ")
			.trim() || "(no name)"
	);
}

function eventOf(tree: GrampsTree, person: GrampsPerson, types: string[]) {
	for (const type of types) {
		for (const ref of person.eventRefs) {
			if (ref.role !== "Primary") continue;
			const event = tree.events.get(ref.handle);
			if (event?.type === type) return event;
		}
	}
	return null;
}

function describe(tree: GrampsTree, event: GrampsEvent | null) {
	if (!event) return "";
	const place = event.placeHandle
		? tree.places.get(event.placeHandle)
		: undefined;
	return [formatDate(event.date), place?.title ?? ""]
		.filter(Boolean)
		.join(", ");
}

function context(indexed: Indexed) {
	const { tree, structure } = indexed;
	const shown = new Set<string>();
	const livingShown = new Set<string>();
	const thisYear = new Date().getFullYear();

	const personOf = (handle: string): DescendantPerson | null => {
		const person = tree.people.get(handle);
		if (!person) return null;
		const birth = eventOf(tree, person, ["Birth", "Baptism", "Christening"]);
		const death = eventOf(tree, person, ["Death", "Burial"]);
		const born = yearOf(birth?.date ?? null);
		const died = yearOf(death?.date ?? null);
		const living = person.private && death === null;
		shown.add(handle);
		if (living) livingShown.add(handle);
		let years = "";
		if (death) years = `${born ?? "?"}–${died ?? "?"}`;
		else if (!living)
			years = born ? `b. ${born}, death not recorded` : "death not recorded";
		else if (born && thisYear - born > 105)
			years = `b. ${born}, death not recorded`;
		else if (born) years = `b. ${born}`;
		return {
			id: person.id,
			name: nameOf(person),
			years,
			living,
			born: describe(tree, birth),
			died: death
				? `${death.type === "Burial" ? "Buried " : ""}${describe(tree, death)}`
				: "",
			onPath: indexed.homePath.has(handle),
			isHome: handle === tree.home,
			lifeStory: person.tags.includes("Life story"),
			href: person.private ? null : person.id,
		};
	};

	const birthKey = (handle: string) => {
		const person = tree.people.get(handle);
		return person
			? sortKeyOf(eventOf(tree, person, ["Birth"])?.date ?? null)
			: "9999";
	};

	/**
	 * One person and their descendants. `elsewhere` names, for some people, the
	 * section that already draws their children.
	 */
	const nodeOf = (
		handle: string,
		seen: Set<string>,
		adopted: boolean,
		elsewhere: Map<string, string>,
	): DescendantNode | null => {
		const gramps = tree.people.get(handle);
		const person = personOf(handle);
		if (!person || !gramps) return null;
		if (seen.has(handle)) {
			return {
				person,
				adopted,
				repeat: true,
				unions: [],
				childrenNote: "",
				names: person.name.toLowerCase(),
			};
		}
		seen.add(handle);
		const childrenElsewhere = elsewhere.get(handle);
		const families = gramps.parentIn
			.map((familyHandle) => tree.families.get(familyHandle))
			.filter((family) => family !== undefined)
			.map((family) => {
				const marriage =
					family.eventHandles
						.map((eventHandle) => tree.events.get(eventHandle))
						.find((event) => event?.type === "Marriage") ?? null;
				return { family, marriage };
			})
			.sort((a, b) =>
				sortKeyOf(a.marriage?.date ?? null).localeCompare(
					sortKeyOf(b.marriage?.date ?? null),
				),
			);
		const unions = families.map(({ family, marriage }) => {
			const spouseHandle =
				family.father === handle ? family.mother : family.father;
			const children = childrenElsewhere
				? []
				: [...family.children]
						.sort((a, b) => birthKey(a).localeCompare(birthKey(b)))
						.map((child) => {
							const relation = family.childRelations.get(child);
							const isAdopted =
								!plainParentLabels() &&
								(relation?.father === "Adopted" ||
									relation?.mother === "Adopted");
							return nodeOf(child, seen, isAdopted, elsewhere);
						})
						.filter((node) => node !== null);
			return {
				spouse: spouseHandle ? personOf(spouseHandle) : null,
				marriage: marriage ? formatDate(marriage.date) : "",
				children,
			};
		});
		const names = [
			person.name,
			...unions.flatMap((union) => [
				union.spouse?.name ?? "",
				...union.children.map((child) => child.names),
			]),
		]
			.join("\n")
			.toLowerCase();
		return {
			person,
			adopted,
			repeat: false,
			unions,
			childrenNote: childrenElsewhere
				? `Their children are under ${childrenElsewhere}.`
				: "",
			names,
		};
	};

	const rootHandles = new Map(
		structure.lines.map((line) => [
			tree.peopleById.get(line.rootKey)?.handle ?? "",
			line,
		]),
	);

	/** A line root whose husband starts another line: their children are drawn there. */
	const childrenUnder = (root: GrampsPerson) => {
		for (const familyHandle of root.parentIn) {
			const family = tree.families.get(familyHandle);
			if (!family || family.mother !== root.handle || !family.father) continue;
			const husbandLine = rootHandles.get(family.father);
			if (husbandLine) return husbandLine.name;
		}
		return undefined;
	};

	/** A great-grandparent's section: their parents, with all their children. */
	const branchOf = (line: LineInfo): DescendantBranch => {
		const root = tree.peopleById.get(line.rootKey);
		const elsewhere = new Map<string, string>();
		const under = root ? childrenUnder(root) : undefined;
		if (root && under) elsewhere.set(root.handle, under);
		const parents = root ? bloodParents(tree, root) : [];
		const family = root
			? parentFamilies(tree, root).find((candidate) =>
					parents.some(
						(parent) =>
							candidate.father === parent.handle ||
							candidate.mother === parent.handle,
					),
				)
			: undefined;
		const top = family?.father ?? family?.mother ?? null;
		const subject = root ? nameOf(root) : line.name;
		if (!root || !top) {
			const node = root
				? nodeOf(root.handle, new Set(), false, elsewhere)
				: null;
			return {
				label: line.name,
				line: line.id,
				subtitle: `${subject}'s parents aren't in the tree yet.`,
				roots: node ? [node] : [],
			};
		}
		const node = nodeOf(top, new Set(), false, elsewhere);
		return {
			label: line.name,
			line: line.id,
			subtitle: `Parents, brothers and sisters of ${subject}`,
			roots: node ? [node] : [],
		};
	};

	const groups = (): DescendantGroup[] =>
		structure.families.map((family) => ({
			id: family.id,
			name: `${family.name} family`,
			note: family.note,
			branches: structure.lines
				.filter((line) => line.family === family.id)
				.map(branchOf),
		}));

	/** One person and everyone descended from them. */
	const personGroup = (key: string): DescendantGroup | null => {
		const person = tree.peopleById.get(key);
		if (!person) return null;
		const node = nodeOf(person.handle, new Set(), false, new Map());
		if (!node) return null;
		return {
			id: key,
			name: `Descendants of ${node.person.name}`,
			note: "",
			branches: [
				{
					label: node.person.name,
					line: indexed.direct.get(person.handle)?.line ?? "",
					subtitle: "Children, grandchildren and on down, with their spouses",
					roots: [node],
				},
			],
		};
	};

	const finish = (chosen: DescendantGroup[]): DescendantsData => ({
		available: true,
		people: shown.size,
		living: livingShown.size,
		builtAt: new Date(statSync(familyFile()).mtimeMs).toLocaleDateString(
			"en-CA",
		),
		groups: chosen,
	});

	return { groups, personGroup, finish };
}

/**
 * Descendants for the chart pages. "me" is every family; anyone else is drawn
 * from themselves down.
 */
export function descendants(root: string): DescendantsData {
	const indexed = index();
	const view = context(indexed);
	if (root === "me") return view.finish(view.groups());
	const group = view.personGroup(root);
	return view.finish(group ? [group] : []);
}
