import { type LineId, lineInfo, type Structure } from "~/lib/lines.ts";

/**
 * The map is the one place lines have a colour, from five slots
 * validated all-pairs on the paper in both modes. With lines from more than one
 * family on the map, each family has its slot; with one family, each of its
 * lines does. Anyone past the fifth shares a neutral, told apart by the names.
 */
const SLOTS = [1, 2, 3, 4, 5].map((slot) => `var(--series-${slot})`);
const OTHER = "var(--series-other)";
const slotAt = (index: number) => SLOTS[Math.max(0, index)] ?? OTHER;

export interface MapSeries {
	by: "family" | "line";
	colorOf: (line: LineId) => string;
	/** `lines`: what the map shows when this entry is picked. */
	legend: { label: string; color: string; lines: LineId[] }[];
}

export function mapSeries(structure: Structure, lines: LineId[]): MapSeries {
	const families = [
		...new Set(lines.map((line) => lineInfo(structure, line)?.family ?? "")),
	];
	if (families.length === 1) {
		const family = structure.families.find((f) => f.id === families[0]);
		const order = family?.lines ?? lines;
		const colorOf = (line: LineId) => slotAt(order.indexOf(line));
		return {
			by: "line",
			colorOf,
			legend: order
				.filter((line) => lines.includes(line))
				.map((line) => ({
					label: lineInfo(structure, line)?.name ?? line,
					color: colorOf(line),
					lines: [line],
				})),
		};
	}
	const order = structure.families.map((family) => family.id);
	const slotOf = (family: string) => slotAt(order.indexOf(family));
	return {
		by: "family",
		colorOf: (line) => slotOf(lineInfo(structure, line)?.family ?? ""),
		legend: structure.families
			.filter((family) => families.includes(family.id))
			.map((family) => ({
				label: family.note
					? `${family.name}, ${family.note.toLowerCase()}`
					: family.name,
				color: slotOf(family.id),
				lines: family.lines,
			})),
	};
}
