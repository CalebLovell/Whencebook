import { statSync } from "node:fs";
import { descendants } from "~/lib/descendants.server.ts";
import type { DescendantNode } from "~/lib/descendants.ts";
import { lineSummaries, overview, summarize } from "~/lib/family.server.ts";
import { familyFile, type GrampsTree } from "~/lib/gramps.server.ts";
import type { LineId } from "~/lib/lines.ts";
import { markersOf } from "~/lib/markers.server.ts";
import {
	CHART_GENERATIONS,
	type ChartBox,
	type PrintChart,
	type PrintFamily,
	type PrintOverview,
} from "~/lib/print.ts";
import {
	index,
	linkType,
	mainParents,
	parentFamilies,
} from "~/lib/structure.server.ts";

function builtAt() {
	return new Date(statSync(familyFile()).mtimeMs).toLocaleDateString("en-US", {
		day: "numeric",
		month: "long",
		year: "numeric",
	});
}

interface PlannedChart {
	number: number;
	line: LineId;
	rootHandle: string;
	from: { number: number; childHandle: string | null } | null;
}

interface Plan {
	charts: PlannedChart[];
	/** "chart:handle" for a person on a chart's right edge, to the chart their parents go on. */
	continues: Map<string, number>;
}

const plans = new WeakMap<GrampsTree, Plan>();

/**
 * Every ancestor chart in the binder, numbered line by line in the families'
 * order. A line starts at its first ancestor; anyone on a chart's last
 * generation with known parents starts a chart of their own, numbered after
 * the charts already planned (so a chart's follow-ons sit together).
 */
function plan(): Plan {
	const indexed = index();
	const { tree } = indexed;
	const known = plans.get(tree);
	if (known) return known;
	const charts: PlannedChart[] = [];
	const continues = new Map<string, number>();
	for (const line of indexed.structure.lines) {
		const root = tree.peopleById.get(line.rootKey);
		if (!root) continue;
		const started = new Set<string>();
		const queue: Omit<PlannedChart, "number">[] = [
			{ line: line.id, rootHandle: root.handle, from: null },
		];
		while (queue.length > 0) {
			const next = queue.shift() as Omit<PlannedChart, "number">;
			if (started.has(next.rootHandle)) continue;
			started.add(next.rootHandle);
			const number = charts.length + 1;
			charts.push({ ...next, number });
			const walk = (handle: string, depth: number, child: string | null) => {
				const person = tree.people.get(handle);
				if (!person || person.tags.includes("Immigrant")) return;
				const { father, mother } = mainParents(tree, person);
				if (!father && !mother) return;
				if (depth === CHART_GENERATIONS - 1) {
					queue.push({
						line: line.id,
						rootHandle: handle,
						from: { number, childHandle: child },
					});
					return;
				}
				for (const parent of [father, mother]) {
					if (parent) walk(parent.handle, depth + 1, handle);
				}
			};
			walk(next.rootHandle, 0, null);
		}
	}
	// Number each follow-on chart from where it was planned.
	for (const chart of charts) {
		if (chart.from)
			continues.set(`${chart.from.number}:${chart.rootHandle}`, chart.number);
	}
	const result = { charts, continues };
	plans.set(tree, result);
	return result;
}

export function printChart(number: number): PrintChart | null {
	const indexed = index();
	const { tree, structure } = indexed;
	const { charts, continues } = plan();
	const chart = charts[number - 1];
	const root = chart ? tree.people.get(chart.rootHandle) : undefined;
	if (!chart || !root) return null;
	const boxes: ChartBox[] = [];
	const walk = (handle: string, slot: number, depth: number) => {
		const person = tree.people.get(handle);
		if (!person) return;
		const summary = summarize(indexed, person);
		const last = depth === CHART_GENERATIONS - 1;
		boxes.push({
			kind: "person",
			slot,
			person: summary,
			continues: last ? (continues.get(`${number}:${handle}`) ?? null) : null,
		});
		if (last || summary.immigrant) return;
		const { father, mother } = mainParents(tree, person);
		if (!father && !mother) return;
		[father, mother].forEach((parent, index) => {
			if (parent) walk(parent.handle, slot * 2 + index, depth + 1);
			else boxes.push({ kind: "unknown", slot: slot * 2 + index });
		});
	};
	walk(root.handle, 1, 0);
	const child = chart.from?.childHandle
		? tree.people.get(chart.from.childHandle)
		: undefined;
	return {
		number,
		total: charts.length,
		line: chart.line,
		lineName:
			structure.lines.find((line) => line.id === chart.line)?.name ??
			chart.line,
		from: chart.from
			? {
					number: chart.from.number,
					childName: child ? summarize(indexed, child).name : "",
				}
			: null,
		firstGeneration: (indexed.direct.get(root.handle)?.generation ?? 0) + 1,
		boxes,
		builtAt: builtAt(),
	};
}

/** One side of the Home Person's family: 0 the father's, 1 the mother's. */
export function printOverview(side: 0 | 1): PrintOverview | null {
	const indexed = index();
	const { tree, structure } = indexed;
	const data = overview();
	const parent = data.tree?.parents[side];
	if (!data.tree?.person || !parent) return null;
	const { charts } = plan();
	const lineOfRoot = new Map(
		structure.lines.map((line) => [line.rootKey, line.id]),
	);
	const stepLines: Record<string, LineId[]> = {};
	for (const grandparent of parent.parents) {
		const person = grandparent.person
			? tree.peopleById.get(grandparent.person.key)
			: undefined;
		if (!person) continue;
		for (const family of parentFamilies(tree, person)) {
			for (const role of ["father", "mother"] as const) {
				const handle = family[role];
				if (!handle || linkType(family, person.handle, role) !== "Stepchild")
					continue;
				const line = lineOfRoot.get(tree.people.get(handle)?.id ?? "");
				if (line)
					stepLines[person.id] = [...(stepLines[person.id] ?? []), line];
			}
		}
	}
	return {
		home: data.tree.person,
		parent,
		lines: lineSummaries().map((summary) => {
			const numbers = charts
				.filter((chart) => chart.line === summary.line)
				.map((chart) => chart.number);
			return {
				...summary,
				name:
					structure.lines.find((line) => line.id === summary.line)?.name ??
					summary.line,
				firstChart: Math.min(...numbers),
				lastChart: Math.max(...numbers),
			};
		}),
		stepLines,
		builtAt: builtAt(),
	};
}

/** Everyone descended from one person, with their spouses. */
export function printFamily(key: string): PrintFamily | null {
	const data = descendants(key);
	const group = data.available ? data.groups[0] : undefined;
	if (!group) return null;
	const { tree } = index();
	const marks: PrintFamily["marks"] = {};
	const mark = (id: string) => {
		const person = tree.peopleById.get(id);
		if (person && !(id in marks))
			marks[id] = {
				immigrant: person.tags.includes("Immigrant"),
				markers: markersOf(tree, person),
			};
	};
	const walk = (node: DescendantNode) => {
		mark(node.person.id);
		for (const union of node.unions) {
			if (union.spouse) mark(union.spouse.id);
			union.children.forEach(walk);
		}
	};
	group.branches.flatMap((branch) => branch.roots).forEach(walk);
	return { group, marks, builtAt: builtAt() };
}

/**
 * Every page of the binder, in order: the two overviews, the numbered ancestor
 * charts, then one family chart per line's first ancestor. Used by
 * `scripts/binder.ts`.
 */
export function binderPages(): { name: string; path: string }[] {
	const { structure } = index();
	const pages: { name: string; path: string }[] = [];
	for (const [side, name] of [
		[0, "father"],
		[1, "mother"],
	] as const) {
		if (printOverview(side))
			pages.push({ name: `overview-${name}`, path: `/print/overview/${name}` });
	}
	for (const chart of plan().charts) {
		const n = String(chart.number).padStart(3, "0");
		pages.push({ name: `chart-${n}`, path: `/print/chart/${chart.number}` });
	}
	for (const line of structure.lines) {
		if (printFamily(line.rootKey))
			pages.push({
				name: `family-${line.id}`,
				path: `/print/family/${line.rootKey}`,
			});
	}
	return pages;
}
