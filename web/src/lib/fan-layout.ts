import type { ChartBranch, ChartSlot } from "~/lib/family.ts";
import type { LineId } from "~/lib/lines.ts";

export interface FanArc {
	id: string;
	slot: ChartSlot;
	line: LineId | null;
	startAngle: number;
	endAngle: number;
	inner: number;
	outer: number;
}

export interface FanLayout {
	arcs: FanArc[];
	radius: number;
	hub: number;
	center: { id: string; slot: ChartSlot; line: LineId | null } | null;
}

const BRANCH_GAP = 0.012;

function ringBounds(generation: number, single: boolean) {
	const widths = single ? [84, 70, 58, 50, 46] : [66, 86, 54, 48, 46];
	const step = 44;
	let inner = 0;
	for (let g = 0; g < generation; g++) inner += widths[g] ?? step;
	return { inner, outer: inner + (widths[generation] ?? step) };
}

function leafWeights(bySlot: Map<number, ChartSlot>) {
	const weights = new Map<number, number>();
	const weigh = (ahnen: number): number => {
		const parents = [ahnen * 2, ahnen * 2 + 1].filter((a) => bySlot.has(a));
		const weight = parents.length
			? parents.reduce((sum, a) => sum + weigh(a), 0)
			: 1;
		weights.set(ahnen, weight);
		return weight;
	};
	weigh(1);
	return weights;
}

export function layoutFan(branches: ChartBranch[], single: boolean): FanLayout {
	const arcs: FanArc[] = [];
	let center: FanLayout["center"] = null;
	let deepest = 0;

	const prepared = branches.map((branch, index) => {
		const bySlot = new Map(branch.slots.map((slot) => [slot.ahnen, slot]));
		return { branch, index, bySlot, weights: leafWeights(bySlot) };
	});
	const total = prepared.reduce((sum, p) => sum + (p.weights.get(1) ?? 0), 0);
	const gaps = single ? 0 : BRANCH_GAP * branches.length;
	const span = 2 * Math.PI - gaps;
	let angle = single ? -Math.PI : -Math.PI / 2;

	for (const { branch, index, bySlot, weights } of prepared) {
		const place = (ahnen: number, start: number, end: number) => {
			const slot = bySlot.get(ahnen);
			if (!slot) return;
			const id = `${index}:${ahnen}`;
			const ring = single ? slot.generation : slot.generation + 1;
			deepest = Math.max(deepest, ring);
			if (single && ahnen === 1) center = { id, slot, line: branch.line };
			else {
				const { inner, outer } = ringBounds(ring, single);
				arcs.push({
					id,
					slot,
					line: branch.line,
					startAngle: start,
					endAngle: end,
					inner,
					outer,
				});
			}
			const own = weights.get(ahnen) ?? 1;
			let cursor = start;
			for (const parent of [ahnen * 2, ahnen * 2 + 1]) {
				if (!bySlot.has(parent)) continue;
				const width = ((end - start) * (weights.get(parent) ?? 0)) / own;
				place(parent, cursor, cursor + width);
				cursor += width;
			}
		};
		const width = total ? (span * (weights.get(1) ?? 0)) / total : 0;
		place(1, angle, angle + width);
		angle += width + (single ? 0 : BRANCH_GAP);
	}

	return {
		arcs,
		center,
		hub: ringBounds(0, single).outer,
		radius: ringBounds(deepest, single).outer,
	};
}

export function polar(radius: number, angle: number): [number, number] {
	return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}

export function arcPath(arc: FanArc) {
	const { inner, outer, startAngle, endAngle } = arc;
	const large = endAngle - startAngle > Math.PI ? 1 : 0;
	const [x0, y0] = polar(outer, startAngle);
	const [x1, y1] = polar(outer, endAngle);
	const [x2, y2] = polar(inner, endAngle);
	const [x3, y3] = polar(inner, startAngle);
	return `M${x0},${y0}A${outer},${outer} 0 ${large} 1 ${x1},${y1}L${x2},${y2}A${inner},${inner} 0 ${large} 0 ${x3},${y3}Z`;
}

export function shortYears(born: string, died: string) {
	const tidy = (value: string) =>
		value.replace(/^abt /, "c.").replace(/^(bef|aft|est) /, "");
	return `${tidy(born) || "?"}${died ? `–${tidy(died)}` : ""}`;
}
