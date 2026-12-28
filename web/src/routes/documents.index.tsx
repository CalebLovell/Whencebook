import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
	ChevronLeft,
	ChevronRight,
	Files,
	FileText,
	Search,
	X,
} from "lucide-react";
import type { ReactNode } from "react";
import { z } from "zod";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { LinesPicker } from "~/components/lines-picker.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { ButtonLink } from "~/components/ui/button.tsx";
import { Card } from "~/components/ui/card.tsx";
import {
	FilterGroup,
	FilterLink,
	FilterSearch,
} from "~/components/ui/filter.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import {
	DOCUMENT_KIND_LABEL,
	DOCUMENT_KINDS,
	type DocumentSummary,
	documentFiltersSchema,
	filterDocuments,
} from "~/lib/documents.ts";
import { linesParam, parseLines } from "~/lib/lines.ts";
import { documentsQuery, prefetchInBrowser } from "~/lib/queries.ts";
import { pageTitle } from "~/lib/site.ts";
import { useStructure } from "~/lib/use-structure.ts";

const PAGE_SIZE = 60;

const searchSchema = documentFiltersSchema.extend({
	page: z.number().int().min(1).default(1).catch(1),
});

export const Route = createFileRoute("/documents/")({
	validateSearch: searchSchema,
	loader: ({ context }) =>
		prefetchInBrowser(context.queryClient, documentsQuery()),
	head: () => ({ meta: [{ title: pageTitle("Documents") }] }),
	component: DocumentsPage,
});

const GRID =
	"m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] sm:gap-page";

function DocumentsPage() {
	const search = Route.useSearch();
	const structure = useStructure();
	const navigate = useNavigate({ from: Route.fullPath });
	const lines = parseLines(structure, search.lines);
	const query = useQuery(documentsQuery());
	const onLines = filterDocuments(query.data ?? [], {
		...search,
		kind: undefined,
		lines: linesParam(structure, lines) ? lines : null,
	});
	const shown = search.kind
		? onLines.filter((document) => document.kind === search.kind)
		: onLines;
	const countOf = (kind: (typeof DOCUMENT_KINDS)[number]) =>
		onLines.filter((document) => document.kind === kind).length;
	const kinds = DOCUMENT_KINDS.filter(
		(kind) => !query.data || kind === search.kind || countOf(kind) > 0,
	);
	return (
		<PageFrame
			title="Documents"
			description="Every photo in the tree, and a scan of each record that has been saved: census pages, wills, deeds, marriages and pages of old books. Select one to read it full screen, with the people on it and the facts it supports."
			filters={
				<>
					<LinesPicker lines={lines} />
					<FilterSearch
						label="Name, place or words"
						icon={Search}
						value={search.q}
						onChange={(value) =>
							navigate({
								search: (prev) => ({ ...prev, q: value, page: 1 }),
								replace: true,
							})
						}
					/>
					<FilterGroup label="Kind">
						<FilterLink
							to="/documents"
							search={(prev) => ({ ...prev, kind: undefined, page: 1 })}
							selected={!search.kind}
							count={query.data ? onLines.length : undefined}
						>
							All
						</FilterLink>
						{kinds.map((kind) => (
							<FilterLink
								key={kind}
								to="/documents"
								search={(prev) => ({ ...prev, kind, page: 1 })}
								selected={search.kind === kind}
								count={query.data ? countOf(kind) : undefined}
							>
								{DOCUMENT_KIND_LABEL[kind]}
							</FilterLink>
						))}
					</FilterGroup>
				</>
			}
		>
			{query.isPending ? (
				<GalleryShell />
			) : query.isError ? (
				<Card>
					<CardError retry={query.refetch} />
				</Card>
			) : (
				<Gallery documents={shown} />
			)}
		</PageFrame>
	);
}

function PersonChip({ documents }: { documents: DocumentSummary[] }) {
	const { person } = Route.useSearch();
	if (!person) return null;
	const name = documents
		.flatMap(({ people }) => people)
		.find(({ key }) => key === person)?.name;
	return (
		<ButtonLink
			to="/documents"
			search={(prev) => ({ ...prev, person: undefined, page: 1 })}
			icon={X}
			title="Show everyone's documents"
		>
			{name ?? "One person"}
		</ButtonLink>
	);
}

function Gallery({ documents }: { documents: DocumentSummary[] }) {
	const { page } = Route.useSearch();
	const pages = Math.max(1, Math.ceil(documents.length / PAGE_SIZE));
	const current = Math.min(page, pages);
	if (documents.length === 0) {
		return (
			<>
				<PersonChip documents={documents} />
				<Card>
					<EmptyState icon={Files} title="No documents match">
						Nothing saved so far fits these filters.
					</EmptyState>
				</Card>
			</>
		);
	}
	const start = (current - 1) * PAGE_SIZE;
	return (
		<>
			<div className="flex min-h-5 flex-wrap items-center gap-3">
				<PersonChip documents={documents} />
				<p className="text-muted m-0" aria-live="polite">
					{documents.length.toLocaleString("en-US")}{" "}
					{documents.length === 1 ? "document" : "documents"}, oldest first
				</p>
			</div>
			<ul className={`${GRID} animate-fade-in`}>
				{documents.slice(start, start + PAGE_SIZE).map((document) => (
					<li key={document.id} className="min-w-0">
						<DocumentCard document={document} />
					</li>
				))}
			</ul>
			{pages > 1 ? (
				<nav
					aria-label="Pages of documents"
					className="flex items-center justify-center gap-3 text-sm"
				>
					<PageLink page={current - 1} enabled={current > 1}>
						Previous
					</PageLink>
					<span className="text-muted tabular-nums">
						{current} of {pages}
					</span>
					<PageLink page={current + 1} enabled={current < pages}>
						Next
					</PageLink>
				</nav>
			) : null}
		</>
	);
}

function PageLink({
	page,
	enabled,
	children,
}: {
	page: number;
	enabled: boolean;
	children: ReactNode;
}) {
	return (
		<ButtonLink
			to="/documents"
			search={(prev) => ({ ...prev, page })}
			disabled={!enabled}
			icon={children === "Next" ? ChevronRight : ChevronLeft}
			className={enabled ? undefined : "pointer-events-none opacity-50"}
		>
			{children}
		</ButtonLink>
	);
}

function DocumentCard({ document }: { document: DocumentSummary }) {
	const names = document.people.map(({ name }) => name);
	return (
		<Link
			to="/documents/$objectId"
			params={{ objectId: document.id }}
			search={({ lines, kind, q, person }) => ({ lines, kind, q, person })}
			className="border-rule bg-surface text-ink shadow-raise hover:border-accent hover:shadow-float flex h-full flex-col overflow-hidden rounded-xl border no-underline transition-[border-color,box-shadow]"
		>
			<img
				src={`/media/${document.id}?thumb`}
				alt=""
				loading="lazy"
				decoding="async"
				className="border-rule bg-wash aspect-[4/3] w-full border-b object-cover object-top"
			/>
			<span className="flex flex-1 flex-col gap-1 p-3 text-sm">
				<span className="text-muted flex items-center justify-between gap-2 text-xs">
					<span className="truncate">{DOCUMENT_KIND_LABEL[document.kind]}</span>
					<span className="shrink-0 tabular-nums">{document.date}</span>
				</span>
				<span className="line-clamp-3 leading-snug font-semibold [overflow-wrap:anywhere]">
					{document.title}
				</span>
				{names.length > 0 ? (
					<span className="text-muted line-clamp-2 text-xs [overflow-wrap:anywhere]">
						{names.slice(0, 3).join(", ")}
						{names.length > 3 ? ` and ${names.length - 3} more` : ""}
					</span>
				) : null}
				{document.transcribed ? (
					<span className="text-accent mt-auto flex items-center gap-1 text-xs">
						<FileText aria-hidden="true" className="size-3.5" />
						Transcribed
					</span>
				) : null}
			</span>
		</Link>
	);
}

function GalleryShell() {
	return (
		<>
			<ShellBar className="my-0.5 h-4 w-40" />
			<div
				role="status"
				aria-busy="true"
				aria-label="Loading documents"
				className={GRID}
			>
				{Array.from({ length: 18 }, (_, index) => (
					<div
						// biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity
						key={index}
						className="border-rule bg-surface overflow-hidden rounded-xl border"
					>
						<ShellBar className="aspect-[4/3] w-full rounded-none" />
						<div className="flex flex-col gap-2 p-3">
							<ShellBar className="h-3 w-1/2" />
							<ShellBar className="h-4 w-full" />
							<ShellBar className="h-3 w-3/4" />
						</div>
					</div>
				))}
			</div>
		</>
	);
}
