import { memo, useMemo } from "react";
import { useChartLook } from "~/components/chart-look.tsx";
import {
	type ChartPointer,
	chartHandlers,
} from "~/components/chart-person-card.tsx";
import { EndFlag } from "~/components/person-marks.tsx";
import { slotLabel } from "~/lib/chart-colors.ts";
import type { DescendantPerson } from "~/lib/descendants.ts";
import type { AncestorTree, ChartSlot } from "~/lib/family.ts";
import {
	arcPath,
	type FanArc,
	layoutFan,
	polar,
	shortYears,
} from "~/lib/fan-layout.ts";
import type { LineId } from "~/lib/lines.ts";
import { cn } from "~/lib/utils.ts";

/**
 * Someone pointed at in a chart: an ancestor slot in the fan or pedigree, or
 * a person in the descendant chart.
 */
export type ChartSelection =
	| { id: string; slot: ChartSlot; line: LineId | null; living?: undefined }
	| {
			id: string;
			slot?: undefined;
			line: LineId | null;
			living: { person: DescendantPerson; adopted: boolean };
	  };

function isTangential(arc: FanArc) {
	const middleRadius = (arc.inner + arc.outer) / 2;
	const arcLength = (arc.endAngle - arc.startAngle) * middleRadius;
	return arcLength > 70 && arc.outer - arc.inner >= 50;
}

function ArcLabel({ arc }: { arc: FanArc }) {
	const { slot, inner, outer, startAngle, endAngle } = arc;
	const tangential = isTangential(arc);
	const middleAngle = (startAngle + endAngle) / 2;
	const middleRadius = (inner + outer) / 2;
	const arcLength = (endAngle - startAngle) * middleRadius;
	const [x, y] = polar(middleRadius, middleAngle);
	const degrees = (middleAngle * 180) / Math.PI;
	const fill = useChartLook().paint(slot).text;

	if (slot.kind === "unknown") {
		if (arcLength < 9) return null;
		return (
			<text
				x={x}
				y={y}
				textAnchor="middle"
				dominantBaseline="central"
				fontSize={11}
				fill="var(--muted)"
			>
				?
			</text>
		);
	}

	const { person } = slot;
	const ringWidth = outer - inner;
	if (tangential) {
		const upright = Math.cos(middleAngle) < 0 ? degrees + 180 : degrees;
		const wide = arcLength > 120;
		return (
			<text
				transform={`translate(${x},${y}) rotate(${upright})`}
				textAnchor="middle"
				fill={fill}
				fontSize={wide ? 14 : 12}
				fontWeight={600}
			>
				<tspan x={0} dy="-0.2em">
					{wide ? person.shortName : person.surname}
				</tspan>
				<tspan x={0} dy="1.3em" fontWeight={400} fontSize={wide ? 12 : 10.5}>
					{shortYears(person.born, person.died)}
				</tspan>
			</text>
		);
	}

	if (arcLength < 10) return null;
	const onLeft = Math.sin(middleAngle) < 0;
	const fontSize = Math.min(11, Math.max(8.5, arcLength * 0.6));
	const maxChars = Math.floor((ringWidth - 6) / (fontSize * 0.56));
	const surname = person.surname || person.shortName;
	const label =
		surname.length > maxChars
			? `${surname.slice(0, Math.max(1, maxChars - 1))}…`
			: surname;
	return (
		<text
			transform={`translate(${x},${y}) rotate(${onLeft ? degrees + 90 : degrees - 90})`}
			textAnchor="middle"
			dominantBaseline="central"
			fontSize={fontSize}
			fill={fill}
		>
			{label}
		</text>
	);
}

const POLE = { short: 16, long: 40 };
/** Room a flag needs along the rim before its neighbours crowd it. */
const FLAG_ROOM = 30;

function endFlagOf(arc: FanArc) {
	return arc.slot.kind === "person" ? arc.slot.person.markers.endFlag : null;
}

/**
 * Immigrants, colonists and brick walls end their branch, so their slice is always on the rim: a flag on
 * a pole stands out from it. Neighbours close together alternate pole lengths
 * so their flags don't cover each other, and a crowded wheel keeps only the immigrants' flags.
 */
function RimFlags({ arcs, radius }: { arcs: FanArc[]; radius: number }) {
	const { faded } = useChartLook();
	const ends = arcs.filter((arc) => endFlagOf(arc));
	const crowdedWheel = ends.length * FLAG_ROOM > 2 * Math.PI * radius;
	const flagged = ends
		.filter((arc) => !crowdedWheel || endFlagOf(arc)?.kind === "immigrant")
		.sort((a, b) => a.startAngle + a.endAngle - (b.startAngle + b.endAngle));
	let previous: { x: number; y: number; long: boolean } | null = null;
	return flagged.map((arc) => {
		const endFlag = endFlagOf(arc);
		if (!endFlag || arc.slot.kind !== "person") return null;
		const middleAngle = (arc.startAngle + arc.endAngle) / 2;
		const [shortX, shortY] = polar(arc.outer + POLE.short, middleAngle);
		const crowded =
			previous !== null &&
			!previous.long &&
			Math.hypot(shortX - previous.x, shortY - previous.y) < 28;
		const length = crowded ? POLE.long : POLE.short;
		const [x0, y0] = polar(arc.outer, middleAngle);
		const [x1, y1] = polar(arc.outer + length, middleAngle);
		previous = { x: x1, y: y1, long: crowded };
		const leftward = Math.sin(middleAngle) < 0;
		return (
			<g
				key={`${arc.id}-flag`}
				opacity={faded(arc.slot.person) ? 0.15 : undefined}
			>
				<line
					x1={x0}
					y1={y0}
					x2={x1}
					y2={y1}
					stroke="var(--muted)"
					strokeWidth={1}
				/>
				<EndFlag
					endFlag={endFlag}
					x={leftward ? x1 - 24 : x1}
					y={y1 - 8}
					width={24}
					height={16}
				/>
			</g>
		);
	});
}

function personOf(slot: ChartSlot) {
	return slot.kind === "person" ? slot.person : null;
}

const Slices = memo(function Slices({
	arcs,
	radius,
	selectedId,
	pointer,
}: {
	arcs: FanArc[];
	radius: number;
	selectedId: string | null;
	pointer: ChartPointer;
}) {
	const { paint, faded, stands } = useChartLook();
	return (
		<>
			{arcs.map((arc) => {
				const selected = arc.id === selectedId;
				const unknown = arc.slot.kind === "unknown";
				return (
					// biome-ignore lint/a11y/useSemanticElements: an SVG slice can't be a <button>
					<path
						key={arc.id}
						d={arcPath(arc)}
						role="button"
						tabIndex={0}
						aria-label={slotLabel(arc.slot)}
						aria-pressed={selected}
						fill={paint(arc.slot).fill}
						stroke={
							selected
								? "var(--accent)"
								: unknown
									? "var(--rule)"
									: "var(--paper)"
						}
						strokeWidth={selected ? 3 : 1.25}
						strokeDasharray={unknown && !selected ? "3 3" : undefined}
						className={cn(
							"cursor-pointer transition-opacity outline-none hover:opacity-80 focus-visible:opacity-80",
							faded(personOf(arc.slot)) && "opacity-15",
						)}
						{...chartHandlers(pointer, {
							id: arc.id,
							slot: arc.slot,
							line: arc.line,
						})}
					/>
				);
			})}
			<g pointerEvents="none">
				{arcs
					.filter((arc) => !stands || !faded(personOf(arc.slot)))
					.map((arc) => (
						<g key={arc.id}>
							<ArcLabel arc={arc} />
						</g>
					))}
				<RimFlags arcs={arcs} radius={radius} />
			</g>
		</>
	);
});

/** The way down from one person to the middle, outlined over the slices. */
function Trace({ arcs, id }: { arcs: FanArc[]; id: string | null }) {
	const [branch, own] = (id ?? "").split(":");
	const steps = new Set<string>();
	for (let ahnen = Number(own ?? 0); ahnen >= 1; ahnen >>= 1)
		steps.add(`${branch}:${ahnen}`);
	if (steps.size === 0) return null;
	return (
		<g pointerEvents="none">
			{arcs
				.filter((arc) => steps.has(arc.id))
				.map((arc) => (
					<path
						key={arc.id}
						d={arcPath(arc)}
						fill="none"
						stroke="var(--accent)"
						strokeWidth={3}
						strokeLinejoin="round"
					/>
				))}
		</g>
	);
}

export function FanChart({
	tree,
	hubLabel,
	selectedId,
	tracedId,
	pointer,
}: {
	tree: AncestorTree;
	/** What the empty centre says when several lines share the wheel. */
	hubLabel: string;
	/** The person whose card is pinned, outlined in the chart. */
	selectedId: string | null;
	/** Whose way down to the middle is outlined. */
	tracedId: string | null;
	pointer: ChartPointer;
}) {
	const { paint } = useChartLook();
	const layout = useMemo(
		() => layoutFan(tree.branches, tree.root !== null),
		[tree],
	);
	const size = layout.radius + POLE.long + 14;
	const center = layout.center;

	return (
		<svg
			viewBox={`${-size} ${-size} ${size * 2} ${size * 2}`}
			className="block h-auto w-full font-sans"
			aria-label="Fan chart of ancestors"
		>
			<Slices
				arcs={layout.arcs}
				radius={layout.radius}
				selectedId={selectedId}
				pointer={pointer}
			/>
			<Trace arcs={layout.arcs} id={tracedId} />
			{center && center.slot.kind === "person" ? (
				// biome-ignore lint/a11y/useSemanticElements: an SVG disc can't be a <button>
				<g
					role="button"
					tabIndex={0}
					aria-label={slotLabel(center.slot)}
					aria-pressed={center.id === selectedId}
					className="cursor-pointer outline-none"
					{...chartHandlers(pointer, center)}
				>
					<circle
						r={layout.hub - 2}
						fill={paint(center.slot).fill}
						stroke={center.id === selectedId ? "var(--accent)" : "var(--paper)"}
						strokeWidth={3}
					/>
					<text
						textAnchor="middle"
						fill={paint(center.slot).text}
						pointerEvents="none"
					>
						<tspan x={0} dy="-0.3em" fontSize={15} fontWeight={600}>
							{center.slot.person.shortName}
						</tspan>
						<tspan x={0} dy="1.4em" fontSize={12}>
							{shortYears(center.slot.person.born, center.slot.person.died)}
						</tspan>
					</text>
				</g>
			) : (
				<text
					textAnchor="middle"
					dominantBaseline="central"
					fontSize={15}
					fill="var(--muted)"
					pointerEvents="none"
				>
					{hubLabel}
				</text>
			)}
		</svg>
	);
}
