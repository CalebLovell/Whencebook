import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
	BookOpen,
	type LucideIcon,
	Map as MapIcon,
	Network,
	Search,
	Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { CardError } from "~/components/card-error.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { Flag } from "~/components/person-marks.tsx";
import { OPEN_SEARCH } from "~/components/sidebar.tsx";
import { Button, ButtonLink } from "~/components/ui/button.tsx";
import { Card, CardTitle } from "~/components/ui/card.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import { Tip } from "~/components/ui/tip.tsx";
import type {
	LineSummary,
	Overview,
	OverviewNode,
	PersonSummary,
} from "~/lib/family.ts";
import { shortYears } from "~/lib/fan-layout.ts";
import { type LineId, lineName } from "~/lib/lines.ts";
import { COUNTRY_UNKNOWN } from "~/lib/people-filter.ts";
import {
	overviewQuery,
	prefetchInBrowser,
	storyChaptersQuery,
} from "~/lib/queries.ts";
import { SITE_NAME } from "~/lib/site.ts";
import { useStructure } from "~/lib/use-structure.ts";
import { cn } from "~/lib/utils.ts";

export const Route = createFileRoute("/")({
	loader: ({ context }) =>
		prefetchInBrowser(context.queryClient, overviewQuery()),
	head: () => ({
		meta: [
			{ title: SITE_NAME },
			// The page names living people.
			{ name: "robots", content: "noindex" },
		],
	}),
	component: OverviewPage,
});

function OverviewPage() {
	const query = useQuery(overviewQuery());
	return (
		<PageFrame bare>
			{query.isPending ? (
				<OverviewShell />
			) : query.isError ? (
				<Card>
					<CardError retry={query.refetch} />
				</Card>
			) : (
				<div className="animate-fade-in mx-auto flex w-full max-w-[88rem] flex-col gap-12 pt-2 sm:pt-8">
					<Hero data={query.data} />
					<Crossing data={query.data} />
					<Lines data={query.data} />
				</div>
			)}
		</PageFrame>
	);
}

const number = (value: number) => value.toLocaleString("en-US");

function totals(lines: LineSummary[]) {
	const countries = new Map<string, number>();
	for (const { country, count } of lines.flatMap((line) => line.countries))
		countries.set(country, (countries.get(country) ?? 0) + count);
	const arrivals = lines.flatMap((line) => line.earliestArrival ?? []);
	return {
		ancestors: lines.reduce((sum, line) => sum + line.ancestors, 0),
		immigrants: lines.reduce((sum, line) => sum + line.immigrants, 0),
		countries: [...countries].sort((a, b) => b[1] - a[1]),
		firstArrival: arrivals.length ? Math.min(...arrivals) : null,
	};
}

/** Who this is about, what was found, and the three ways in. */
function Hero({ data }: { data: Overview }) {
	const chapters = useQuery(storyChaptersQuery());
	const { ancestors, immigrants, firstArrival } = totals(data.lines);
	const hasStory = (chapters.data?.length ?? 0) > 0;
	return (
		<section className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
			<div className="flex flex-col gap-5">
				<h1 className="font-display m-0 text-[clamp(2.75rem,6vw,4.75rem)] leading-[1.02] font-medium tracking-[-0.015em]">
					{data.family ? `The ${data.family} family` : "Our family"}
				</h1>
				<p className="font-display m-0 max-w-[36ch] text-xl leading-snug text-pretty sm:text-2xl">
					{number(ancestors)} ancestors in {data.lines.length} lines, traced
					back to {number(immigrants)} immigrants
					{firstArrival
						? `. The first reached ${data.homeName} in ${firstArrival}.`
						: "."}
				</p>
				<div className="flex flex-wrap gap-2.5 pt-1">
					{hasStory ? (
						<ButtonLink
							to="/story"
							icon={BookOpen}
							variant="primary"
							className="h-11 px-5 text-base"
						>
							Read our history
						</ButtonLink>
					) : null}
					<ButtonLink
						to="/pedigree"
						icon={Network}
						variant={hasStory ? "quiet" : "primary"}
						className="h-11 px-5 text-base"
					>
						Explore the tree
					</ButtonLink>
					<Button
						icon={Search}
						onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH))}
						className="h-11 px-5 text-base"
					>
						Find someone
					</Button>
				</div>
			</div>
			{data.faces.length >= 6 ? <Faces people={data.faces} /> : null}
		</section>
	);
}

/** Photographs of the people themselves, each a way to their page. */
function Faces({ people }: { people: PersonSummary[] }) {
	return (
		<ul className="m-0 grid list-none grid-cols-6 gap-2 p-0 sm:gap-2.5 lg:grid-cols-4 2xl:grid-cols-6">
			{people.slice(0, people.length - (people.length % 6)).map((person) => (
				<li key={person.key}>
					<Link
						to="/people/$personKey"
						params={{ personKey: person.key }}
						title={`${person.name}, ${shortYears(person.born, person.died)}`}
						className="block overflow-hidden rounded-lg"
					>
						<img
							src={`${person.photo}?thumb`}
							alt={person.name}
							decoding="async"
							className="aspect-[4/5] w-full object-cover object-top grayscale transition duration-300 hover:scale-105 hover:grayscale-0 lg:aspect-square 2xl:aspect-[4/5]"
						/>
					</Link>
				</li>
			))}
		</ul>
	);
}

/** Where the immigrants came from, and when: both lead to the people. */
function Crossing({ data }: { data: Overview }) {
	const { countries, immigrants } = totals(data.lines);
	if (immigrants === 0) return null;
	const most = Math.max(...countries.map(([, count]) => count));
	return (
		<section className="gap-page grid lg:grid-cols-2">
			<Card className="flex flex-col gap-4 sm:p-6">
				<CardTitle>Where they came from</CardTitle>
				<ul className="m-0 -mx-2 flex list-none flex-col p-0">
					{countries.map(([country, count]) => (
						<li key={country || COUNTRY_UNKNOWN}>
							<Link
								to="/people"
								search={{
									mark: "immigrant",
									country: country || COUNTRY_UNKNOWN,
								}}
								className="text-ink hover:bg-wash grid grid-cols-[1.5rem_minmax(6.5rem,8.5rem)_minmax(0,1fr)_1.75rem] items-center gap-3 rounded-md px-2 py-1 no-underline"
							>
								<Flag
									country={country}
									aria-hidden="true"
									className="h-4 w-6"
								/>
								<span className="truncate">{country || "Not known yet"}</span>
								<span aria-hidden="true" className="h-2.5">
									<span
										className="bg-accent block h-full rounded-r"
										style={{ width: `max(3px, ${(count / most) * 100}%)` }}
									/>
								</span>
								<span className="text-right tabular-nums">{count}</span>
							</Link>
						</li>
					))}
				</ul>
			</Card>
			<Card className="flex flex-col gap-4 sm:p-6">
				<CardTitle>When they came</CardTitle>
				<Arrivals arrivals={data.arrivals} />
				<ButtonLink
					to="/map"
					search={{ view: "crossings" }}
					icon={MapIcon}
					className="self-start"
				>
					See the crossings on the map
				</ButtonLink>
			</Card>
		</section>
	);
}

function Arrivals({ arrivals }: { arrivals: Overview["arrivals"] }) {
	const most = Math.max(1, ...arrivals.map(({ count }) => count));
	const peak = arrivals.find(({ count }) => count === most);
	return (
		<div className="flex flex-1 flex-col gap-2">
			{peak ? (
				<p className="text-muted m-0">
					More came in the {peak.decade}s than in any other decade: {peak.count}{" "}
					people. Select a decade to see who they were.
				</p>
			) : null}
			<div className="flex min-h-44 flex-1 items-end gap-[2px]">
				{arrivals.map(({ decade, count }) => (
					<Link
						key={decade}
						to="/people"
						search={{ arrived: decade, sort: "born" }}
						disabled={count === 0}
						aria-label={`${decade}s: ${count} ${count === 1 ? "immigrant" : "immigrants"}`}
						className="group relative flex h-full min-w-0 flex-1 flex-col justify-end"
					>
						<span
							aria-hidden="true"
							className="bg-ink text-surface absolute top-0 left-1/2 z-10 hidden -translate-x-1/2 rounded-md px-2 py-1 text-xs whitespace-nowrap group-hover:block group-focus-visible:block"
						>
							{decade}s: {count}
						</span>
						<span
							aria-hidden="true"
							className="bg-accent w-full rounded-t transition-opacity group-hover:opacity-70"
							style={{
								height: count ? `max(4px, ${(count / most) * 82}%)` : 1,
							}}
						/>
					</Link>
				))}
			</div>
			<div
				aria-hidden="true"
				className="border-rule-strong text-muted flex gap-[2px] border-t pt-1 text-xs tabular-nums"
			>
				{arrivals.map(({ decade }) => (
					<span key={decade} className="h-4 min-w-0 flex-1 whitespace-nowrap">
						{decade % 50 === 0 ? decade : ""}
					</span>
				))}
			</div>
		</div>
	);
}

/**
 * The lines, each named for one great-grandparent: on wide screens joined to
 * the family they come down to, on narrow ones under their family's name.
 */
function Lines({ data }: { data: Overview }) {
	const structure = useStructure();
	const summaryOf = (id: string) => data.lines.find(({ line }) => line === id);
	const blood = structure.families.filter(
		(family) => !family.lines.every((line) => data.byMarriage.includes(line)),
	);
	return (
		<section className="flex flex-col gap-5">
			<div>
				<h2 className="font-display m-0 text-3xl font-medium">The lines</h2>
				<p className="text-muted m-0 mt-1 max-w-[65ch]">
					A line is everyone above one great-grandparent. Pick one to see its
					tree, its people or its places.
				</p>
			</div>
			<div className="hidden xl:block">
				<FamilyTree data={data} />
			</div>
			<div className="flex flex-col gap-6 xl:hidden">
				{blood.map((family) => (
					<LineGroup
						key={family.id}
						title={`${family.name} family`}
						lines={family.lines.flatMap((line) => summaryOf(line) ?? [])}
					/>
				))}
			</div>
			{data.byMarriage.length > 0 ? (
				<LineGroup
					title="By marriage"
					note="A step-parent's lines: family, though not by blood, and traced like the others."
					lines={data.byMarriage.flatMap((line) => summaryOf(line) ?? [])}
				/>
			) : null}
		</section>
	);
}

function LineGroup({
	title,
	note,
	lines,
}: {
	title: string;
	note?: string;
	lines: LineSummary[];
}) {
	return (
		<section className="flex flex-col gap-3">
			<div>
				<h3 className="font-display m-0 text-xl font-semibold">{title}</h3>
				{note ? <p className="text-muted m-0">{note}</p> : null}
			</div>
			<div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
				{lines.map((line) => (
					<LineCard key={line.line} line={line} />
				))}
			</div>
		</section>
	);
}

type TreeNode =
	| {
			kind: "person";
			person: PersonSummary | null;
			tag?: string;
			parents: TreeNode[];
	  }
	| { kind: "line"; line: LineSummary };

function treeOf(data: Overview, node: OverviewNode): TreeNode {
	return {
		kind: "person",
		person: node.person,
		tag: node.tag || undefined,
		parents: [
			...node.parents.map((parent) => treeOf(data, parent)),
			...node.lines.flatMap((id) => {
				const line = data.lines.find((candidate) => candidate.line === id);
				return line ? [{ kind: "line" as const, line }] : [];
			}),
		],
	};
}

function FamilyTree({ data }: { data: Overview }) {
	if (!data.tree) return null;
	return (
		<div className="overflow-x-auto pb-2">
			<Branch node={treeOf(data, data.tree)} />
		</div>
	);
}

/** A box with its parents to the right, joined by bracket lines. */
function Branch({ node }: { node: TreeNode }) {
	const box =
		node.kind === "line" ? (
			<div className="min-w-0 flex-1">
				<LineCard line={node.line} />
			</div>
		) : (
			<PersonBox person={node.person} tag={node.tag} />
		);
	if (node.kind === "line" || node.parents.length === 0) return box;
	return (
		<div className="flex min-w-0 flex-1 items-center">
			{box}
			<span aria-hidden="true" className="bg-rule-strong h-px w-4 shrink-0" />
			<div className="flex min-w-0 flex-1 flex-col">
				{node.parents.map((parent, index) => (
					<div
						// biome-ignore lint/suspicious/noArrayIndexKey: a fixed tree
						key={index}
						className={cn(
							"relative flex items-center py-1.5 pl-4",
							"before:bg-rule-strong before:absolute before:top-1/2 before:left-0 before:h-px before:w-4",
							"after:bg-rule-strong after:absolute after:left-0 after:w-px",
							"after:top-0 after:bottom-0 first:after:top-1/2 last:after:bottom-1/2",
						)}
					>
						<Branch node={parent} />
					</div>
				))}
			</div>
		</div>
	);
}

function PersonBox({
	person,
	tag,
}: {
	person: PersonSummary | null;
	/** "Adoptive" or "Birth", where someone has more than one set of parents. */
	tag?: string;
}) {
	if (!person) {
		return (
			<span className="border-rule-strong text-muted flex h-12 w-40 shrink-0 items-center justify-center rounded-md border border-dashed text-sm">
				Not in the tree
			</span>
		);
	}
	const body = (
		<>
			<span className="font-display truncate text-base leading-tight font-semibold">
				{person.name}
			</span>
			<span className="text-muted flex items-center justify-between gap-2 text-xs tabular-nums">
				{shortYears(person.born, person.died)}
				{tag ? (
					<span className="border-rule-strong rounded-full border border-dashed px-1.5 text-xs">
						{tag}
					</span>
				) : null}
			</span>
		</>
	);
	const className = cn(
		"border-rule-strong bg-surface shadow-raise text-ink relative flex w-44 shrink-0 flex-col gap-0.5 overflow-hidden rounded-lg border px-3 py-2 no-underline",
	);
	return !person.hasPage ? (
		<span className={className}>{body}</span>
	) : (
		<Link
			to="/people/$personKey"
			params={{ personKey: person.key }}
			className={cn(className, "hover:border-accent")}
		>
			{body}
		</Link>
	);
}

/** One line: its first ancestor, how far back it goes, its immigrants' countries and links to it. */
function LineCard({ line }: { line: LineSummary }) {
	const structure = useStructure();
	const { root } = line;
	return (
		<article className="border-rule bg-surface shadow-raise flex h-full flex-col gap-2 rounded-xl border px-4 py-3">
			<div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
				<h3 className="font-display m-0 text-xl leading-tight font-semibold">
					{lineName(structure, line.line)}
				</h3>
				<span className="text-muted text-sm tabular-nums">
					{line.ancestors} {line.ancestors === 1 ? "ancestor" : "ancestors"},{" "}
					{line.depth + 1} {line.depth === 0 ? "generation" : "generations"}
				</span>
			</div>
			<p className="m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
				{line.immigrants === 0 ? (
					<span className="text-muted">No immigrant found yet</span>
				) : (
					line.countries.map(({ country, count }) => (
						<Tip
							key={country || COUNTRY_UNKNOWN}
							text={`${count} from ${country || "a country not known"}`}
							className="items-center gap-1"
						>
							<Flag
								country={country}
								aria-hidden="true"
								className="h-3 w-[18px]"
							/>
							<span className="tabular-nums">{count}</span>
						</Tip>
					))
				)}
			</p>
			<div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
				<Link
					to="/people/$personKey"
					params={{ personKey: root.key }}
					className="text-accent min-w-0 truncate text-sm no-underline hover:underline"
				>
					{root.name}{" "}
					<span className="text-muted tabular-nums">
						{shortYears(root.born, root.died)}
					</span>
				</Link>
				<div className="-mr-2 flex shrink-0">
					<LineLink to="/pedigree" line={line.line} icon={Network}>
						Tree
					</LineLink>
					<LineLink to="/people" line={line.line} icon={Users}>
						People
					</LineLink>
					<LineLink to="/map" line={line.line} icon={MapIcon}>
						Map
					</LineLink>
				</div>
			</div>
		</article>
	);
}

function LineLink({
	to,
	line,
	icon: Icon,
	children,
}: {
	to: "/pedigree" | "/people" | "/map";
	line: LineId;
	icon: LucideIcon;
	children: ReactNode;
}) {
	return (
		<Link
			to={to}
			search={{ lines: line }}
			className="text-accent hover:bg-accent-soft inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm no-underline pointer-coarse:h-10"
		>
			<Icon aria-hidden="true" className="size-3.5" />
			{children}
		</Link>
	);
}

function OverviewShell() {
	return (
		<div
			role="status"
			aria-busy="true"
			aria-label="Loading"
			className="mx-auto flex w-full max-w-[88rem] flex-col gap-12 pt-2 sm:pt-8"
		>
			<div className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
				<div className="flex flex-col gap-5">
					<ShellBar className="h-20 w-4/5" />
					<ShellBar className="h-16 w-3/5" />
					<ShellBar className="h-11 w-96 max-w-full" />
				</div>
				<ShellBar className="aspect-[3/2] w-full rounded-lg" />
			</div>
			<div className="gap-page grid lg:grid-cols-2">
				<ShellBar className="h-96 rounded-xl" />
				<ShellBar className="h-96 rounded-xl" />
			</div>
		</div>
	);
}
