import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronDown, Search, UsersRound, X } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import {
	AncestorCard,
	AncestorCardShell,
} from "~/components/ancestor-card.tsx";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { LinesPicker } from "~/components/lines-picker.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { PeopleFilters } from "~/components/people-filters.tsx";
import { lineLabel } from "~/components/person-badges.tsx";
import { Button } from "~/components/ui/button.tsx";
import { Card } from "~/components/ui/card.tsx";
import {
	FilterGroup,
	FilterLink,
	FilterSearch,
} from "~/components/ui/filter.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import type { PersonSummary } from "~/lib/family.ts";
import {
	type LineId,
	linesParamSchema,
	parseLines,
	type Structure,
} from "~/lib/lines.ts";
import {
	arrivalDecade,
	matchesFilter,
	peopleFilterShape,
} from "~/lib/people-filter.ts";
import { ancestorsQuery, prefetchInBrowser } from "~/lib/queries.ts";
import { pageTitle } from "~/lib/site.ts";
import { useStructure } from "~/lib/use-structure.ts";

const SORTS = ["line", "born", "name"] as const;
const sortSchema = z.enum(SORTS);
type Sort = z.infer<typeof sortSchema>;
const SORT_LABEL: Record<Sort, string> = {
	line: "Line",
	born: "Year born",
	name: "Name",
};

const searchSchema = z.object({
	lines: linesParamSchema,
	q: z.string().default("").catch(""),
	sort: sortSchema.default("line").catch("line"),
	/** Only one generation (0: the great-grandparents), from the How sure page. */
	generation: z.number().int().optional().catch(undefined),
	/** Only the immigrants who came in one decade (1730), from Home. */
	arrived: z.number().int().optional().catch(undefined),
	...peopleFilterShape,
});

export const Route = createFileRoute("/people/")({
	validateSearch: searchSchema,
	loaderDeps: ({ search }) => ({ lines: search.lines }),
	loader: ({ context, deps }) =>
		prefetchInBrowser(
			context.queryClient,
			ancestorsQuery(parseLines(context.structure, deps.lines)),
		),
	head: () => ({ meta: [{ title: pageTitle("People") }] }),
	component: PeoplePage,
});

const GRID =
	"grid grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] gap-page";

function matches(person: PersonSummary, query: string) {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const haystack =
		`${person.name} ${person.birthPlace} ${person.deathPlace}`.toLowerCase();
	return words.every((word) => haystack.includes(word));
}

function PeoplePage() {
	const search = Route.useSearch();
	const structure = useStructure();
	const lines = parseLines(structure, search.lines);
	const navigate = useNavigate({ from: Route.fullPath });
	const query = useQuery(ancestorsQuery(lines));
	const people = query.data?.filter(
		(person) =>
			matches(person, search.q) &&
			(search.generation === undefined ||
				person.generation === search.generation) &&
			(search.arrived === undefined ||
				arrivalDecade(person) === search.arrived),
	);
	const shown = people?.filter((person) => matchesFilter(person, search));
	return (
		<PageFrame
			title="People"
			description="Every direct ancestor in the chosen lines, back to the immigrants. Select anyone for their story, family and records."
			filters={
				<>
					<LinesPicker lines={lines} />
					<FilterSearch
						label="Name or place"
						icon={Search}
						value={search.q}
						onChange={(value) =>
							navigate({
								search: (prev) => ({ ...prev, q: value }),
								replace: true,
							})
						}
					/>
					{search.generation === undefined ? null : (
						<FilterLink
							to="/people"
							search={(prev) => ({ ...prev, generation: undefined })}
							selected
							icon={X}
							title="Show every generation"
						>
							{search.generation < 0
								? "Parents who start a family"
								: `Generation ${search.generation + 1}`}
						</FilterLink>
					)}
					{search.arrived === undefined ? null : (
						<FilterLink
							to="/people"
							search={(prev) => ({ ...prev, arrived: undefined })}
							selected
							icon={X}
							title="Show people from every decade"
						>
							Came in the {search.arrived}s
						</FilterLink>
					)}
					<PeopleFilters filter={search} people={people} />
				</>
			}
			options={
				<FilterGroup label="Sort by">
					{SORTS.map((sort) => (
						<FilterLink
							key={sort}
							to="/people"
							search={(prev) => ({ ...prev, sort })}
							selected={search.sort === sort}
						>
							{SORT_LABEL[sort]}
						</FilterLink>
					))}
				</FilterGroup>
			}
		>
			{query.isError ? (
				<Card>
					<CardError retry={query.refetch} />
				</Card>
			) : shown ? (
				<People people={shown} lines={lines} sort={search.sort} />
			) : (
				<PeopleShell />
			)}
		</PageFrame>
	);
}

interface Group {
	id: string;
	label: string;
	people: PersonSummary[];
}

function grouped(
	people: PersonSummary[],
	lines: LineId[],
	sort: Sort,
	structure: Structure,
): Group[] {
	if (sort === "line")
		return lines
			.map((line) => ({
				id: line,
				label: lineLabel(structure, line),
				people: people.filter((person) => person.line === line),
			}))
			.filter((group) => group.people.length > 0);
	if (sort === "name")
		return [
			{
				id: "name",
				label: "",
				people: [...people].sort(
					(a, b) =>
						a.surname.localeCompare(b.surname) || a.name.localeCompare(b.name),
				),
			},
		];
	const centuries = new Map<number | null, PersonSummary[]>();
	for (const person of [...people].sort(
		(a, b) => (a.markers.bornYear ?? 9999) - (b.markers.bornYear ?? 9999),
	)) {
		const year = person.markers.bornYear;
		const century = year === null ? null : Math.floor(year / 100) * 100;
		centuries.set(century, [...(centuries.get(century) ?? []), person]);
	}
	return [...centuries].map(([century, members]) => ({
		id: String(century),
		label:
			century === null ? "Birth year not known" : `Born in the ${century}s`,
		people: members,
	}));
}

function People({
	people,
	lines,
	sort,
}: {
	people: PersonSummary[];
	lines: LineId[];
	sort: Sort;
}) {
	const structure = useStructure();
	if (people.length === 0) {
		return (
			<Card>
				<EmptyState icon={UsersRound} title="No one matches">
					Try fewer filters, more lines or a shorter search.
				</EmptyState>
			</Card>
		);
	}
	const groups = grouped(people, lines, sort, structure);
	return (
		<div className="flex animate-fade-in flex-col gap-10">
			<p className="m-0 -mb-6 text-muted" aria-live="polite">
				{people.length.toLocaleString("en-US")}{" "}
				{people.length === 1 ? "ancestor" : "ancestors"}
			</p>
			{groups.map((group) => (
				<PeopleGroup
					key={`${sort}-${group.id}`}
					group={group}
					// One group alone has the page to itself.
					limit={groups.length > 1 ? 12 : 60}
					showLine={sort !== "line"}
				/>
			))}
		</div>
	);
}

/** A group opens with its first cards; the rest come when asked for. */
function PeopleGroup({
	group,
	limit,
	showLine,
}: {
	group: Group;
	limit: number;
	showLine: boolean;
}) {
	const [all, setAll] = useState(false);
	const shown = all ? group.people : group.people.slice(0, limit);
	const more = group.people.length - shown.length;
	return (
		<section className="flex flex-col gap-4">
			{group.label ? (
				<h2 className="m-0 flex items-baseline gap-2.5 font-display font-semibold text-2xl">
					{group.label}
					<span className="font-normal font-sans text-base text-muted tabular-nums">
						{group.people.length}
					</span>
				</h2>
			) : null}
			<ul className={`${GRID} m-0 list-none p-0`}>
				{shown.map((person) => (
					<li key={person.key} className="min-w-0">
						<AncestorCard person={person} showLine={showLine} />
					</li>
				))}
			</ul>
			{more > 0 ? (
				<Button
					icon={ChevronDown}
					onClick={() => setAll(true)}
					className="self-start"
				>
					Show {more.toLocaleString("en-US")} more
				</Button>
			) : null}
		</section>
	);
}

function PeopleShell() {
	return (
		<>
			<ShellBar className="h-6 w-32" />
			<div
				className={GRID}
				role="status"
				aria-busy="true"
				aria-label="Loading people"
			>
				{Array.from({ length: 12 }, (_, index) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity
					<AncestorCardShell key={index} />
				))}
			</div>
		</>
	);
}
