import type { UseQueryResult } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileX } from "lucide-react";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { StoryProse } from "~/components/story-prose.tsx";
import { Card } from "~/components/ui/card.tsx";
import { Crumbs } from "~/components/ui/crumbs.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import type { ProofDoc } from "~/lib/research.ts";

/** A written proof or a research log, as it stands in the data repo. */
export function WrittenDoc({
	kind,
	about,
	peopleLabel,
	query,
}: {
	kind: "proof" | "log";
	/** What this kind of writing is, in a sentence. */
	about: string;
	peopleLabel: string;
	query: UseQueryResult<ProofDoc | null>;
}) {
	const crumbs = (
		<Crumbs>
			<Link
				to="/research"
				search={{ show: kind === "log" ? "logs" : "proofs" }}
			>
				Research
			</Link>
			<span>{kind === "log" ? "Research log" : "Written proof"}</span>
		</Crumbs>
	);
	if (query.isLoading) {
		return (
			<PageFrame bare>
				<div
					role="status"
					aria-busy="true"
					aria-label="Loading"
					className="mx-auto flex w-full max-w-[72ch] flex-col gap-4"
				>
					{crumbs}
					<ShellBar className="mt-4 h-10 w-4/5" />
					<ShellBar className="mb-4 h-5 w-1/2" />
					{[0, 1, 2, 3, 4, 5].map((key) => (
						<ShellBar key={key} className="h-5 w-full" />
					))}
				</div>
			</PageFrame>
		);
	}
	const doc = query.data;
	if (query.isError || !doc) {
		return (
			<PageFrame bare>
				{crumbs}
				<Card>
					{query.isError ? (
						<CardError retry={query.refetch} />
					) : (
						<EmptyState
							icon={FileX}
							title={kind === "log" ? "No such log" : "No such proof"}
						>
							The one in the link isn't in the research folder.
						</EmptyState>
					)}
				</Card>
			</PageFrame>
		);
	}
	const sections = doc.blocks.flatMap((block) =>
		block.kind === "heading" && block.level === 2
			? [
					{
						id: block.id,
						text: block.children
							.map((node) => ("text" in node ? node.text : ""))
							.join(""),
					},
				]
			: [],
	);
	return (
		<PageFrame bare>
			<article className="animate-fade-in mx-auto flex w-full max-w-[72ch] flex-col gap-6">
				{crumbs}
				<header className="flex flex-col gap-4">
					<h1 className="font-display m-0 text-3xl leading-tight font-medium tracking-[-0.01em] text-pretty [overflow-wrap:anywhere] sm:text-4xl">
						{doc.title}
					</h1>
					<p className="text-muted m-0">{about}</p>
					{doc.people.length > 0 ? (
						<p className="m-0">
							<span className="text-muted">{peopleLabel} </span>
							{doc.people.map((person, index) => (
								<span key={person.key}>
									{index > 0 ? ", " : ""}
									<Link
										to="/people/$personKey"
										params={{ personKey: person.key }}
										className="text-accent"
									>
										{person.name}
									</Link>
								</span>
							))}
						</p>
					) : null}
					{sections.length > 2 ? (
						<nav
							aria-label="Sections"
							className="border-rule bg-surface flex flex-wrap gap-x-5 gap-y-1.5 rounded-xl border px-4 py-3 text-sm"
						>
							{sections.map((section) => (
								<a
									key={section.id}
									href={`#${section.id}`}
									className="text-accent no-underline hover:underline"
								>
									{section.text}
								</a>
							))}
						</nav>
					) : null}
				</header>
				<StoryProse blocks={doc.blocks} />
			</article>
		</PageFrame>
	);
}
