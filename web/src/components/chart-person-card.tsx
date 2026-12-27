import { CircleHelp, GripHorizontal, UserRound, X } from "lucide-react";
import {
	type ReactNode,
	type PointerEvent as ReactPointerEvent,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { LifeTimeline, Portrait } from "~/components/ancestor-card.tsx";
import type { ChartSelection } from "~/components/fan-chart.tsx";
import { lineLabel, ProofTag } from "~/components/person-badges.tsx";
import { MarkFacts } from "~/components/person-marks.tsx";
import { ButtonLink } from "~/components/ui/button.tsx";
import type { DescendantPerson } from "~/lib/descendants.ts";
import type { ChartSlot } from "~/lib/family.ts";
import type { LineId } from "~/lib/lines.ts";
import { useStructure } from "~/lib/use-structure.ts";
import { cn } from "~/lib/utils.ts";

/** Where on screen (viewport pixels) a person was pointed at. */
export interface ChartPoint {
	x: number;
	y: number;
}

/** What the charts report: a person hovered, focused or clicked, and where. */
export interface ChartPointer {
	onHover: (selection: ChartSelection | null, point?: ChartPoint) => void;
	onPin: (selection: ChartSelection, point: ChartPoint) => void;
}

const CARD_WIDTH = 320;
const GAP = 16;
const MARGIN = 8;

/** Keep a card of this size inside the window, beside the point if there's room. */
function placeBeside(point: ChartPoint, height: number): ChartPoint {
	const width = Math.min(CARD_WIDTH, window.innerWidth - MARGIN * 2);
	let x = point.x + GAP;
	if (x + width > window.innerWidth - MARGIN) x = point.x - GAP - width;
	let y = point.y + GAP;
	if (y + height > window.innerHeight - MARGIN) y = point.y - GAP - height;
	return clamp({ x, y }, width, height);
}

function clamp(point: ChartPoint, width: number, height: number): ChartPoint {
	return {
		x: Math.min(Math.max(MARGIN, point.x), window.innerWidth - width - MARGIN),
		y: Math.min(
			Math.max(MARGIN, point.y),
			Math.max(MARGIN, window.innerHeight - height - MARGIN),
		),
	};
}

/** The middle-right of an element: where a card goes for keyboard focus. */
export function pointOf(element: Element): ChartPoint {
	const rect = element.getBoundingClientRect();
	return { x: rect.right, y: rect.top + rect.height / 2 };
}

/**
 * Hover shows a person's card beside the pointer; clicking pins it in place,
 * where it can be dragged by its top bar; clicking someone else shows them in
 * the pinned card where it is. Clicking the pinned person again,
 * the close button or Escape unpins. Nothing in the page layout moves.
 */
export function useChartCards() {
	const [hover, setHover] = useState<{
		selection: ChartSelection;
		point: ChartPoint;
	} | null>(null);
	const [pinned, setPinned] = useState<{
		selection: ChartSelection;
		point: ChartPoint;
	} | null>(null);
	const hideTimer = useRef<number | undefined>(undefined);

	const onHover = useCallback<ChartPointer["onHover"]>((selection, point) => {
		window.clearTimeout(hideTimer.current);
		if (!selection) {
			// A short delay so moving between neighbours doesn't flicker.
			hideTimer.current = window.setTimeout(() => setHover(null), 120);
			return;
		}
		setHover((current) => ({
			selection,
			point: point ?? current?.point ?? { x: 0, y: 0 },
		}));
	}, []);

	const onPin = useCallback<ChartPointer["onPin"]>((selection, point) => {
		setPinned((current) =>
			current?.selection.id === selection.id
				? null
				: // A card already pinned keeps its place and shows the new person.
					{ selection, point: current?.point ?? placeBeside(point, 260) },
		);
		setHover(null);
	}, []);

	const unpin = useCallback(() => setPinned(null), []);

	useEffect(() => {
		if (!pinned) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setPinned(null);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [pinned]);

	useEffect(() => () => window.clearTimeout(hideTimer.current), []);

	// Stable, so memoized charts don't redraw when a card appears or moves.
	const pointer = useMemo<ChartPointer>(
		() => ({ onHover, onPin }),
		[onHover, onPin],
	);

	return {
		pointer,
		hover: hover && hover.selection.id !== pinned?.selection.id ? hover : null,
		pinned,
		unpin,
		movePinned: (point: ChartPoint) =>
			setPinned((current) => (current ? { ...current, point } : current)),
		selectedId: pinned?.selection.id ?? null,
		/** Whose way down to the first person the chart draws. */
		tracedId: hover?.selection.id ?? pinned?.selection.id ?? null,
	};
}

/** The hover card and the pinned card, drawn above the page. */
export function ChartCards({
	cards,
	recenter,
}: {
	cards: ReturnType<typeof useChartCards>;
	recenter: (personKey: string) => ReactNode;
}) {
	return (
		<>
			{cards.hover ? (
				<FloatingCard
					key={`hover-${cards.hover.selection.id}`}
					selection={cards.hover.selection}
					point={cards.hover.point}
					beside
				/>
			) : null}
			{cards.pinned ? (
				<FloatingCard
					key="pinned"
					selection={cards.pinned.selection}
					point={cards.pinned.point}
					onMove={cards.movePinned}
					onClose={cards.unpin}
					recenter={recenter}
				/>
			) : null}
		</>
	);
}

function FloatingCard({
	selection,
	point,
	beside = false,
	onMove,
	onClose,
	recenter,
}: {
	selection: ChartSelection;
	point: ChartPoint;
	/** A hover card sits beside the point; a pinned card's point is its corner. */
	beside?: boolean;
	onMove?: (point: ChartPoint) => void;
	onClose?: () => void;
	recenter?: (personKey: string) => ReactNode;
}) {
	const ref = useRef<HTMLDivElement>(null);
	const [place, setPlace] = useState<ChartPoint | null>(null);
	const drag = useRef<{ dx: number; dy: number } | null>(null);
	const pinned = onClose !== undefined;

	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		const { width, height } = element.getBoundingClientRect();
		setPlace(beside ? placeBeside(point, height) : clamp(point, width, height));
	}, [point, beside]);

	const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
		if (!onMove || !place || event.button !== 0) return;
		if ((event.target as Element).closest("button, a")) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		drag.current = { dx: event.clientX - place.x, dy: event.clientY - place.y };
	};
	const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
		const element = ref.current;
		if (!drag.current || !onMove || !element) return;
		const { width, height } = element.getBoundingClientRect();
		onMove(
			clamp(
				{
					x: event.clientX - drag.current.dx,
					y: event.clientY - drag.current.dy,
				},
				width,
				height,
			),
		);
	};
	const endDrag = () => {
		drag.current = null;
	};

	return (
		<div
			ref={ref}
			// The hover card repeats what the slot's own label says, so screen
			// readers skip it; the pinned card is a small dialog.
			{...(pinned
				? {
						role: "dialog",
						"aria-label": selection.living
							? selection.living.person.name
							: selection.slot.kind === "person"
								? selection.slot.person.name
								: `Unknown ${selection.slot.role}`,
					}
				: { "aria-hidden": true })}
			className={cn(
				"fixed z-50 flex flex-col overflow-hidden rounded-xl border bg-surface text-ink shadow-float",
				pinned ? "border-rule-strong" : "pointer-events-none border-rule",
			)}
			style={{
				width: `min(${CARD_WIDTH}px, calc(100vw - ${MARGIN * 2}px))`,
				left: place?.x ?? -9999,
				top: place?.y ?? -9999,
				visibility: place ? "visible" : "hidden",
			}}
		>
			{pinned ? (
				<div
					className="flex h-8 shrink-0 cursor-grab touch-none select-none items-center justify-between border-rule border-b bg-wash pr-1 pl-2 text-muted active:cursor-grabbing"
					onPointerDown={startDrag}
					onPointerMove={moveDrag}
					onPointerUp={endDrag}
					onPointerCancel={endDrag}
				>
					<GripHorizontal aria-hidden="true" className="size-4" />
					<span className="sr-only">Drag to move</span>
					<button
						type="button"
						onClick={onClose}
						aria-label="Close"
						className="flex size-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-muted hover:bg-surface hover:text-ink"
					>
						<X aria-hidden="true" className="size-4" />
					</button>
				</div>
			) : null}
			<div className="flex flex-col gap-3 p-4">
				{selection.living ? (
					<LivingCardBody {...selection.living} line={selection.line} />
				) : (
					<CardBody slot={selection.slot} line={selection.line} />
				)}
				{pinned && keyOf(selection) ? (
					<div className="flex flex-wrap gap-2">
						{hasPage(selection) ? (
							<ButtonLink
								to="/people/$personKey"
								params={{ personKey: keyOf(selection) ?? "" }}
								icon={UserRound}
								variant="primary"
							>
								Read their page
							</ButtonLink>
						) : null}
						{recenter?.(keyOf(selection) ?? "")}
					</div>
				) : null}
				{!pinned ? (
					<p className="m-0 text-muted text-xs">
						Click to keep this card open.
					</p>
				) : null}
			</div>
		</div>
	);
}

/** Living people are on the charts but have no page. */
function hasPage(selection: ChartSelection) {
	if (selection.living) return selection.living.person.href !== null;
	return selection.slot.kind === "person" && selection.slot.person.hasPage;
}

/** The person's key, to open their page or re-root the chart on them. */
function keyOf(selection: ChartSelection) {
	if (selection.living)
		return selection.living.person.href ?? selection.living.person.id;
	return selection.slot.kind === "person" ? selection.slot.person.key : null;
}

/** A person from the descendant chart. */
function LivingCardBody({
	person,
	adopted,
	line,
}: {
	person: DescendantPerson;
	adopted: boolean;
	line: LineId | null;
}) {
	const structure = useStructure();
	return (
		<div className="flex flex-col gap-1">
			<p className="m-0 flex items-center gap-1.5 text-muted text-xs">
				{person.living ? (
					<>
						<span
							aria-hidden="true"
							className="inline-block size-2 rounded-full bg-immigrant"
						/>
						Living
					</>
				) : (
					"Deceased"
				)}
				{adopted ? " · adopted" : ""}
			</p>
			<p className="m-0 font-display font-semibold leading-snug [overflow-wrap:anywhere]">
				{person.name}
			</p>
			{person.years ? (
				<p className="m-0 text-muted text-sm tabular-nums">{person.years}</p>
			) : null}
			{person.born ? (
				<p className="m-0 text-sm [overflow-wrap:anywhere]">
					Born {person.born}
				</p>
			) : null}
			{person.died ? (
				<p className="m-0 text-muted text-sm [overflow-wrap:anywhere]">
					{person.died.startsWith("Buried") ? "" : "Died "}
					{person.died}
				</p>
			) : null}
			{line ? (
				<p className="m-0 mt-1 text-muted text-xs">
					{lineLabel(structure, line)}
				</p>
			) : null}
		</div>
	);
}

function CardBody({ slot, line }: { slot: ChartSlot; line: LineId | null }) {
	const structure = useStructure();
	if (slot.kind === "unknown") {
		return (
			<div className="flex items-start gap-2">
				<CircleHelp aria-hidden="true" className="mt-0.5 size-5 text-muted" />
				<div>
					<p className="m-0 font-display font-semibold">Unknown {slot.role}</p>
					<p className="m-0 text-muted text-sm">
						The {slot.role} of {slot.childName} isn't in the tree yet.
					</p>
				</div>
			</div>
		);
	}
	const { person } = slot;
	return (
		<>
			<div className="flex items-center gap-3">
				<Portrait person={person} className="size-12" />
				<div className="min-w-0">
					<p className="m-0 text-muted text-xs">
						{lineLabel(structure, person.line ?? line)}
					</p>
					<p className="m-0 font-display font-semibold leading-snug [overflow-wrap:anywhere]">
						{person.name}
					</p>
				</div>
			</div>
			<LifeTimeline person={person} />
			{person.birthPlace ? (
				<p className="m-0 text-sm [overflow-wrap:anywhere]">
					Born in {person.birthPlace}
				</p>
			) : null}
			{person.deathPlace ? (
				<p className="m-0 -mt-2 text-muted text-sm [overflow-wrap:anywhere]">
					Died in {person.deathPlace}
				</p>
			) : null}
			<MarkFacts person={person} />
			<ProofTag person={person} className="border-rule border-t pt-2.5" />
		</>
	);
}

/** Pointer and focus handlers for one person in a chart. */
export function chartHandlers(
	pointer: ChartPointer,
	selection: ChartSelection,
) {
	const pin = (element: Element, x: number, y: number) =>
		pointer.onPin(
			selection,
			// A keyboard "click" has no position: use the element's edge.
			x === 0 && y === 0 ? pointOf(element) : { x, y },
		);
	return {
		onPointerEnter: (event: ReactPointerEvent<Element>) =>
			pointer.onHover(selection, { x: event.clientX, y: event.clientY }),
		onPointerLeave: () => pointer.onHover(null),
		onFocus: (event: { currentTarget: Element }) =>
			pointer.onHover(selection, pointOf(event.currentTarget)),
		onBlur: () => pointer.onHover(null),
		onClick: (event: {
			currentTarget: Element;
			clientX: number;
			clientY: number;
		}) => pin(event.currentTarget, event.clientX, event.clientY),
		onKeyDown: (event: {
			key: string;
			currentTarget: Element;
			preventDefault: () => void;
		}) => {
			if (event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				pin(event.currentTarget, 0, 0);
			}
		},
	};
}
