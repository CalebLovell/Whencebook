import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BookOpenCheck, NotebookPen, Search, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { z } from "zod";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { Card } from "~/components/ui/card.tsx";
import { FilterSearch, ViewLink, Views } from "~/components/ui/filter.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import { prefetchInBrowser, researchIndexQuery } from "~/lib/queries.ts";
import type { ResearchIndex } from "~/lib/research.ts";
import { pageTitle } from "~/lib/site.ts";

const searchSchema = z.object({
	show: z.enum(["proofs", "logs"]).default("proofs").catch("proofs"),
	q: z.string().default("").catch(""),
});

export const Route = createFileRoute("/research")({
	validateSearch: searchSchema,
	loader: ({ context }) =>
		prefetchInBrowser(context.queryClient, researchIndexQuery()),
	head: () => ({ meta: [{ title: pageTitle("Research") }] }),
	component: ResearchPage,
});

/** Every written proof and research log, so none depends on a person's page naming it. */
function ResearchPage() {
	const { show, q } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const query = useQuery(researchIndexQuery());
	const count = (list: unknown[] | undefined) =>
		list ? ` (${list.length})` : "";
	return (
		<PageFrame
			title="Research"
			description="Everything written up along the way. A proof makes the whole case for one question, such as who someone's parents were. A log says what was searched, found and changed."
			views={
				<Views label="What to show">
					<ViewLink
						to="/research"
						search={(prev) => ({ ...prev, show: "proofs" })}
						selected={show === "proofs"}
						icon={BookOpenCheck}
					>
						Written proofs{count(query.data?.proofs)}
					</ViewLink>
					<ViewLink
						to="/research"
						search={(prev) => ({ ...prev, show: "logs" })}
						selected={show === "logs"}
						icon={NotebookPen}
					>
						Research logs{count(query.data?.logs)}
					</ViewLink>
				</Views>
			}
			filters={
				<FilterSearch
					label="Find by title"
					icon={Search}
					value={q}
					onChange={(value) =>
						navigate({
							search: (prev) => ({ ...prev, q: value }),
							replace: true,
						})
					}
				/>
			}
		>
			{query.isPending ? (
				<div
					role="status"
					aria-busy="true"
					aria-label="Loading"
					className="flex flex-col gap-2"
				>
					{[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
						<ShellBar key={row} className="h-12 w-full rounded-lg" />
					))}
				</div>
			) : query.isError ? (
				<Card>
					<CardError retry={query.refetch} />
				</Card>
			) : show === "proofs" ? (
				<Proofs proofs={query.data.proofs.filter(titled(q))} />
			) : (
				<Logs logs={query.data.logs.filter(titled(q))} />
			)}
		</PageFrame>
	);
}

/** Whether a title holds every word typed. */
function titled(q: string) {
	const words = q.toLowerCase().split(/\s+/).filter(Boolean);
	return ({ title }: { title: string }) =>
		words.every((word) => title.toLowerCase().includes(word));
}

const ROW =
	"flex min-h-11 items-center rounded-md px-3 py-2 text-accent no-underline hover:bg-accent-soft";

function Nothing({ children }: { children: ReactNode }) {
	return (
		<Card>
			<EmptyState icon={SearchX} title="Nothing here">
				{children}
			</EmptyState>
		</Card>
	);
}

function Proofs({ proofs }: { proofs: ResearchIndex["proofs"] }) {
	const { q } = Route.useSearch();
	if (proofs.length === 0)
		return (
			<Nothing>
				{q
					? "No proof has those words in its title."
					: "Proofs are Markdown files in the research/proofs folder."}
			</Nothing>
		);
	return (
		<Card className="animate-fade-in p-2">
			<ul className="m-0 list-none gap-x-4 p-0 lg:columns-2">
				{proofs.map((proof) => (
					<li key={proof.slug} className="break-inside-avoid">
						<Link
							to="/proofs/$slug"
							params={{ slug: proof.slug }}
							className={ROW}
						>
							{proof.title}
						</Link>
					</li>
				))}
			</ul>
		</Card>
	);
}

function Logs({ logs }: { logs: ResearchIndex["logs"] }) {
	const { q } = Route.useSearch();
	const dates = [...new Set(logs.map((log) => log.date))];
	if (logs.length === 0)
		return (
			<Nothing>
				{q
					? "No log has those words in its title."
					: "Logs are Markdown files in the research/log folder."}
			</Nothing>
		);
	return (
		<div className="animate-fade-in flex flex-col gap-6">
			{dates.map((date) => (
				<section
					key={date}
					className="grid gap-x-6 gap-y-2 md:grid-cols-[8rem_minmax(0,1fr)]"
				>
					<h2 className="font-display m-0 text-xl font-semibold md:pt-3">
						{date || "No date"}
					</h2>
					<Card className="p-2">
						<ul className="m-0 list-none p-0">
							{logs
								.filter((log) => log.date === date)
								.map((log) => (
									<li key={log.slug}>
										<Link
											to="/logs/$slug"
											params={{ slug: log.slug }}
											className={ROW}
										>
											{log.title}
										</Link>
									</li>
								))}
						</ul>
					</Card>
				</section>
			))}
		</div>
	);
}
