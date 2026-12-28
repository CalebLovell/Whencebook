import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
	ArrowLeft,
	ArrowRight,
	Baby,
	Circle,
	FileImage,
	History,
	Home,
	Search,
	Users,
} from "lucide-react";
import { useEffect } from "react";
import { z } from "zod";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { EVENT_LOOK } from "~/components/event-look.ts";
import { LinesPicker } from "~/components/lines-picker.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { GraveIcon, lineLabel } from "~/components/person-badges.tsx";
import { ButtonLink } from "~/components/ui/button.tsx";
import { Card } from "~/components/ui/card.tsx";
import {
	FilterGroup,
	FilterLink,
	FilterSearch,
} from "~/components/ui/filter.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import { type LineId, linesParamSchema, parseLines } from "~/lib/lines.ts";
import { prefetchInBrowser, timelineQuery } from "~/lib/queries.ts";
import { pageTitle } from "~/lib/site.ts";
import {
	centuryOf,
	decadeCounts,
	decadeOf,
	filterTimeline,
	TIMELINE_SHOW_LABEL,
	type TimelineEntry,
	timelineShowSchema,
} from "~/lib/timeline.ts";
import { useStructure } from "~/lib/use-structure.ts";
import { cn } from "~/lib/utils.ts";

const searchSchema = z.object({
	lines: linesParamSchema,
	show: timelineShowSchema.default("main").catch("main"),
	q: z.string().default("").catch(""),
	/** The century on the page: 1700 for the 1700s. */
	century: z.number().int().multipleOf(100).optional().catch(undefined),
});

export const Route = createFileRoute("/timeline")({
	validateSearch: searchSchema,
	loader: ({ context }) =>
		prefetchInBrowser(context.queryClient, timelineQuery()),
	head: () => ({ meta: [{ title: pageTitle("Timeline") }] }),
	component: TimelinePage,
});

function TimelinePage() {
	const search = Route.useSearch();
	const structure = useStructure();
	const navigate = useNavigate({ from: Route.fullPath });
	const lines = parseLines(structure, search.lines);
	const query = useQuery(timelineQuery());
	return (
		<PageFrame
			title="Timeline"
			description="The direct ancestors' lives in one order of time. It opens on the main events: crossings, military service, marriages, and records with a saved scan. Everything adds the rest, births and deaths included. A bar is a decade; select one to go there."
			filters={
				<>
					<LinesPicker lines={lines} />
					<FilterSearch
						label="Name, place or words"
						icon={Search}
						value={search.q}
						onChange={(value) =>
							navigate({
								search: (prev) => ({ ...prev, q: value }),
								replace: true,
							})
						}
					/>
					<FilterGroup label="Show">
						{timelineShowSchema.options.map((show) => (
							<FilterLink
								key={show}
								to="/timeline"
								search={(prev) => ({ ...prev, show })}
								selected={search.show === show}
							>
								{TIMELINE_SHOW_LABEL[show]}
							</FilterLink>
						))}
					</FilterGroup>
				</>
			}
		>
			{query.isPending ? (
				<TimelineShell />
			) : query.isError ? (
				<Card>
					<CardError retry={query.refetch} />
				</Card>
			) : (
				<Timeline
					entries={filterTimeline(query.data, { ...search, lines })}
					lines={lines}
				/>
			)}
		</PageFrame>
	);
}

/** The century asked for, or the nearest one that has events. */
function shownCentury(entries: TimelineEntry[], asked: number | undefined) {
	const centuries = [...new Set(entries.map(({ year }) => centuryOf(year)))];
	if (asked === undefined) return centuries[0];
	return centuries.reduce((best, century) =>
		Math.abs(century - asked) < Math.abs(best - asked) ? century : best,
	);
}

function Timeline({
	entries,
	lines,
}: {
	entries: TimelineEntry[];
	lines: LineId[];
}) {
	const search = Route.useSearch();
	// The router looks for the link's decade before the events have loaded.
	useEffect(() => {
		document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
	}, []);
	if (entries.length === 0) {
		return (
			<Card>
				<EmptyState icon={History} title="No events match">
					Nothing dated fits these filters.
				</EmptyState>
			</Card>
		);
	}
	const century = shownCentury(entries, search.century);
	const shown = entries.filter(({ year }) => centuryOf(year) === century);
	const centuries = [...new Set(entries.map(({ year }) => centuryOf(year)))];
	const before = centuries[centuries.indexOf(century) - 1];
	const after = centuries[centuries.indexOf(century) + 1];
	const decades = [...new Set(shown.map(({ year }) => decadeOf(year)))];
	return (
		<div className="animate-fade-in gap-page flex flex-col">
			<Decades entries={entries} century={century} />
			<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
				<p
					className="m-0 flex flex-wrap items-baseline gap-x-3"
					aria-live="polite"
				>
					<span className="font-display text-3xl font-medium">
						The {century}s
					</span>
					<span className="text-muted">
						{shown.length.toLocaleString("en-US")} of{" "}
						{entries.length.toLocaleString("en-US")} events
					</span>
				</p>
				<Centuries before={before} after={after} />
			</div>
			{decades.map((decade) => (
				<section
					key={decade}
					id={`d${decade}`}
					aria-label={`${decade}s`}
					className="grid scroll-mt-[calc(var(--header-h)+1rem)] gap-3 sm:grid-cols-[4.5rem_minmax(0,1fr)]"
				>
					<h2 className="font-display m-0 text-xl font-semibold sm:sticky sm:top-[calc(var(--header-h)+1rem)] sm:self-start">
						{decade}s
					</h2>
					<ol className="border-rule-strong m-0 ml-3.5 flex list-none flex-col gap-3 border-l p-0 sm:ml-0">
						{shown
							.filter(({ year }) => decadeOf(year) === decade)
							.map((entry) => (
								<li key={entry.id} className="relative pl-6">
									<Entry entry={entry} lines={lines} />
								</li>
							))}
					</ol>
				</section>
			))}
			<Centuries before={before} after={after} toTop />
		</div>
	);
}

/** On to the century before or after. */
function Centuries({
	before,
	after,
	toTop = false,
}: {
	before: number | undefined;
	after: number | undefined;
	toTop?: boolean;
}) {
	const { lines, show, q } = Route.useSearch();
	const link = (century: number, icon: typeof ArrowLeft) => (
		<ButtonLink
			to="/timeline"
			search={{ lines, show, q, century }}
			resetScroll={toTop}
			icon={icon}
		>
			The {century}s
		</ButtonLink>
	);
	return (
		<nav
			aria-label={toTop ? "Next and previous century" : "Century"}
			className="flex gap-2 empty:hidden"
		>
			{before === undefined ? null : link(before, ArrowLeft)}
			{after === undefined ? null : link(after, ArrowRight)}
		</nav>
	);
}

/** Every decade as a bar, tall for many events: the way around the timeline. */
function Decades({
	entries,
	century,
}: {
	entries: TimelineEntry[];
	century: number;
}) {
	const counts = decadeCounts(entries);
	const most = Math.max(...counts.map(({ count }) => count));
	return (
		<Card className="overflow-x-auto">
			<nav aria-label="Decades" className="flex min-w-max items-end gap-0.5">
				{counts.map(({ decade, count }) => {
					const label = `${decade}s: ${count} ${count === 1 ? "event" : "events"}`;
					const inCentury = centuryOf(decade) === century;
					return (
						<Link
							key={decade}
							from={Route.fullPath}
							to="/timeline"
							search={(prev) => ({ ...prev, century: centuryOf(decade) })}
							hash={`d${decade}`}
							disabled={count === 0}
							title={label}
							className="group text-muted relative flex min-w-5 flex-1 flex-col gap-1 text-xs no-underline"
						>
							<span className="sr-only">{label}</span>
							<span
								aria-hidden="true"
								className="group-hover:bg-wash flex h-16 items-end rounded-sm"
							>
								<span
									className={cn(
										"w-full rounded-t-sm",
										inCentury ? "bg-accent" : "bg-accent/30",
									)}
									style={{
										height: count ? `${Math.max(4, (count / most) * 100)}%` : 0,
									}}
								/>
							</span>
							<span aria-hidden="true" className="h-4 w-0 whitespace-nowrap">
								{decade % 50 === 0 ? decade : ""}
							</span>
						</Link>
					);
				})}
			</nav>
		</Card>
	);
}

const MORE_LOOKS: typeof EVENT_LOOK = {
	Birth: { icon: Baby, tone: "text-ink" },
	Baptism: { icon: Baby, tone: "text-ink" },
	Christening: { icon: Baby, tone: "text-ink" },
	Census: { icon: Users, tone: "text-ink" },
	Residence: { icon: Home, tone: "text-ink" },
	Death: { icon: GraveIcon, tone: "text-grave" },
	Burial: { icon: GraveIcon, tone: "text-grave" },
};

const NAMES_SHOWN = 4;

function Entry({ entry, lines }: { entry: TimelineEntry; lines: LineId[] }) {
	const structure = useStructure();
	const look = EVENT_LOOK[entry.type] ??
		MORE_LOOKS[entry.type] ?? { icon: Circle, tone: "text-muted" };
	const Icon = look.icon;
	const names = entry.people.slice(0, NAMES_SHOWN);
	const more = entry.people.length - names.length;
	const texts = [
		...new Set(entry.people.map(({ text }) => text).filter(Boolean)),
	];
	const shownLines = [...new Set(entry.people.map(({ line }) => line))].filter(
		(line): line is LineId => line !== null && lines.includes(line),
	);
	const [scan] = entry.documents;
	return (
		<>
			<span
				className={cn(
					"border-rule-strong bg-surface absolute top-4 left-0 flex size-7 -translate-x-1/2 items-center justify-center rounded-full border",
					look.tone,
				)}
			>
				<Icon aria-hidden="true" className="size-3.5" />
			</span>
			<article className="border-rule bg-surface shadow-raise flex gap-4 rounded-xl border p-4">
				<div className="flex min-w-0 flex-1 flex-col gap-1 text-sm [overflow-wrap:anywhere]">
					<p className="text-muted m-0 flex flex-wrap gap-x-2 text-sm">
						<span className="text-ink font-medium tabular-nums">
							{entry.date}
						</span>
						{entry.place ? <span>{entry.place}</span> : null}
					</p>
					<h3 className="font-display m-0 text-lg leading-snug font-semibold">
						{names.map((person, index) => (
							<span key={person.key}>
								{index === 0
									? ""
									: index === names.length - 1 && more === 0
										? " and "
										: ", "}
								<Link
									to="/people/$personKey"
									params={{ personKey: person.key }}
									className="text-accent underline decoration-1 underline-offset-2"
								>
									{person.name}
								</Link>
								{person.proof === "Possible" || person.proof === "Unproven" ? (
									<span className="text-muted ml-1 text-xs font-normal">
										({person.proof.toLowerCase()} ancestor)
									</span>
								) : null}
							</span>
						))}
						{more > 0 ? ` and ${more} more` : ""}
						{/^[a-z]/.test(entry.action) ? " " : ": "}
						{entry.action}
					</h3>
					{texts.map((text) => (
						<p key={text} className="text-muted m-0">
							{text}
						</p>
					))}
					<p className="text-muted m-0 text-xs">
						{shownLines.map((line) => lineLabel(structure, line)).join(", ")}
					</p>
				</div>
				{scan ? (
					<Link
						to="/documents/$objectId"
						params={{ objectId: scan }}
						className="text-accent flex w-20 shrink-0 flex-col gap-1 text-xs no-underline sm:w-28"
					>
						<img
							src={`/media/${scan}?thumb`}
							alt="The record"
							loading="lazy"
							decoding="async"
							className="border-rule aspect-[4/3] w-full rounded border object-cover object-top"
						/>
						<span className="flex items-center gap-1">
							<FileImage aria-hidden="true" className="size-3.5 shrink-0" />
							{entry.documents.length > 1
								? `${entry.documents.length} scans`
								: "See the scan"}
						</span>
					</Link>
				) : null}
			</article>
		</>
	);
}

function TimelineShell() {
	return (
		<div
			role="status"
			aria-busy="true"
			aria-label="Loading the timeline"
			className="gap-page flex flex-col"
		>
			<Card className="p-3">
				<ShellBar className="h-[5.25rem] w-full" />
			</Card>
			<ShellBar className="my-0.5 h-4 w-48" />
			{Array.from({ length: 6 }, (_, index) => (
				<ShellBar
					// biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity
					key={index}
					className="h-24 w-full rounded-lg"
				/>
			))}
		</div>
	);
}
