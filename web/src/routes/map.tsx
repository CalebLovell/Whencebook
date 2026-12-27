import { useQuery } from "@tanstack/react-query";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useMemo } from "react";
import { z } from "zod";
import { CardError } from "~/components/card-error.tsx";
import type { MapView } from "~/components/family-map.tsx";
import { LinesPicker } from "~/components/lines-picker.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { PeopleFilters } from "~/components/people-filters.tsx";
import { Card } from "~/components/ui/card.tsx";
import { ViewLink, Views } from "~/components/ui/filter.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import type { MapData } from "~/lib/family.ts";
import {
	type LineId,
	lineName,
	linesParamSchema,
	parseLines,
} from "~/lib/lines.ts";
import { mapSeries } from "~/lib/map-colors.ts";
import { drawable } from "~/lib/map-data.ts";
import {
	isFiltered,
	matchesFilter,
	peopleFilterShape,
} from "~/lib/people-filter.ts";
import {
	ancestorsQuery,
	mapDataQuery,
	prefetchInBrowser,
} from "~/lib/queries.ts";
import { pageTitle } from "~/lib/site.ts";
import { useStructure } from "~/lib/use-structure.ts";

const FamilyMap = lazy(() => import("~/components/family-map.tsx"));

const VIEWS = [
	"crossings",
	"migration",
	"graves",
	"lived",
] as const satisfies readonly MapView[];

const VIEW_LABELS: Record<MapView, string> = {
	crossings: "Crossings",
	migration: "Migration",
	graves: "Graves",
	lived: "Homes",
};

const searchSchema = z.object({
	lines: linesParamSchema,
	...peopleFilterShape,
	view: z.enum(VIEWS).default("crossings").catch("crossings"),
});

export const Route = createFileRoute("/map")({
	validateSearch: searchSchema,
	loaderDeps: ({ search }) => ({ lines: search.lines }),
	loader: ({ context, deps }) => {
		const lines = parseLines(context.structure, deps.lines);
		prefetchInBrowser(context.queryClient, mapDataQuery(lines));
		prefetchInBrowser(context.queryClient, ancestorsQuery(lines));
	},
	head: () => ({ meta: [{ title: pageTitle("Map") }] }),
	component: MapPage,
});

function MapPage() {
	const search = Route.useSearch();
	const structure = useStructure();
	const lines = parseLines(structure, search.lines);
	const people = useQuery(ancestorsQuery(lines));
	const { mark, proof, country } = search;
	const keys = useMemo(() => {
		const filter = { mark, proof, country };
		if (!isFiltered(filter)) return null;
		if (!people.data) return undefined;
		return new Set(
			people.data
				.filter((person) => matchesFilter(person, filter))
				.map(({ key }) => key),
		);
	}, [people.data, mark, proof, country]);
	return (
		<PageFrame
			title="Map"
			description="Scroll or pinch to zoom, drag to move, and select a route or a place for the people behind it. Press play on the crossings to watch the family arrive."
			views={
				<Views label="Ways to see the map">
					{VIEWS.map((view) => (
						<ViewLink
							key={view}
							to="/map"
							search={(prev) => ({ ...prev, view })}
							selected={search.view === view}
						>
							{VIEW_LABELS[view]}
						</ViewLink>
					))}
				</Views>
			}
			filters={
				<>
					<LinesPicker lines={lines} />
					<PeopleFilters filter={search} people={people.data} />
				</>
			}
		>
			{keys === undefined && people.isError ? (
				<Card>
					<CardError retry={people.refetch} />
				</Card>
			) : (
				<MapBody lines={lines} view={search.view} keys={keys} />
			)}
		</PageFrame>
	);
}

const VIEW_MEANING: Record<MapView, string> = {
	crossings: "From where each was born to where they are first found",
	migration: "Each generation's birthplace, joined parent to child",
	graves: "Where they are buried",
	lived: "The counties in each line's records, through the years",
};

function summary(view: MapView, data: MapData) {
	const plural = (count: number, word: string) =>
		`${count} ${word}${count === 1 ? "" : "s"}`;
	switch (view) {
		case "crossings": {
			const drawn = data.crossings.filter((c) => c.from && c.to).length;
			const missing = data.crossings.length - drawn;
			return `${plural(data.crossings.length, "immigrant")}${missing ? `, ${drawn} with both ends of the crossing known` : ""}`;
		}
		case "migration":
			return `${plural(data.births.length, "birthplace")} of direct ancestors`;
		case "graves":
			return `${plural(
				data.graves.reduce((sum, grave) => sum + grave.people.length, 0),
				"burial",
			)} at ${plural(data.graves.length, "place")}`;
		case "lived":
			return `${plural(data.events.length, "dated record")}${data.unplaced ? `, ${data.unplaced} more at places not yet located` : ""}`;
	}
}

function MapShell() {
	return <ShellBar className="size-full rounded-xl" />;
}

function MapBody({
	lines,
	view,
	keys,
}: {
	lines: LineId[];
	view: MapView;
	/** The people the filters pick; null for everyone, undefined while loading. */
	keys: Set<string> | null | undefined;
}) {
	const structure = useStructure();
	const query = useQuery(mapDataQuery(lines));
	const series = useMemo(() => mapSeries(structure, lines), [structure, lines]);
	const data = useMemo(
		() =>
			query.data && keys !== undefined ? drawable(query.data, keys) : undefined,
		[query.data, keys],
	);
	return (
		<section className="flex flex-col gap-3">
			<p className="m-0 min-h-6">
				{VIEW_MEANING[view]}
				{data ? (
					<span className="text-muted">. {summary(view, data)}.</span>
				) : null}
			</p>
			<div className="h-[calc(100dvh-15rem)] min-h-[440px] w-full sm:h-[calc(100dvh-var(--header-h)-5.5rem)]">
				{query.isError ? (
					<CardError retry={query.refetch} />
				) : !data ? (
					<MapShell />
				) : (
					<ClientOnly fallback={<MapShell />}>
						<Suspense fallback={<MapShell />}>
							<FamilyMap
								view={view}
								data={data}
								series={series}
								lineName={(line) => lineName(structure, line)}
							/>
						</Suspense>
					</ClientOnly>
				)}
			</div>
		</section>
	);
}
