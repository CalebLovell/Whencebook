import { type QueryClient, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
	ArrowDownFromLine,
	ArrowUpFromLine,
	BookKey,
	ChevronsDownUp,
	ChevronsUpDown,
	Crosshair,
	FileQuestion,
	GitFork,
	ListTree,
	type LucideIcon,
	PieChart,
	Search,
	SearchX,
	UserRound,
	Workflow,
	X,
	ZoomIn,
	ZoomOut,
} from "lucide-react";
import {
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { z } from "zod";
import {
	AncestorListContext,
	AncestorTreeList,
	ancestorTree,
} from "~/components/ancestor-list.tsx";
import { CardError } from "~/components/card-error.tsx";
import { ChartKey } from "~/components/chart-legend.tsx";
import {
	type ChartLook,
	ChartLookContext,
	useChartLook,
} from "~/components/chart-look.tsx";
import { ChartCards, useChartCards } from "~/components/chart-person-card.tsx";
import {
	BranchTree,
	DescendantLegend,
	type OpenMode,
	TreeContext,
} from "~/components/descendant-list.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { FanChart } from "~/components/fan-chart.tsx";
import { LinesPicker, linesSummary } from "~/components/lines-picker.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { PedigreeChart, PedigreeShell } from "~/components/pedigree-chart.tsx";
import { PeopleFilters } from "~/components/people-filters.tsx";
import { lineLabel } from "~/components/person-badges.tsx";
import { Button, ButtonLink } from "~/components/ui/button.tsx";
import { Card, CardTitle } from "~/components/ui/card.tsx";
import {
	FilterGroup,
	FilterLink,
	FilterSearch,
	ViewLink,
	Views,
} from "~/components/ui/filter.tsx";
import { IconButton } from "~/components/ui/icon-button.tsx";
import { Popover } from "~/components/ui/popover.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import { useDragPan } from "~/components/use-drag-pan.ts";
import {
	chartColorSchema,
	coloredCountries,
	countryKey,
	paintByCountry,
	paintByProof,
} from "~/lib/chart-colors.ts";
import type { DescendantGroup, DescendantsData } from "~/lib/descendants.ts";
import {
	type AncestorTree,
	type ChartBranch,
	chartRootSchema,
	type PersonSummary,
} from "~/lib/family.ts";
import {
	type LineId,
	lineName,
	linesParamSchema,
	parseLines,
	type Structure,
} from "~/lib/lines.ts";
import { onTheWayTo } from "~/lib/pedigree-layout.ts";
import {
	isFiltered,
	matchesFilter,
	peopleFilterShape,
} from "~/lib/people-filter.ts";
import {
	ancestorTreeQuery,
	descendantsQuery,
	linesTreeQuery,
	overviewQuery,
	prefetchInBrowser,
	searchIndexQuery,
} from "~/lib/queries.ts";
import { pageTitle } from "~/lib/site.ts";
import { useStructure } from "~/lib/use-structure.ts";
import { cn } from "~/lib/utils.ts";

export type View = "fan" | "pedigree" | "ancestorList" | "list";

const PATHS = {
	pedigree: "/pedigree",
	fan: "/fan",
	ancestorList: "/ancestor-list",
	list: "/list",
} as const;

const VIEW_INFO: Record<
	View,
	{
		title: string;
		icon: LucideIcon;
		direction: "up" | "down";
		description: string;
	}
> = {
	pedigree: {
		title: "Pedigree",
		icon: GitFork,
		direction: "up",
		description:
			"Parents to the right, a generation at a time. A numbered button opens the people behind it; the minus sign beside a box folds them away again.",
	},
	fan: {
		title: "Fan",
		icon: PieChart,
		direction: "up",
		description:
			"Everyone at once, each ring one generation further back. Wider slices hold more of the tree. Zoom in to read the outer rings.",
	},
	ancestorList: {
		title: "Outline",
		icon: ListTree,
		direction: "up",
		description:
			"The same people as a list you can open, close and search, each with their father and mother below.",
	},
	list: {
		title: "Descendants",
		icon: Workflow,
		direction: "down",
		description:
			"The other way round: everyone descended from a person or family, with their spouses.",
	},
};

const VIEWS = ["pedigree", "fan", "ancestorList", "list"] as const;

const SHARED_DESCRIPTION =
	"Point at anyone for their card and their way down to us; select them to keep the card, read their page or start the tree from them. The filters make some people stand out and fade the rest, and stay on as you change views.";

/** Enough for every line; the pedigree folds what doesn't fit. */
const ALL_GENERATIONS = 30;
/** How many generations the pedigree opens to. */
const DEPTHS = [4, 6, 8, ALL_GENERATIONS];
const DEFAULT_DEPTH = 4;

/** The search params every tree page shares. */
export const treeSearchSchema = z.object({
	lines: linesParamSchema,
	/** A person to start from instead of the lines. */
	root: chartRootSchema.optional().catch(undefined),
	generations: z.number().int().min(2).max(30).optional().catch(undefined),
	q: z.string().optional().catch(undefined),
	/** What the colours say: how sure we are (absent) or the countries. */
	color: chartColorSchema.optional().catch(undefined),
	...peopleFilterShape,
});
type TreeSearch = z.infer<typeof treeSearchSchema>;

/** What each tree page's loader prefetches. */
export function prefetchTree(
	queryClient: QueryClient,
	structure: Structure,
	view: View,
	search: TreeSearch,
) {
	if (VIEW_INFO[view].direction === "down") {
		prefetchInBrowser(queryClient, descendantsQuery(search.root ?? "me"));
		return;
	}
	prefetchInBrowser(
		queryClient,
		search.root
			? ancestorTreeQuery(search.root, ALL_GENERATIONS)
			: linesTreeQuery(parseLines(structure, search.lines), ALL_GENERATIONS),
	);
}

export function treeHead(view: View) {
	return {
		meta: [
			{ title: pageTitle(VIEW_INFO[view].title, "Family tree") },
			// The pages can name living people.
			{ name: "robots", content: "noindex" },
		],
	};
}

/** Everyone in a tree once, for the filters' counts. */
function peopleIn(tree: AncestorTree | undefined) {
	if (!tree) return undefined;
	const people = new Map<string, PersonSummary>();
	for (const { slots } of tree.branches)
		for (const slot of slots)
			if (slot.kind === "person") people.set(slot.person.key, slot.person);
	return [...people.values()];
}

export function TreePage({ view }: { view: View }) {
	const search = useSearch({ strict: false }) as TreeSearch;
	const { root, mark, proof, country } = search;
	const structure = useStructure();
	const lines = parseLines(structure, search.lines);
	const up = VIEW_INFO[view].direction === "up";
	// Open all and Close all hold until the search or a filter changes.
	const asked = [search.q, mark, proof, country].join("|");
	const [opened, setOpened] = useState({
		mode: "default" as OpenMode,
		asked,
		version: 0,
	});
	const mode = opened.asked === asked ? opened.mode : "default";
	const openAll = (next: OpenMode) =>
		setOpened({ mode: next, asked, version: opened.version + 1 });
	const query = useAncestors(root, lines, up);
	const people = useMemo(() => peopleIn(query.data), [query.data]);
	const wantsCountry =
		search.color === "country" && (view === "fan" || view === "pedigree");
	const overview = useQuery({ ...overviewQuery(), enabled: wantsCountry });
	const byCountry = wantsCountry && overview.data !== undefined;
	const colored = useMemo(
		() => coloredCountries(overview.data?.lines ?? []),
		[overview.data],
	);
	const look = useMemo<ChartLook>(() => {
		const filter = { mark, proof, country };
		return {
			paint:
				byCountry && query.data
					? paintByCountry(query.data, colored)
					: paintByProof,
			stands: isFiltered(filter)
				? (person) => matchesFilter(person, filter)
				: null,
		};
	}, [mark, proof, country, byCountry, query.data, colored]);
	const scope = root ?? lines.join();

	return (
		<PageFrame
			title="Family tree"
			description={`${VIEW_INFO[view].description} ${SHARED_DESCRIPTION}`}
			views={
				<Views label="Ways to see the family tree">
					{VIEWS.map((value) => (
						<ViewLink
							key={value}
							to={PATHS[value]}
							search={search}
							selected={view === value}
							icon={VIEW_INFO[value].icon}
						>
							{VIEW_INFO[value].title}
						</ViewLink>
					))}
				</Views>
			}
			filters={
				<>
					{root ? (
						<RootChip root={root} view={view} />
					) : (
						<LinesPicker lines={lines} />
					)}
					{view === "list" || view === "ancestorList" ? (
						<OutlineControls view={view} openAll={openAll} />
					) : null}
					{up ? <PeopleFilters filter={search} people={people} /> : null}
				</>
			}
			options={
				up ? (
					<>
						{view === "fan" || view === "pedigree" ? (
							<ColorChoice view={view} />
						) : null}
						{view === "pedigree" ? <DepthChoice /> : null}
						{up ? (
							<Popover label="Key" icon={BookKey} width={380}>
								<ChartKey byCountry={byCountry} />
							</Popover>
						) : null}
					</>
				) : null
			}
		>
			<ChartLookContext.Provider value={look}>
				{up ? (
					<ChartHeading
						title={chartTitle(structure, root, lines, query.data)}
						people={people}
						failed={query.isError}
					>
						{byCountry ? <CountryKey colored={colored} /> : null}
						{wantsCountry && overview.isError ? (
							<CardError
								retry={overview.refetch}
								message="The countries couldn't be loaded, so the colors show how sure we are."
							/>
						) : null}
					</ChartHeading>
				) : null}
				{view === "fan" ? (
					<FanView key={scope} root={root} lines={lines} query={query} />
				) : view === "pedigree" ? (
					<PedigreeView
						key={`${scope}-${search.generations}`}
						root={root}
						query={query}
						depth={search.generations ?? DEFAULT_DEPTH}
					/>
				) : view === "ancestorList" ? (
					<AncestorListContext.Provider
						value={{ query: (search.q ?? "").trim().toLowerCase(), mode }}
					>
						<AncestorListView
							key={`${scope}-${opened.version}`}
							root={root}
							query={query}
						/>
					</AncestorListContext.Provider>
				) : (
					<TreeContext.Provider
						value={{ query: (search.q ?? "").trim().toLowerCase(), mode }}
					>
						<ListView
							key={`${root}-${opened.version}`}
							root={root}
							lines={lines}
						/>
					</TreeContext.Provider>
				)}
			</ChartLookContext.Provider>
		</PageFrame>
	);
}

/** Search and open or close everything, for the two list views. */
function OutlineControls({
	view,
	openAll,
}: {
	view: View;
	openAll: (mode: OpenMode) => void;
}) {
	const search = useSearch({ strict: false }) as TreeSearch;
	const navigate = useNavigate();
	return (
		<>
			<FilterSearch
				label="Find a name"
				icon={Search}
				value={search.q ?? ""}
				onChange={(value) =>
					navigate({
						to: PATHS[view],
						search: { ...search, q: value || undefined },
						replace: true,
					})
				}
			/>
			<div className="flex shrink-0 gap-1">
				<Button
					icon={ChevronsUpDown}
					onClick={() => openAll("all")}
					className="h-8 rounded-full px-3 font-normal"
				>
					Open all
				</Button>
				<Button
					icon={ChevronsDownUp}
					onClick={() => openAll("none")}
					className="h-8 rounded-full px-3 font-normal"
				>
					Close all
				</Button>
			</div>
		</>
	);
}

function ColorChoice({ view }: { view: "fan" | "pedigree" }) {
	const search = useSearch({ strict: false }) as TreeSearch;
	return (
		<FilterGroup label="Color by">
			<FilterLink
				to={PATHS[view]}
				search={{ ...search, color: undefined }}
				selected={search.color !== "country"}
			>
				How sure
			</FilterLink>
			<FilterLink
				to={PATHS[view]}
				search={{ ...search, color: "country" }}
				selected={search.color === "country"}
			>
				Country
			</FilterLink>
		</FilterGroup>
	);
}

function DepthChoice() {
	const search = useSearch({ strict: false }) as TreeSearch;
	const depth = search.generations ?? DEFAULT_DEPTH;
	return (
		<FilterGroup label="Generations">
			{DEPTHS.map((count) => (
				<FilterLink
					key={count}
					to={PATHS.pedigree}
					search={{
						...search,
						generations: count === DEFAULT_DEPTH ? undefined : count,
					}}
					selected={depth === count}
					aria-label={
						count === ALL_GENERATIONS
							? "All generations"
							: `${count} generations`
					}
				>
					{count === ALL_GENERATIONS ? "All" : count}
				</FilterLink>
			))}
		</FilterGroup>
	);
}

function CountryKey({ colored }: { colored: string[] }) {
	return (
		<ul
			aria-label="What the colors mean"
			className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm"
		>
			{countryKey(colored).map(({ label, fill }) => (
				<li key={label} className="flex items-center gap-1.5">
					<span
						aria-hidden="true"
						className="size-3.5 rounded border border-rule"
						style={{ background: fill }}
					/>
					{label}
				</li>
			))}
		</ul>
	);
}

/** In place of the Lines menu while a chart starts from one person. */
function RootChip({ root, view }: { root: string; view: View }) {
	const search = useSearch({ strict: false }) as TreeSearch;
	const index = useQuery(searchIndexQuery());
	const name =
		index.data?.find((entry) => entry.key === root)?.name ?? "One person";
	return (
		<span className="inline-flex h-8 max-w-80 shrink-0 items-center gap-1.5 rounded-full bg-accent-soft pl-3 text-accent text-sm">
			<UserRound aria-hidden="true" className="size-4 shrink-0" />
			<span className="truncate font-medium">From {name}</span>
			<Link
				to={PATHS[view]}
				search={{ ...search, root: undefined }}
				aria-label="Show the lines again"
				title="Show the lines again"
				className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-surface"
			>
				<X aria-hidden="true" className="size-4" />
			</Link>
		</span>
	);
}

/** The pinned card's buttons: center the same view here, or turn around. */
function Recenter({
	personKey,
	root,
	view,
}: {
	personKey: string;
	root: string;
	view: View;
}) {
	const up = VIEW_INFO[view].direction === "up";
	return (
		<>
			<ButtonLink
				to={PATHS[view]}
				search={(prev) => ({ ...prev, root: personKey })}
				icon={Crosshair}
				disabled={personKey === root}
			>
				Start here
			</ButtonLink>
			<ButtonLink
				to={up ? "/list" : "/pedigree"}
				search={(prev) => ({ ...prev, root: personKey })}
				icon={up ? ArrowDownFromLine : ArrowUpFromLine}
			>
				{up ? "Descendants" : "Ancestors"}
			</ButtonLink>
		</>
	);
}

function NotFound() {
	return (
		<EmptyState icon={SearchX} title="No one to start from">
			The person in the link isn't in the tree. Pick someone from the search.
		</EmptyState>
	);
}

function useAncestors(
	root: string | undefined,
	lines: LineId[],
	enabled: boolean,
) {
	const byRoot = useQuery({
		...ancestorTreeQuery(root ?? "", ALL_GENERATIONS),
		enabled: enabled && root !== undefined,
	});
	const byLines = useQuery({
		...linesTreeQuery(lines, ALL_GENERATIONS),
		enabled: enabled && root === undefined,
	});
	return root ? byRoot : byLines;
}
type AncestorsResult = ReturnType<typeof useAncestors>;

function chartTitle(
	structure: Structure,
	root: string | undefined,
	lines: LineId[],
	tree?: AncestorTree,
) {
	if (root) return tree?.root ? `Ancestors of ${tree.root.name}` : "Ancestors";
	const [only] = lines;
	return lines.length === 1 && only
		? lineLabel(structure, only)
		: linesSummary(structure, lines);
}

/** Whose tree this is, how many people it holds and how many stand out. */
function ChartHeading({
	title,
	people,
	failed,
	children,
}: {
	title: string;
	people: PersonSummary[] | undefined;
	failed: boolean;
	children?: ReactNode;
}) {
	const { stands } = useChartLook();
	if (failed) return null;
	if (!people) return <ShellBar className="h-8 w-72 max-w-full" />;
	const immigrants = people.filter((person) => person.immigrant).length;
	const picked = stands ? people.filter(stands).length : null;
	const number = (value: number) => value.toLocaleString("en-US");
	return (
		<div className="flex min-h-8 flex-wrap items-center gap-x-6 gap-y-2">
			<p className="m-0 flex flex-wrap items-baseline gap-x-3">
				<span className="font-display font-semibold text-xl">{title}</span>
				<span className="text-muted" aria-live="polite">
					{picked === null
						? `${number(people.length)} people, ${number(immigrants)} of them immigrants`
						: `${number(picked)} of ${number(people.length)} people stand out`}
				</span>
			</p>
			{children}
		</div>
	);
}

const ZOOM = { min: 1, max: 6, step: 1.4 };

/** Zoom for the fan, at the foot of the screen while the fan is on it. */
function ZoomControl({
	zoom,
	onZoom,
}: {
	zoom: number;
	onZoom: (next: number) => void;
}) {
	return (
		<div className="pointer-events-none sticky bottom-4 z-10 -mt-14 flex justify-end max-lg:bottom-20">
			<div className="pointer-events-auto flex items-center rounded-full border border-rule bg-surface p-1 shadow-float">
				<IconButton
					label="Zoom out"
					icon={ZoomOut}
					onClick={() => onZoom(zoom / ZOOM.step)}
					disabled={zoom <= ZOOM.min}
				/>
				<button
					type="button"
					title="Fit the whole fan"
					onClick={() => onZoom(1)}
					disabled={zoom === 1}
					className="h-9 w-14 cursor-pointer rounded-full text-center text-sm tabular-nums hover:bg-wash disabled:cursor-default disabled:text-muted disabled:hover:bg-transparent"
				>
					{Math.round(zoom * 100)}%
				</button>
				<IconButton
					label="Zoom in"
					icon={ZoomIn}
					onClick={() => onZoom(zoom * ZOOM.step)}
					disabled={zoom >= ZOOM.max}
				/>
			</div>
		</div>
	);
}

/**
 * The fan's zoom, kept around a point: the one under the pointer for
 * Ctrl/⌘ + wheel and pinch, the middle of what's in view for the buttons.
 */
function useFanZoom(
	frame: RefObject<HTMLDivElement | null>,
	wheel: RefObject<HTMLDivElement | null>,
) {
	const [zoom, setZoom] = useState(1);
	const anchor = useRef<{
		fx: number;
		fy: number;
		x: number;
		y: number;
	} | null>(null);

	const zoomAt = useCallback(
		(next: number, x?: number, y?: number) => {
			const chart = wheel.current;
			const clamped = Math.min(ZOOM.max, Math.max(ZOOM.min, next));
			if (chart) {
				const rect = chart.getBoundingClientRect();
				const px = x ?? rect.left + rect.width / 2;
				const py =
					y ??
					Math.min(Math.max(window.innerHeight / 2, rect.top), rect.bottom);
				anchor.current = {
					fx: (px - rect.left) / rect.width,
					fy: (py - rect.top) / rect.height,
					x: px,
					y: py,
				};
			}
			setZoom(clamped);
		},
		[wheel],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs after each zoom change
	useLayoutEffect(() => {
		const chart = wheel.current;
		const container = frame.current;
		const point = anchor.current;
		anchor.current = null;
		if (!chart || !container || !point) return;
		const rect = chart.getBoundingClientRect();
		container.scrollLeft += rect.left + point.fx * rect.width - point.x;
		window.scrollBy(0, rect.top + point.fy * rect.height - point.y);
	}, [zoom, frame, wheel]);

	useEffect(() => {
		const container = frame.current;
		if (!container) return;
		const onWheel = (event: WheelEvent) => {
			if (!event.ctrlKey && !event.metaKey) return;
			event.preventDefault();
			setZoom((current) => {
				const next = current * Math.exp(-event.deltaY * 0.01);
				const chart = wheel.current;
				if (chart) {
					const rect = chart.getBoundingClientRect();
					anchor.current = {
						fx: (event.clientX - rect.left) / rect.width,
						fy: (event.clientY - rect.top) / rect.height,
						x: event.clientX,
						y: event.clientY,
					};
				}
				return Math.min(ZOOM.max, Math.max(ZOOM.min, next));
			});
		};
		container.addEventListener("wheel", onWheel, { passive: false });
		return () => container.removeEventListener("wheel", onWheel);
	}, [frame, wheel]);

	return { zoom, zoomAt };
}

function FanView({
	root,
	lines,
	query,
}: {
	root: string | undefined;
	lines: LineId[];
	query: AncestorsResult;
}) {
	const frame = useRef<HTMLDivElement>(null);
	const wheel = useRef<HTMLDivElement>(null);
	const { zoom, zoomAt } = useFanZoom(frame, wheel);
	const cards = useChartCards();
	useDragPan(frame);

	return (
		<>
			<div
				ref={frame}
				className={cn(
					"-mx-page overflow-x-auto px-page [scrollbar-width:thin]",
					zoom > 1 && "cursor-grab",
				)}
			>
				<div
					ref={wheel}
					className="mx-auto aspect-square"
					style={{ width: `calc(min(100%, 100dvh - 6rem) * ${zoom})` }}
				>
					{query.isPending ? (
						<ShellBar className="size-full rounded-full" />
					) : query.isError ? (
						<CardError retry={query.refetch} />
					) : query.data.branches.every((b) => b.slots.length === 0) ? (
						<NotFound />
					) : (
						<div className="size-full animate-fade-in">
							<FanChart
								tree={query.data}
								hubLabel={`${lines.length} lines`}
								selectedId={cards.selectedId}
								tracedId={cards.tracedId}
								pointer={cards.pointer}
							/>
						</div>
					)}
				</div>
			</div>
			<ZoomControl zoom={zoom} onZoom={zoomAt} />
			<ChartCards
				cards={cards}
				recenter={(personKey) => (
					<Recenter personKey={personKey} root={root ?? ""} view="fan" />
				)}
			/>
		</>
	);
}

function PedigreeView({
	root,
	query,
	depth,
}: {
	root: string | undefined;
	query: AncestorsResult;
	depth: number;
}) {
	const structure = useStructure();
	const cards = useChartCards();
	const frame = useRef<HTMLDivElement>(null);
	useDragPan(frame);
	const branches =
		query.data?.branches.filter((branch) => branch.slots.length > 0) ?? [];
	const loaded = query.data !== undefined;
	// A tall chart opens on its first person, who sits halfway down it.
	useLayoutEffect(() => {
		const first = frame.current?.querySelector("[data-first-person]");
		if (!loaded || !first || window.location.hash) return;
		if (first.getBoundingClientRect().bottom > window.innerHeight)
			first.scrollIntoView();
	}, [loaded]);

	return (
		<>
			{branches.length > 1 ? (
				<nav
					aria-label="Go to a line"
					className="-mt-2 flex flex-wrap items-center gap-x-1 text-sm"
				>
					<span className="mr-1 text-muted">Go to</span>
					{branches.map(({ line }) => (
						<a
							key={line}
							href={`#line-${line}`}
							className="rounded-full px-2 py-0.5 text-accent no-underline hover:bg-accent-soft"
						>
							{lineName(structure, line)}
						</a>
					))}
				</nav>
			) : null}
			<div
				ref={frame}
				className="-mx-page cursor-grab overflow-x-auto px-page pb-2 [scrollbar-width:thin]"
			>
				{query.isPending ? (
					<PedigreeShell />
				) : query.isError ? (
					<CardError retry={query.refetch} />
				) : branches.length === 0 ? (
					<NotFound />
				) : (
					<div className="flex w-max animate-fade-in flex-col gap-10">
						{branches.map((branch, index) => (
							<PedigreeBranch
								key={branch.line ?? "root"}
								branch={branch}
								titled={branches.length > 1}
								prefix={`${index}/`}
								depth={depth}
								cards={cards}
							/>
						))}
					</div>
				)}
			</div>
			<ChartCards
				cards={cards}
				recenter={(personKey) => (
					<Recenter personKey={personKey} root={root ?? ""} view="pedigree" />
				)}
			/>
		</>
	);
}

/** One line's pedigree, with the boxes opened or folded by hand since the page loaded. */
function PedigreeBranch({
	branch,
	titled,
	prefix,
	depth,
	cards,
}: {
	branch: ChartBranch;
	titled: boolean;
	prefix: string;
	depth: number;
	cards: ReturnType<typeof useChartCards>;
}) {
	const structure = useStructure();
	const [byHand, setByHand] = useState<ReadonlyMap<number, boolean>>(new Map());
	const { stands } = useChartLook();
	const way = useMemo(
		() => onTheWayTo(branch.slots, stands ?? (() => false)),
		[branch.slots, stands],
	);
	const isOpen = useCallback(
		(ahnen: number, generation: number) =>
			byHand.get(ahnen) ?? (generation < depth - 1 || way.has(ahnen)),
		[byHand, depth, way],
	);
	const toggle = useCallback(
		(ahnen: number, open: boolean) =>
			setByHand((current) => new Map(current).set(ahnen, open)),
		[],
	);
	const pointer = useMemo(
		() => prefixPointer(cards.pointer, prefix),
		[cards.pointer, prefix],
	);
	const own = (id: string | null) =>
		id?.startsWith(prefix) ? id.slice(prefix.length) : null;
	return (
		<section className="flex flex-col gap-1">
			{titled ? (
				<h2 className="sticky left-0 m-0 w-fit font-display font-semibold text-lg">
					{lineLabel(structure, branch.line)}
				</h2>
			) : null}
			<PedigreeChart
				slots={branch.slots}
				line={branch.line}
				isOpen={isOpen}
				way={way}
				onToggle={toggle}
				selectedId={own(cards.selectedId)}
				tracedId={own(cards.tracedId)}
				pointer={pointer}
			/>
		</section>
	);
}

/** Keeps selections apart when one page draws several pedigrees. */
function prefixPointer(
	pointer: ReturnType<typeof useChartCards>["pointer"],
	prefix: string,
): ReturnType<typeof useChartCards>["pointer"] {
	return {
		onHover: (selection, point) =>
			pointer.onHover(
				selection ? { ...selection, id: prefix + selection.id } : null,
				point,
			),
		onPin: (selection, point) =>
			pointer.onPin({ ...selection, id: prefix + selection.id }, point),
	};
}

function DescendantsSummary({ data }: { data: DescendantsData }) {
	if (!data.available) return null;
	return (
		<p className="m-0 text-muted text-sm">
			{data.people.toLocaleString("en-US")} people, {data.living} of them living
		</p>
	);
}

/** The chosen lines' sections; a person root keeps everything. */
function chosenGroups(
	groups: DescendantGroup[],
	root: string | undefined,
	lines: LineId[],
): DescendantGroup[] {
	if (root) return groups;
	return groups
		.map((group) => ({
			...group,
			branches: group.branches.filter((branch) =>
				(lines as string[]).includes(branch.line),
			),
		}))
		.filter((group) => group.branches.length > 0);
}

function Descendants({
	root,
	lines,
	shell,
	children,
}: {
	root: string | undefined;
	lines: LineId[];
	shell: ReactNode;
	children: (groups: DescendantGroup[]) => ReactNode;
}) {
	const query = useQuery(descendantsQuery(root ?? "me"));
	if (query.isPending) {
		return (
			<div
				role="status"
				aria-busy="true"
				aria-label="Loading descendants"
				className="flex flex-col gap-page"
			>
				<Card className="flex flex-col gap-3">
					<ShellBar className="h-6 w-48" />
					{shell}
				</Card>
			</div>
		);
	}
	if (query.isError) {
		return (
			<Card>
				<CardError retry={query.refetch} />
			</Card>
		);
	}
	const data = query.data;
	if (!data.available) {
		return (
			<Card>
				<EmptyState icon={FileQuestion} title="No family tree export">
					Descendants are read from the data repo's tree/tree.gramps.xml, which
					isn't here. Point the site at a data repo (npm start --
					&lt;folder&gt;) and reload.
				</EmptyState>
			</Card>
		);
	}
	const groups = chosenGroups(data.groups, root, lines);
	if (groups.length === 0) {
		return (
			<Card>
				<NotFound />
			</Card>
		);
	}
	return (
		<div className="flex animate-fade-in flex-col gap-page">
			<DescendantsSummary data={data} />
			{children(groups)}
		</div>
	);
}

function ListView({
	root,
	lines,
}: {
	root: string | undefined;
	lines: LineId[];
}) {
	return (
		<>
			<DescendantLegend />
			<Descendants
				root={root}
				lines={lines}
				shell={
					<>
						<ShellBar className="h-5 w-80" />
						<ShellBar className="ml-6 h-5 w-64" />
						<ShellBar className="ml-6 h-5 w-72" />
						<ShellBar className="ml-12 h-5 w-56" />
					</>
				}
			>
				{(groups) =>
					groups.map((group) => (
						<Card key={group.id} className="flex flex-col gap-4">
							<div>
								<CardTitle className="text-xl">{group.name}</CardTitle>
								{group.note ? (
									<p className="m-0 mt-1 text-muted text-sm italic">
										{group.note}
									</p>
								) : null}
							</div>
							{group.branches.map((branch) => (
								<BranchTree key={branch.label} branch={branch} />
							))}
						</Card>
					))
				}
			</Descendants>
		</>
	);
}

function AncestorListView({
	root,
	query,
}: {
	root: string | undefined;
	query: AncestorsResult;
}) {
	const structure = useStructure();
	const branches = (query.data?.branches ?? []).flatMap((branch) => {
		const tree = ancestorTree(branch.slots);
		return tree ? [{ line: branch.line, tree }] : [];
	});
	// Lines sit under their family, as on the descendant list.
	const groups = root
		? [{ id: "root", name: "", note: "", branches }]
		: structure.families
				.map((family) => ({
					id: family.id,
					name: family.name,
					note: family.note,
					branches: branches.filter(
						(branch) =>
							branch.line !== null && family.lines.includes(branch.line),
					),
				}))
				.filter((group) => group.branches.length > 0);

	return (
		<>
			{query.isPending ? (
				<Card
					role="status"
					aria-busy="true"
					aria-label="Loading ancestors"
					className="flex flex-col gap-3"
				>
					<ShellBar className="h-6 w-48" />
					<ShellBar className="h-5 w-80" />
					<ShellBar className="ml-10 h-5 w-64" />
					<ShellBar className="ml-20 h-5 w-72" />
					<ShellBar className="ml-20 h-5 w-56" />
				</Card>
			) : query.isError ? (
				<Card>
					<CardError retry={query.refetch} />
				</Card>
			) : groups.length === 0 ? (
				<Card>
					<NotFound />
				</Card>
			) : (
				<div className="flex animate-fade-in flex-col gap-page">
					{groups.map((group) => (
						<Card key={group.id} className="flex flex-col gap-4">
							{group.name ? (
								<div>
									<CardTitle className="text-xl">{group.name}</CardTitle>
									{group.note ? (
										<p className="m-0 mt-1 text-muted text-sm italic">
											{group.note}
										</p>
									) : null}
								</div>
							) : null}
							{group.branches.map((branch, index) => (
								<section
									// biome-ignore lint/suspicious/noArrayIndexKey: branches keep their order
									key={index}
									className="overflow-x-auto border-rule border-t pt-3 first:border-t-0 first:pt-0"
								>
									{root ? null : (
										<h3 className="m-0 mb-1 font-display font-semibold text-base">
											{lineLabel(structure, branch.line)}
										</h3>
									)}
									<AncestorTreeList node={branch.tree} />
								</section>
							))}
						</Card>
					))}
				</div>
			)}
		</>
	);
}
