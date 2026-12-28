import { Home, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { EVENT_LOOK } from "~/components/event-look.ts";
import type { ChainIcon } from "~/components/person-badges.tsx";
import type { LifeEvent, PersonDetail } from "~/lib/family.ts";
import { cn } from "~/lib/utils.ts";

interface Item {
	year: number;
	label: string;
	title: string;
	icon?: LucideIcon | typeof ChainIcon;
	tone?: string;
}

const PLACE_EVENTS = new Set(["Residence", "Census"]);

function firstName(name: string) {
	const [first = name, second] = name
		.replace(/^(Rev\.|Dr\.|Capt\.|Col\.)\s+/, "")
		.split(" ");
	return /^\w\.$/.test(first) && second ? `${first} ${second}` : first;
}

function town(place: string) {
	return place.split(",")[0]?.trim() ?? "";
}

/** The chart's width where labels are fitted: about its narrowest. */
const FIT_WIDTH = 660;

/** An icon alone, as a share of the chart. */
const BARE = (22 / FIT_WIDTH) * 100;

/**
 * Items in lanes: each goes in the first row where its label doesn't touch the
 * last one. When every row is taken it shows as its icon alone. A label near
 * either end is nudged inside the chart; `at` stays where it happened.
 */
function rows<T extends { at: number; width: number }>(
	items: T[],
	max: number,
) {
	const ends: number[] = [];
	return items.map((item) => {
		const fits = (width: number) => {
			const labelAt = Math.min(
				Math.max(item.at, width / 2 - 4),
				104 - width / 2,
			);
			const free = ends.findIndex((end) => labelAt - width / 2 > end);
			const row = free === -1 && ends.length < max ? ends.length : free;
			return row === -1 ? null : { row, labelAt, end: labelAt + width / 2 };
		};
		const whole = fits(item.width);
		const spot = whole ??
			fits(BARE) ?? {
				row: ends.indexOf(Math.min(...ends)),
				labelAt: item.at,
				end: item.at,
			};
		ends[spot.row] = Math.max(
			ends[spot.row] ?? Number.NEGATIVE_INFINITY,
			spot.end,
		);
		return { ...item, row: spot.row, labelAt: spot.labelAt, bare: !whole };
	});
}

/** Rough width of a label as a share of the chart. */
function share(text: string) {
	return ((text.length * 7 + 26) / FIT_WIDTH) * 100;
}

function eventItems(events: LifeEvent[]): Item[] {
	return events.flatMap((event) => {
		const look = EVENT_LOOK[event.type];
		if (!look || event.year === null) return [];
		const who = event.spouse ? firstName(event.spouse) : "";
		const label =
			event.type === "Marriage"
				? `Married ${who}`.trim()
				: event.type === "Divorce"
					? `Divorced ${who}`.trim()
					: (look.label ?? event.type);
		return [
			{
				year: event.year,
				label,
				title: [
					event.type,
					event.date,
					event.spouse,
					event.place,
					event.description,
				]
					.filter(Boolean)
					.join(" · "),
				icon: look.icon,
				tone: look.tone,
			},
		];
	});
}

function placeItems(events: LifeEvent[]): Item[] {
	const seen = new Set<string>();
	return events.flatMap((event) => {
		if (!PLACE_EVENTS.has(event.type) || event.year === null) return [];
		const name = town(event.place);
		if (!name || seen.has(`${name}${event.year}`)) return [];
		seen.add(`${name}${event.year}`);
		return [
			{
				year: event.year,
				label: name,
				title: `${event.type} ${event.date}: ${event.place}`,
			},
		];
	});
}

/**
 * A life drawn to scale: birth to death along one axis with decades marked,
 * life events above, children's births below and the places they were
 * recorded living in the bottom lane.
 */
export function LifeChart({ person }: { person: PersonDetail }) {
	const { bornYear, diedYear } = person.markers;
	if (bornYear === null || diedYear === null || diedYear <= bornYear)
		return null;
	const span = diedYear - bornYear;
	const at = (year: number) => ((year - bornYear) / span) * 100;
	const inLife = (item: Item) => item.year >= bornYear && item.year <= diedYear;

	const above = rows(
		eventItems(person.events)
			.filter(inLife)
			.map((item) => ({
				...item,
				at: at(item.year),
				width: share(`${item.label} ${item.year}`) + 1,
			})),
		6,
	);
	const children = rows(
		person.families
			.flatMap((family) => family.children)
			.filter((child) => child.bornYear !== null)
			.map((child) => ({
				year: child.bornYear as number,
				label: firstName(child.name),
				title: `${child.name}, born ${child.bornYear}`,
				at: at(child.bornYear as number),
				width: share(firstName(child.name)),
			}))
			.filter(inLife)
			.sort((a, b) => a.year - b.year),
		2,
	);
	const places = rows(
		placeItems(person.events)
			.filter(inLife)
			.map((item) => ({
				...item,
				at: at(item.year),
				width: share(item.label),
			})),
		2,
	);
	const decades: number[] = [];
	for (let year = Math.ceil(bornYear / 10) * 10; year < diedYear; year += 10) {
		if (year - bornYear >= 3 && diedYear - year >= 3) decades.push(year);
	}
	const aboveRows = Math.max(1, ...above.map((item) => item.row + 1));
	const childRows = children.length
		? Math.max(...children.map((c) => c.row + 1))
		: 0;
	const placeRows = places.length
		? Math.max(...places.map((p) => p.row + 1))
		: 0;
	const ROW = 26;

	return (
		<section
			aria-label="Life chart"
			// biome-ignore lint/a11y/noNoninteractiveTabindex: lets the keyboard scroll it on a narrow screen
			tabIndex={0}
			className="overflow-x-auto pb-1"
		>
			<div className="relative mx-auto min-w-[720px] px-14">
				<div className="relative" style={{ height: aboveRows * ROW + 8 }}>
					{above.map((item, index) => (
						<span
							// biome-ignore lint/suspicious/noArrayIndexKey: events can repeat
							key={`stem-${index}`}
							aria-hidden="true"
							className="bg-rule-strong absolute bottom-0 w-px"
							style={{ left: `${item.at}%`, height: item.row * ROW + 6 }}
						/>
					))}
					{above.map((item, index) => (
						<span
							// biome-ignore lint/suspicious/noArrayIndexKey: events can repeat
							key={index}
							title={item.title}
							className="bg-surface absolute flex -translate-x-1/2 items-center gap-1 rounded px-1 text-[13px] whitespace-nowrap"
							style={{ left: `${item.labelAt}%`, bottom: item.row * ROW + 6 }}
						>
							{item.icon ? (
								<item.icon
									aria-hidden="true"
									className={cn("size-3.5", item.tone)}
								/>
							) : null}
							{item.bare ? (
								<span className="sr-only">
									{item.label} {item.year}
								</span>
							) : (
								<span>
									{item.label}{" "}
									<span className="text-muted tabular-nums">{item.year}</span>
								</span>
							)}
						</span>
					))}
				</div>
				<div className="relative h-10">
					<span className="bg-rule-strong absolute inset-x-0 top-3 h-1 rounded-full" />
					<span className="bg-muted ring-surface absolute top-2 left-0 size-3 -translate-x-1/2 rounded-full ring-2" />
					<span className="bg-ink ring-surface absolute top-2 right-0 size-3 translate-x-1/2 rounded-full ring-2" />
					<span className="absolute top-6 left-0 -translate-x-1/2 text-xs font-medium tabular-nums">
						{bornYear}
					</span>
					<span className="absolute top-6 right-0 translate-x-1/2 text-xs font-medium tabular-nums">
						{diedYear}
					</span>
					{decades.map((year) => (
						<span key={year} aria-hidden="true">
							<span
								className="bg-surface absolute top-2.5 h-2 w-px"
								style={{ left: `${at(year)}%` }}
							/>
							<span
								className="text-muted absolute top-6 -translate-x-1/2 text-xs tabular-nums"
								style={{ left: `${at(year)}%` }}
							>
								{year}
							</span>
						</span>
					))}
				</div>
				{childRows > 0 ? (
					<Lane label="Children" height={childRows * ROW}>
						{children.map((child, index) => (
							<span
								// biome-ignore lint/suspicious/noArrayIndexKey: names can repeat
								key={index}
								title={child.title}
								className="absolute flex -translate-x-1/2 flex-col items-center text-[13px] whitespace-nowrap"
								style={{ left: `${child.labelAt}%`, top: child.row * ROW }}
							>
								<span className="flex items-center gap-1">
									<span
										aria-hidden="true"
										className="bg-ink size-2 rounded-full"
									/>
									{child.bare ? (
										<span className="sr-only">{child.label}</span>
									) : (
										child.label
									)}
								</span>
							</span>
						))}
					</Lane>
				) : null}
				{placeRows > 0 ? (
					<Lane label="Homes" height={placeRows * ROW}>
						{places.map((place, index) => (
							<span
								// biome-ignore lint/suspicious/noArrayIndexKey: places can repeat
								key={index}
								title={place.title}
								className="text-muted absolute flex -translate-x-1/2 items-center gap-1 text-[13px] whitespace-nowrap"
								style={{ left: `${place.labelAt}%`, top: place.row * ROW }}
							>
								<Home aria-hidden="true" className="size-3" />
								{place.bare ? (
									<span className="sr-only">{place.label}</span>
								) : (
									place.label
								)}
							</span>
						))}
					</Lane>
				) : null}
			</div>
		</section>
	);
}

function Lane({
	label,
	height,
	children,
}: {
	label: string;
	height: number;
	children: ReactNode;
}) {
	return (
		<div className="border-rule relative mt-2 border-t border-dashed pt-2">
			<span className="text-muted absolute top-2 -left-14 text-xs">
				{label}
			</span>
			<div className="relative" style={{ height }}>
				{children}
			</div>
		</div>
	);
}
