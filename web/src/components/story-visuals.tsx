import { Link } from "@tanstack/react-router";
import {
	ArrowRight,
	BookMarked,
	ChevronLeft,
	ChevronRight,
	Route,
	Ship,
	X,
} from "lucide-react";
import { useRef } from "react";
import { PersonPhoto } from "~/components/person-photo.tsx";
import { StoryJourneyMap } from "~/components/story-journey-map.tsx";
import { InlineNodes } from "~/components/story-prose.tsx";
import type { Visual } from "~/lib/story.ts";

/**
 * The items beside one stretch of a chapter, top to bottom. `fit` is for the
 * column beside the text: pictures share the height of the screen, and of
 * `room` (the height of the stretch's text, in px) when that is less, so the
 * visuals stay level with the text they belong to.
 */
export function StoryVisuals({
	items,
	fit = false,
	room,
}: {
	items: Visual[];
	fit?: boolean;
	room?: number;
}) {
	const imageHeight = fit ? fittedImageHeight(items, room) : "26rem";
	return (
		<div className="flex flex-col gap-5">
			{items.map((item, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: static list, never reordered
				<StoryVisual key={index} item={item} imageHeight={imageHeight} />
			))}
		</div>
	);
}

/** Rough heights, in rem, of the items that don't shrink, with their gaps. */
const FIXED_HEIGHT: Record<Visual["kind"], number> = {
	image: 0,
	journey: 19,
	ship: 8.5,
	fact: 9,
	person: 5,
};

/**
 * How tall each picture may be so the stretch's visuals fit together: the
 * screen (or the stretch's text, if shorter) less the fixed items and a
 * caption per picture, shared out. Never below 7rem.
 */
function fittedImageHeight(items: Visual[], room?: number) {
	const pictures = items.filter((item) => item.kind === "image").length;
	if (!pictures) return "26rem";
	const fixed = items.reduce((sum, item) => sum + FIXED_HEIGHT[item.kind], 0);
	const reserved = 6 + fixed + pictures * 6.5;
	const space = room ? `min(100dvh, ${Math.round(room)}px)` : "100dvh";
	return `min(32rem, max(7rem, calc((${space} - ${reserved}rem) / ${pictures})))`;
}

function StoryVisual({
	item,
	imageHeight,
}: {
	item: Visual;
	imageHeight: string;
}) {
	switch (item.kind) {
		case "image":
			return <StoryImage item={item} maxHeight={imageHeight} />;
		case "ship":
			return <ShipNote item={item} />;
		case "fact":
			return (
				<aside className="rounded-md border-rule-strong border-l-4 bg-wash px-3 py-2.5 text-sm leading-relaxed">
					<p className="m-0 flex items-center gap-1.5 font-display font-semibold text-ink">
						<BookMarked aria-hidden="true" className="size-4 text-muted" />
						{item.title}
					</p>
					<p className="m-0 mt-1 text-ink">
						<InlineNodes nodes={item.text} />
					</p>
				</aside>
			);
		case "person":
			return (
				<Link
					to="/people/$personKey"
					params={{ personKey: item.key }}
					className="group flex items-center gap-3 rounded-md border border-rule px-3 py-2 text-ink no-underline transition-colors hover:border-rule-strong hover:bg-wash"
				>
					<PersonPhoto
						src={item.photo}
						name={item.name}
						className="size-12 shrink-0 rounded-full"
					/>
					<span className="flex min-w-0 flex-col">
						<span className="font-display font-semibold leading-tight">
							{item.name}
						</span>
						<span className="text-muted text-xs">
							{[item.lifespan, item.line].filter(Boolean).join(" · ")}
						</span>
					</span>
					<ArrowRight
						aria-hidden="true"
						className="ml-auto size-4 shrink-0 text-muted group-hover:text-ink"
					/>
				</Link>
			);
		case "journey":
			return (
				<figure className="m-0">
					<div className="overflow-hidden rounded-md border border-rule">
						<StoryJourneyMap stops={item.stops} />
					</div>
					<figcaption className="mt-2 text-sm">
						<span className="flex items-center gap-1.5 font-display font-semibold">
							<Route aria-hidden="true" className="size-4 text-muted" />
							{item.title}
						</span>
						<ol className="m-0 mt-1 flex list-none flex-wrap gap-x-1 p-0 text-muted text-xs">
							{item.stops.map((stop, index) => (
								<li key={stop.label}>
									<span className="tabular-nums">{index + 1}.</span>{" "}
									{stop.label}
									{index < item.stops.length - 1 ? " →" : ""}
								</li>
							))}
						</ol>
					</figcaption>
				</figure>
			);
		default:
			return null;
	}
}

function ShipNote({ item }: { item: Extract<Visual, { kind: "ship" }> }) {
	return (
		<aside className="rounded-md border border-rule bg-wash px-3 py-2.5 text-sm">
			<p className="m-0 flex items-baseline gap-2">
				<Ship
					aria-hidden="true"
					className="size-4 shrink-0 self-center text-immigrant"
				/>
				<span className="font-display font-semibold text-base italic">
					{item.name}
				</span>
				<span className="ml-auto shrink-0 text-muted text-xs">{item.date}</span>
			</p>
			<p className="m-0 mt-1 text-muted text-xs">
				{item.from} → {item.to}
			</p>
			{item.aboard ? (
				<p className="m-0 mt-1.5 text-ink">
					<span className="text-muted">Aboard: </span>
					{item.aboard}
				</p>
			) : null}
			{item.note.length ? (
				<p className="m-0 mt-1.5 text-ink leading-relaxed">
					<InlineNodes nodes={item.note} />
				</p>
			) : null}
		</aside>
	);
}

/**
 * Open the picture before or after this one in the chapter, in page order.
 * Only the copies on screen count (the phone layout's copies are hidden on
 * wide screens, and the other way round).
 */
function stepPicture(from: HTMLDialogElement, step: -1 | 1) {
	const figures = [
		...document.querySelectorAll<HTMLElement>("figure[data-story-picture]"),
	].filter((figure) => figure.getClientRects().length > 0);
	const here = figures.findIndex((figure) => figure.contains(from));
	const next = figures[here + step];
	if (!next) return;
	from.close();
	next.querySelector<HTMLDialogElement>("dialog")?.showModal();
	next.scrollIntoView({ block: "center" });
}

function StoryImage({
	item,
	maxHeight,
}: {
	item: Extract<Visual, { kind: "image" }>;
	maxHeight: string;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const alt = item.caption
		.map((node) => ("text" in node ? node.text : ""))
		.join("");
	return (
		<figure className="m-0" data-story-picture>
			<button
				type="button"
				onClick={() => dialog.current?.showModal()}
				className="block w-full cursor-zoom-in overflow-hidden rounded-md border border-rule bg-wash p-0"
				aria-label={`Enlarge: ${alt}`}
			>
				<img
					src={item.thumb ? `${item.src}?thumb` : item.src}
					alt={alt}
					loading="lazy"
					decoding="async"
					style={{ maxHeight }}
					className="block w-full object-contain"
				/>
			</button>
			<figcaption className="mt-2 text-ink text-sm leading-snug">
				<InlineNodes nodes={item.caption} />
				<span className="mt-1 block text-muted text-xs">
					{item.source ? (
						<a href={item.source} target="_blank" rel="noreferrer">
							{item.credit}
						</a>
					) : (
						item.credit
					)}
				</span>
			</figcaption>
			<dialog
				ref={dialog}
				onClick={(event) => {
					if (event.target === event.currentTarget) event.currentTarget.close();
				}}
				onKeyDown={(event) => {
					if (event.key === "Escape") event.currentTarget.close();
					if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
						event.preventDefault();
						stepPicture(
							event.currentTarget,
							event.key === "ArrowLeft" ? -1 : 1,
						);
					}
				}}
				className="m-auto max-h-[94vh] max-w-[94vw] rounded-lg border border-rule bg-surface p-3 text-ink backdrop:bg-black/70"
			>
				<div className="flex flex-col gap-2">
					<img
						src={item.src}
						alt={alt}
						className="block max-h-[80vh] max-w-full object-contain"
					/>
					<div className="flex items-start gap-3">
						<p className="m-0 max-w-[70ch] text-sm">
							<InlineNodes nodes={item.caption} />{" "}
							<span className="text-muted text-xs">{item.credit}</span>
						</p>
						<button
							type="button"
							onClick={() => dialog.current && stepPicture(dialog.current, -1)}
							className="ml-auto flex size-control shrink-0 items-center justify-center rounded-md border border-rule bg-surface hover:bg-wash"
							aria-label="Previous picture (left arrow)"
						>
							<ChevronLeft aria-hidden="true" className="size-4" />
						</button>
						<button
							type="button"
							onClick={() => dialog.current && stepPicture(dialog.current, 1)}
							className="flex size-control shrink-0 items-center justify-center rounded-md border border-rule bg-surface hover:bg-wash"
							aria-label="Next picture (right arrow)"
						>
							<ChevronRight aria-hidden="true" className="size-4" />
						</button>
						<button
							type="button"
							onClick={() => dialog.current?.close()}
							className="flex size-control shrink-0 items-center justify-center rounded-md border border-rule bg-surface hover:bg-wash"
							aria-label="Close"
						>
							<X aria-hidden="true" className="size-4" />
						</button>
					</div>
				</div>
			</dialog>
		</figure>
	);
}
