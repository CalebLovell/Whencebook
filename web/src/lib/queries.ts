import {
	type FetchQueryOptions,
	QueryClient,
	type QueryKey,
	queryOptions,
} from "@tanstack/react-query";
import { fetchDescendants } from "~/lib/descendants.functions.ts";
import { fetchDocument, fetchDocuments } from "~/lib/documents.functions.ts";
import {
	fetchAncestors,
	fetchAncestorTree,
	fetchLinesTree,
	fetchLogDoc,
	fetchMapData,
	fetchOverview,
	fetchPerson,
	fetchProofDoc,
	fetchProofSummary,
	fetchResearchIndex,
	fetchSearchIndex,
	fetchStructure,
} from "~/lib/family.functions.ts";
import type { LineId } from "~/lib/lines.ts";
import {
	fetchStoryChapter,
	fetchStoryChapters,
} from "~/lib/story.functions.ts";
import { fetchTimeline } from "~/lib/timeline.functions.ts";

const MINIMUM_SHELL_MS = 200;

async function atLeastShellTime<T>(work: Promise<T>) {
	const [value] = await Promise.all([
		work,
		new Promise((resolve) => setTimeout(resolve, MINIMUM_SHELL_MS)),
	]);
	return value;
}

export function createQueryClient() {
	return new QueryClient({
		defaultOptions: {
			queries: {
				retry: false,
				staleTime: 60_000,
				refetchOnWindowFocus: false,
			},
		},
	});
}

export function prefetchInBrowser<T, Key extends QueryKey>(
	queryClient: QueryClient,
	options: FetchQueryOptions<T, Error, T, Key>,
) {
	if (typeof window !== "undefined") void queryClient.prefetchQuery(options);
}

export const ancestorsQuery = (lines: LineId[]) =>
	queryOptions({
		queryKey: ["ancestors", lines],
		queryFn: () => atLeastShellTime(fetchAncestors({ data: { lines } })),
	});

export const linesTreeQuery = (lines: LineId[], generations: number) =>
	queryOptions({
		queryKey: ["lines-tree", lines.join(","), generations],
		queryFn: () =>
			atLeastShellTime(fetchLinesTree({ data: { lines, generations } })),
	});

export const overviewQuery = () =>
	queryOptions({
		queryKey: ["overview"],
		queryFn: () => atLeastShellTime(fetchOverview()),
	});

export const ancestorTreeQuery = (root: string, generations: number) =>
	queryOptions({
		queryKey: ["ancestor-tree", root, generations],
		queryFn: () =>
			atLeastShellTime(fetchAncestorTree({ data: { root, generations } })),
	});

export const mapDataQuery = (lines: LineId[]) =>
	queryOptions({
		queryKey: ["map", lines],
		queryFn: () => atLeastShellTime(fetchMapData({ data: { lines } })),
	});

export const personQuery = (key: string) =>
	queryOptions({
		queryKey: ["person", key],
		queryFn: () => atLeastShellTime(fetchPerson({ data: { key } })),
	});

export const storyChaptersQuery = () =>
	queryOptions({
		queryKey: ["story"],
		queryFn: () => atLeastShellTime(fetchStoryChapters()),
		staleTime: 0,
	});

export const storyChapterQuery = (slug: string) =>
	queryOptions({
		queryKey: ["story", slug],
		queryFn: () => atLeastShellTime(fetchStoryChapter({ data: { slug } })),
		staleTime: 0,
	});

export const descendantsQuery = (root: string) =>
	queryOptions({
		queryKey: ["descendants", root],
		queryFn: () => atLeastShellTime(fetchDescendants({ data: { root } })),
	});

export const proofSummaryQuery = () =>
	queryOptions({
		queryKey: ["proof-summary"],
		queryFn: () => atLeastShellTime(fetchProofSummary()),
	});

export const logDocQuery = (slug: string) =>
	queryOptions({
		queryKey: ["log-doc", slug],
		queryFn: () => atLeastShellTime(fetchLogDoc({ data: { slug } })),
		staleTime: 0,
	});

export const proofDocQuery = (slug: string) =>
	queryOptions({
		queryKey: ["proof-doc", slug],
		queryFn: () => atLeastShellTime(fetchProofDoc({ data: { slug } })),
		staleTime: 0,
	});

export const researchIndexQuery = () =>
	queryOptions({
		queryKey: ["research-index"],
		queryFn: () => atLeastShellTime(fetchResearchIndex()),
		staleTime: 0,
	});

export const documentsQuery = () =>
	queryOptions({
		queryKey: ["documents"],
		queryFn: () => atLeastShellTime(fetchDocuments()),
	});

export const documentQuery = (id: string) =>
	queryOptions({
		queryKey: ["documents", id],
		queryFn: () => atLeastShellTime(fetchDocument({ data: { id } })),
	});

export const timelineQuery = () =>
	queryOptions({
		queryKey: ["timeline"],
		queryFn: () => atLeastShellTime(fetchTimeline()),
	});

/** The families and lines, from the tree; loaded once by the root route. */
export const structureQuery = () =>
	queryOptions({
		queryKey: ["structure"],
		queryFn: () => fetchStructure(),
		staleTime: 5 * 60 * 1000,
	});

/** Everyone with a page; small enough to load once and filter here. */
export const searchIndexQuery = () =>
	queryOptions({
		queryKey: ["search-index"],
		queryFn: () => fetchSearchIndex(),
		staleTime: 5 * 60 * 1000,
	});
