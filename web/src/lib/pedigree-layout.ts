import type { ChartSlot } from "~/lib/family.ts";

export const PEDIGREE_BOX = {
	width: 212,
	height: 50,
	columnGap: 40,
	rowGap: 12,
};

type PersonSlot = Extract<ChartSlot, { kind: "person" }>;

export interface PedigreeBox {
	slot: PersonSlot;
	x: number;
	y: number;
	/** Everyone above this person whose boxes are folded away. */
	folded: PersonSlot[];
	/** Their parents are drawn. */
	open: boolean;
}

export interface PedigreeLayout {
	boxes: PedigreeBox[];
	/** The line from each person to their child, by the person's ahnen number. */
	links: { ahnen: number; d: string }[];
	width: number;
	height: number;
}

function bracket(fromX: number, fromY: number, toX: number, toY: number) {
	const midX = (fromX + toX) / 2;
	const drop = toY - fromY;
	const bend = Math.min(8, Math.abs(drop) / 2);
	if (bend < 1) return `M${fromX},${fromY}H${toX}`;
	const turn = Math.sign(drop) * bend;
	return `M${fromX},${fromY}H${midX - bend}Q${midX},${fromY} ${midX},${fromY + turn}V${toY - turn}Q${midX},${toY} ${midX + bend},${toY}H${toX}`;
}

/**
 * A compact pedigree: every box with no parents drawn takes the next row, and
 * everyone else is centred on their parents. Parents not found take no row, so
 * branches that end early leave no empty space. `isOpen` says whose parents are drawn.
 */
export function layoutPedigree(
	slots: ChartSlot[],
	isOpen: (slot: PersonSlot) => boolean,
): PedigreeLayout {
	const { width, height, columnGap, rowGap } = PEDIGREE_BOX;
	const bySlot = new Map(
		slots.flatMap((slot) =>
			slot.kind === "person" ? [[slot.ahnen, slot] as const] : [],
		),
	);
	const parentsOf = ({ ahnen }: PersonSlot) =>
		[bySlot.get(ahnen * 2), bySlot.get(ahnen * 2 + 1)].filter(
			(parent): parent is PersonSlot => parent !== undefined,
		);
	const everyoneAbove = (slot: PersonSlot): PersonSlot[] =>
		parentsOf(slot).flatMap((parent) => [parent, ...everyoneAbove(parent)]);

	const boxes: PedigreeBox[] = [];
	const links: PedigreeLayout["links"] = [];
	let nextTop = rowGap;
	let deepest = 0;

	const place = (slot: PersonSlot): number => {
		const x = slot.generation * (width + columnGap);
		deepest = Math.max(deepest, slot.generation);
		const above = parentsOf(slot);
		const open = above.length > 0 && isOpen(slot);
		const parents = (open ? above : []).map((parent) => ({
			ahnen: parent.ahnen,
			centre: place(parent),
		}));
		let y = nextTop;
		if (parents.length === 0) nextTop += height + rowGap;
		else {
			const centres = parents.map((parent) => parent.centre);
			y = (Math.min(...centres) + Math.max(...centres)) / 2 - height / 2;
		}
		const centre = y + height / 2;
		for (const parent of parents) {
			links.push({
				ahnen: parent.ahnen,
				d: bracket(x + width, centre, x + width + columnGap, parent.centre),
			});
		}
		boxes.push({ slot, x, y, open, folded: open ? [] : everyoneAbove(slot) });
		return centre;
	};

	const root = bySlot.get(1);
	if (root) place(root);

	return {
		boxes,
		links,
		width: deepest * (width + columnGap) + width,
		height: Math.max(nextTop, height + rowGap * 2),
	};
}

/** A filter that picks more people than this leaves the pedigree as it was opened. */
const PICKED_LIMIT = 40;

/** Everyone whose parents must be drawn for the picked people to be in view, by ahnen number. */
export function onTheWayTo(
	slots: ChartSlot[],
	picks: (person: PersonSlot["person"]) => boolean,
): ReadonlySet<number> {
	const picked = slots.flatMap((slot) =>
		slot.kind === "person" && picks(slot.person) ? [slot.ahnen] : [],
	);
	const way = new Set<number>();
	if (picked.length > PICKED_LIMIT) return way;
	for (const ahnen of picked)
		for (
			let child = Math.floor(ahnen / 2);
			child >= 1;
			child = Math.floor(child / 2)
		)
			way.add(child);
	return way;
}
