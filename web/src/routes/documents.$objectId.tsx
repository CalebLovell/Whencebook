import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
	ChevronLeft,
	ChevronRight,
	ExternalLink,
	FileX,
	X,
} from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { ImageStage } from "~/components/image-stage.tsx";
import { ButtonLink } from "~/components/ui/button.tsx";
import { ExternalIconLink, IconLink } from "~/components/ui/icon-button.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import {
	DOCUMENT_KIND_LABEL,
	type DocumentDetail,
	documentFiltersSchema,
	documentIdSchema,
	filterDocuments,
} from "~/lib/documents.ts";
import { linesParam, parseLines } from "~/lib/lines.ts";
import { confidenceLabel } from "~/lib/proof.ts";
import {
	documentQuery,
	documentsQuery,
	prefetchInBrowser,
} from "~/lib/queries.ts";
import { pageTitle } from "~/lib/site.ts";
import { useStructure } from "~/lib/use-structure.ts";

export const Route = createFileRoute("/documents/$objectId")({
	validateSearch: documentFiltersSchema,
	loader: ({ context, params }) => {
		prefetchInBrowser(context.queryClient, documentsQuery());
		if (documentIdSchema.safeParse(params.objectId).success) {
			prefetchInBrowser(context.queryClient, documentQuery(params.objectId));
		}
	},
	head: () => ({ meta: [{ title: pageTitle("Document") }] }),
	component: DocumentPage,
});

/** The documents before and after this one, in the gallery as it was filtered. */
function useNeighbours(objectId: string) {
	const search = Route.useSearch();
	const structure = useStructure();
	const { data } = useQuery(documentsQuery());
	const lines = parseLines(structure, search.lines);
	const list = filterDocuments(data ?? [], {
		...search,
		lines: linesParam(structure, lines) ? lines : null,
	});
	const at = list.findIndex(({ id }) => id === objectId);
	return {
		position: at < 0 ? null : `${at + 1} of ${list.length}`,
		previous: at > 0 ? list[at - 1].id : null,
		next: at >= 0 && at < list.length - 1 ? list[at + 1].id : null,
	};
}

function useViewerKeys(previous: string | null, next: string | null) {
	const navigate = useNavigate({ from: Route.fullPath });
	const { person } = Route.useSearch();
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.altKey || event.ctrlKey || event.metaKey) return;
			const target =
				event.key === "ArrowLeft"
					? previous
					: event.key === "ArrowRight"
						? next
						: null;
			if (target) {
				navigate({
					params: { objectId: target },
					search: (prev) => prev,
					replace: true,
				});
			} else if (event.key === "Escape") {
				if (person) {
					navigate({ to: "/people/$personKey", params: { personKey: person } });
				} else {
					navigate({ to: "/documents", search: (prev) => prev });
				}
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [navigate, previous, next, person]);
}

function DocumentPage() {
	const { objectId } = Route.useParams();
	const valid = documentIdSchema.safeParse(objectId).success;
	const query = useQuery({ ...documentQuery(objectId), enabled: valid });
	const { position, previous, next } = useNeighbours(objectId);
	useViewerKeys(previous, next);
	const missing = !valid || (query.isSuccess && !query.data);
	return (
		<div className="bg-paper flex min-h-dvh flex-col lg:h-dvh">
			<header className="border-rule bg-surface sticky top-0 z-10 flex min-h-12 items-center gap-2 border-b px-2 py-1.5">
				<CloseLink />
				<h1 className="font-display m-0 min-w-0 flex-1 truncate text-base font-semibold text-nowrap">
					{query.data?.title ?? "Document"}
				</h1>
				{position ? (
					<span className="text-muted hidden shrink-0 text-sm tabular-nums sm:inline">
						{position}
					</span>
				) : null}
				<Neighbour id={previous} label="Previous document" icon={ChevronLeft} />
				<Neighbour id={next} label="Next document" icon={ChevronRight} />
				{missing ? null : (
					<ExternalIconLink
						href={`/media/${objectId}`}
						label="Open the image on its own"
						icon={ExternalLink}
					/>
				)}
			</header>
			{missing ? (
				<main id="main" className="flex flex-1 items-center justify-center">
					<EmptyState icon={FileX} title="No document with that ID">
						<ButtonLink to="/documents" icon={ChevronLeft}>
							All documents
						</ButtonLink>
					</EmptyState>
				</main>
			) : (
				<main
					id="main"
					className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]"
				>
					<div className="h-[65dvh] shrink-0 lg:h-auto lg:min-h-0">
						<ImageStage
							key={objectId}
							src={`/media/${objectId}`}
							alt={query.data?.title ?? "Document"}
						/>
					</div>
					<aside
						aria-label="About this document"
						className="border-rule bg-surface p-page flex flex-col gap-5 border-t lg:overflow-y-auto lg:border-t-0 lg:border-l"
					>
						{query.isPending ? (
							<DetailShell />
						) : query.isError ? (
							<CardError retry={query.refetch} />
						) : query.data ? (
							<Details key={objectId} document={query.data} />
						) : null}
					</aside>
				</main>
			)}
		</div>
	);
}

function CloseLink() {
	const { person } = Route.useSearch();
	return person ? (
		<IconLink
			to="/people/$personKey"
			params={{ personKey: person }}
			label="Back to the person"
			icon={X}
		/>
	) : (
		<IconLink
			from={Route.fullPath}
			to="/documents"
			search={(prev) => prev}
			label="Back to the documents"
			icon={X}
		/>
	);
}

function Neighbour({
	id,
	label,
	icon,
}: {
	id: string | null;
	label: string;
	icon: typeof ChevronLeft;
}) {
	return (
		<IconLink
			from={Route.fullPath}
			to="/documents/$objectId"
			params={{ objectId: id ?? "" }}
			search={(prev) => prev}
			replace
			disabled={!id}
			label={label}
			icon={icon}
			className={id ? undefined : "pointer-events-none opacity-40"}
		/>
	);
}

function Block({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-2">
			<h2 className="text-muted m-0 text-sm font-semibold">{title}</h2>
			{children}
		</section>
	);
}

const LINK = /(https?:\/\/[^\s)]+[^\s).,;])/g;

/** Text with its web addresses as links. */
function Linked({ text }: { text: string }) {
	return text.split(LINK).map((part, index) =>
		index % 2 ? (
			<a
				// biome-ignore lint/suspicious/noArrayIndexKey: parts keep their order
				key={index}
				href={part}
				target="_blank"
				rel="noreferrer"
				className="text-accent [overflow-wrap:anywhere]"
			>
				{new URL(part).hostname.replace(/^www\./, "")}
			</a>
		) : (
			part
		),
	);
}

function Details({ document }: { document: DocumentDetail }) {
	return (
		<div className="animate-fade-in flex flex-col gap-6 text-sm">
			<div className="flex flex-col gap-1">
				<p className="text-muted m-0">
					{[DOCUMENT_KIND_LABEL[document.kind], document.date]
						.filter(Boolean)
						.join(" · ")}
				</p>
				<p className="font-display m-0 text-2xl leading-tight font-semibold [overflow-wrap:anywhere]">
					{document.title}
				</p>
			</div>
			{document.summary.length > 0 ? (
				<Block title="In short">
					{document.summary.map((text) => (
						<p
							key={text}
							className="m-0 text-base leading-relaxed [overflow-wrap:anywhere]"
						>
							{text}
						</p>
					))}
				</Block>
			) : null}
			{document.people.length > 0 ? (
				<Block
					title={document.kind === "photo" ? "People" : "What it supports"}
				>
					<ul className="m-0 flex list-none flex-col gap-2 p-0">
						{document.people.map((person) => (
							<li key={person.key} className="[overflow-wrap:anywhere]">
								<Link
									to="/people/$personKey"
									params={{ personKey: person.key }}
									className="text-accent font-medium"
								>
									{person.name}
								</Link>{" "}
								<span className="text-muted tabular-nums">
									{person.lifespan}
								</span>
								{person.facts.length > 0 ? (
									<span className="text-muted block">
										{person.facts.join(", ")}
									</span>
								) : null}
							</li>
						))}
					</ul>
				</Block>
			) : null}
			{document.transcript.length > 0 ? (
				<Block title="Transcription">
					{document.transcript.map((text) => (
						<div
							key={text}
							className="font-display text-base leading-relaxed [overflow-wrap:anywhere]"
						>
							{text.split("\n").map((line, index) => (
								<p
									// biome-ignore lint/suspicious/noArrayIndexKey: lines keep their order
									key={index}
									className="m-0 min-h-3 pl-4 -indent-4"
								>
									{line}
								</p>
							))}
						</div>
					))}
				</Block>
			) : null}
			{document.citations.length > 0 ? (
				<Block title="What the research read here">
					<ul className="m-0 flex list-none flex-col gap-3 p-0">
						{document.citations.map((citation) => (
							<li
								key={`${citation.title}-${citation.page}`}
								className="flex flex-col gap-0.5 [overflow-wrap:anywhere]"
							>
								<span className="font-medium">{citation.title}</span>
								{citation.page ? (
									<span>
										<Linked text={citation.page} />
									</span>
								) : null}
								<span className="border-rule text-muted w-fit rounded-full border px-1.5 text-xs">
									{confidenceLabel(citation.confidence)}
								</span>
							</li>
						))}
					</ul>
				</Block>
			) : null}
			{document.notes.length > 0 ? (
				<Block title="About the image">
					{document.notes.map((note) => (
						<p
							key={note}
							className="text-muted m-0 [overflow-wrap:anywhere] whitespace-pre-line"
						>
							<Linked text={note} />
						</p>
					))}
				</Block>
			) : null}
		</div>
	);
}

function DetailShell() {
	return (
		<div
			role="status"
			aria-busy="true"
			aria-label="Loading"
			className="flex flex-col gap-3"
		>
			<ShellBar className="h-4 w-32" />
			<ShellBar className="h-6 w-full" />
			<ShellBar className="h-4 w-3/4" />
			<ShellBar className="h-4 w-full" />
			<ShellBar className="h-4 w-2/3" />
		</div>
	);
}
