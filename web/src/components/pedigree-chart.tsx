import { Minus, Plus } from "lucide-react";
import { type CSSProperties, memo, type ReactNode, useMemo } from "react";
import { useChartLook } from "~/components/chart-look.tsx";
import {
	type ChartPointer,
	chartHandlers,
} from "~/components/chart-person-card.tsx";
import { EndFlag } from "~/components/person-marks.tsx";
import { slotLabel } from "~/lib/chart-colors.ts";
import type { ChartSlot, PersonSummary } from "~/lib/family.ts";
import { shortYears } from "~/lib/fan-layout.ts";
import type { LineId } from "~/lib/lines.ts";
import { arrivalText } from "~/lib/markers.ts";
import {
	layoutPedigree,
	PEDIGREE_BOX,
	type PedigreeBox,
	type PedigreeLayout,
} from "~/lib/pedigree-layout.ts";
import { cn } from "~/lib/utils.ts";

function boxStyle({ x, y }: { x: number; y: number }): CSSProperties {
	return {
		left: x,
		top: y,
		width: PEDIGREE_BOX.width,
		height: PEDIGREE_BOX.height,
	};
}

/** Immigrants show where they came from; everyone else their birth town. */
function placeText(person: PersonSummary) {
	const { origin } = person.markers;
	if (!person.immigrant) return person.birthPlace.split(",")[0];
	const when = origin ? arrivalText(origin) : "";
	return [origin?.country || "Abroad", when && `→ ${when}`]
		.filter(Boolean)
		.join(" ");
}

/**
 * Opens or folds the generations above a person where they stand. Folded, it
 * says how many people are up there, and how many of them the filters pick.
 */
function FoldButton({
	box,
	onToggle,
}: {
	box: PedigreeBox;
	onToggle: () => void;
}) {
	const { stands } = useChartLook();
	const { name } = box.slot.person;
	if (box.open) {
		return (
			<button
				type="button"
				aria-label={`Hide the ancestors of ${name}`}
				aria-expanded
				onClick={onToggle}
				className="absolute top-1/2 left-full z-10 flex size-5 translate-x-1 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-rule-strong bg-surface text-muted opacity-0 pointer-coarse:opacity-60 transition-opacity hover:border-accent hover:text-accent focus-visible:opacity-100 group-hover/box:opacity-100"
			>
				<Minus aria-hidden="true" className="size-3" />
			</button>
		);
	}
	const total = box.folded.length;
	if (total === 0) return null;
	const picked = stands
		? box.folded.filter(({ person }) => stands(person)).length
		: null;
	const text = picked ? `${picked} of ${total}` : String(total);
	return (
		<button
			type="button"
			aria-label={`Show the ${total} ancestors of ${name}`}
			aria-expanded={false}
			title={`Show ${total} more ${total === 1 ? "ancestor" : "ancestors"}${picked ? `, ${picked} of them picked by the filters` : ""}`}
			onClick={onToggle}
			className={cn(
				"absolute top-1/2 left-full z-10 flex h-6 translate-x-1.5 -translate-y-1/2 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-full pr-2 pl-1.5 text-[12px] tabular-nums transition-colors",
				picked === 0
					? "bg-wash text-muted hover:text-ink"
					: "bg-accent-soft font-semibold text-accent hover:bg-accent hover:text-surface",
			)}
		>
			<Plus aria-hidden="true" className="size-3" />
			{text}
		</button>
	);
}

function PersonBox({
	box,
	selected,
	onWay,
	pointer,
	line,
}: {
	box: PedigreeBox;
	selected: boolean;
	/** They lead to someone the filters pick, so they stay readable. */
	onWay: boolean;
	pointer: ChartPointer;
	line: LineId | null;
}) {
	const { paint, faded, stands } = useChartLook();
	const { slot } = box;
	const { person } = slot;
	const place = placeText(person);
	return (
		<button
			type="button"
			aria-label={slotLabel(slot)}
			aria-pressed={selected}
			{...chartHandlers(pointer, { id: String(slot.ahnen), slot, line })}
			className={cn(
				"flex size-full cursor-pointer overflow-hidden rounded-lg border bg-surface text-left text-ink shadow-raise transition-[border-color,box-shadow,opacity] hover:border-accent hover:shadow-float",
				selected
					? "border-accent ring-2 ring-accent"
					: stands?.(person)
						? "border-accent ring-1 ring-accent"
						: "border-rule-strong",
				faded(person) &&
					(onWay
						? "opacity-70 hover:opacity-100"
						: "opacity-30 hover:opacity-100"),
			)}
		>
			<span
				aria-hidden="true"
				className="w-2 shrink-0"
				style={{ background: paint(slot).fill }}
			/>
			<span className="flex min-w-0 flex-1 flex-col justify-center px-2.5">
				<span className="truncate font-display font-semibold text-[15px] leading-[1.25]">
					{person.name}
				</span>
				<span className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-muted leading-[1.35]">
					<span className="min-w-0 truncate">
						<span className="tabular-nums">
							{shortYears(person.born, person.died)}
						</span>
						{place ? ` · ${place}` : ""}
					</span>
					<span className="ml-auto flex shrink-0 items-center gap-1">
						{person.markers.endFlag ? (
							<EndFlag
								endFlag={person.markers.endFlag}
								className="h-3 w-[18px]"
							/>
						) : null}
					</span>
				</span>
			</span>
		</button>
	);
}

const Boxes = memo(function Boxes({
	layout,
	line,
	selectedId,
	way,
	pointer,
	onToggle,
}: {
	layout: PedigreeLayout;
	way: ReadonlySet<number>;
	line: LineId | null;
	selectedId: string | null;
	pointer: ChartPointer;
	onToggle: (ahnen: number, open: boolean) => void;
}) {
	return layout.boxes.map((box) => (
		<div
			key={box.slot.ahnen}
			id={box.slot.ahnen === 1 && line ? `line-${line}` : undefined}
			data-first-person={box.slot.ahnen === 1 ? "" : undefined}
			className="group/box absolute scroll-mt-[max(12rem,40vh)]"
			style={boxStyle(box)}
		>
			<PersonBox
				box={box}
				selected={selectedId === String(box.slot.ahnen)}
				onWay={way.has(box.slot.ahnen)}
				pointer={pointer}
				line={line}
			/>
			<FoldButton
				box={box}
				onToggle={() => onToggle(box.slot.ahnen, !box.open)}
			/>
		</div>
	));
});

export function PedigreeChart({
	slots,
	line,
	isOpen,
	way,
	onToggle,
	selectedId,
	tracedId,
	pointer,
}: {
	slots: ChartSlot[];
	line: LineId | null;
	isOpen: (ahnen: number, generation: number) => boolean;
	/** Everyone between the first person and the people the filters pick. */
	way: ReadonlySet<number>;
	onToggle: (ahnen: number, open: boolean) => void;
	selectedId: string | null;
	/** Whose way down to the first person is drawn over the lines. */
	tracedId: string | null;
	pointer: ChartPointer;
}) {
	const layout = useMemo(
		() => layoutPedigree(slots, (slot) => isOpen(slot.ahnen, slot.generation)),
		[slots, isOpen],
	);
	const traced = new Set<number>();
	for (let ahnen = Number(tracedId ?? 0); ahnen >= 1; ahnen >>= 1)
		traced.add(ahnen);
	return (
		<PedigreeCanvas layout={layout} traced={traced}>
			<Boxes
				layout={layout}
				line={line}
				selectedId={selectedId}
				way={way}
				pointer={pointer}
				onToggle={onToggle}
			/>
		</PedigreeCanvas>
	);
}

function PedigreeCanvas({
	layout,
	traced,
	children,
}: {
	layout: Pick<PedigreeLayout, "width" | "height" | "links">;
	traced: Set<number>;
	children: ReactNode;
}) {
	return (
		<div
			className="relative"
			style={{ width: layout.width + 88, height: layout.height }}
		>
			<svg
				aria-hidden="true"
				className="absolute inset-0"
				width={layout.width}
				height={layout.height}
			>
				{[...layout.links]
					.sort(
						(a, b) => Number(traced.has(a.ahnen)) - Number(traced.has(b.ahnen)),
					)
					.map(({ ahnen, d }) => (
						<path
							key={ahnen}
							d={d}
							fill="none"
							stroke={
								traced.has(ahnen) ? "var(--accent)" : "var(--rule-strong)"
							}
							strokeWidth={traced.has(ahnen) ? 2.5 : 1.25}
						/>
					))}
			</svg>
			{children}
		</div>
	);
}

export function PedigreeShell() {
	const { width, height, columnGap, rowGap } = PEDIGREE_BOX;
	const columns = [1, 2, 4, 8];
	const tall = 8 * (height + rowGap);
	return (
		<div
			className="relative"
			style={{ height: tall, width: 4 * (width + columnGap) }}
		>
			{columns.flatMap((count, column) =>
				Array.from({ length: count }, (_, row) => (
					<span
						// biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity
						key={`${column}-${row}`}
						aria-hidden="true"
						className="absolute block animate-pulse rounded-lg bg-wash"
						style={boxStyle({
							x: column * (width + columnGap),
							y: ((row + 0.5) * tall) / count - height / 2,
						})}
					/>
				)),
			)}
		</div>
	);
}
