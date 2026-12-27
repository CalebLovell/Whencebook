import type { DescendantGroup } from "~/lib/descendants.ts";
import type { LineSummary, OverviewNode, PersonSummary } from "~/lib/family.ts";
import type { LineId } from "~/lib/lines.ts";
import type { Markers } from "~/lib/markers.ts";

/**
 * The printed binder (`/print/...`, printed to PDF by a browser):
 * an overview page per side of the Home Person's family, numbered ancestor charts of
 * five generations each (a person on a chart's right edge whose parents are
 * known goes on to a chart of their own), and family charts of everyone
 * descended from one person. Letter paper, black ink: how sure we are is the
 * box's outline, never a colour.
 */

/** Generations on one ancestor chart. */
export const CHART_GENERATIONS = 5;

/** One line on an overview page, with the charts it takes in the binder. */
export interface PrintLine extends LineSummary {
	name: string;
	firstChart: number;
	lastChart: number;
}

export interface PrintOverview {
	home: PersonSummary;
	/** The Home Person's father or mother, up to the grandparents and their lines. */
	parent: OverviewNode;
	lines: PrintLine[];
	/** Lines a grandparent joins by a step-parent (keyed by the grandparent's key). */
	stepLines: Record<string, LineId[]>;
	builtAt: string;
}

/** One place on an ancestor chart: `slot` 1 is the chart's first person, 2–3 their parents and so on. */
export type ChartBox =
	| {
			kind: "person";
			slot: number;
			person: PersonSummary;
			/** The chart their parents go on to. */
			continues: number | null;
	  }
	| { kind: "unknown"; slot: number };

export interface PrintChart {
	number: number;
	total: number;
	line: LineId;
	lineName: string;
	/** The chart this one goes on from, and its first person's child there. */
	from: { number: number; childName: string } | null;
	/** Generation of the chart's first person, counted from the line's first ancestor (1). */
	firstGeneration: number;
	boxes: ChartBox[];
	builtAt: string;
}

export interface PrintFamily {
	group: DescendantGroup;
	/** Immigrant and ministry marks, by person key. */
	marks: Record<string, { immigrant: boolean; markers: Markers }>;
	builtAt: string;
}
