import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Clock } from "lucide-react";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { Card } from "~/components/ui/card.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import { prefetchInBrowser, storyChaptersQuery } from "~/lib/queries.ts";
import { pageTitle } from "~/lib/site.ts";
import { readingMinutes } from "~/lib/story.ts";
import { cn } from "~/lib/utils.ts";

export const Route = createFileRoute("/story/")({
	loader: ({ context }) =>
		prefetchInBrowser(context.queryClient, storyChaptersQuery()),
	head: () => ({ meta: [{ title: pageTitle("The family history") }] }),
	component: StoryIndexPage,
});

function StoryIndexPage() {
	return (
		<PageFrame
			title="The family history"
			description="When each of our direct lines reached America, told from the immigrants down to the great-grandparents. Start with the overview, then read the chapters in any order."
		>
			<ChapterList />
		</PageFrame>
	);
}

function ChapterList() {
	const query = useQuery(storyChaptersQuery());

	if (query.isPending) {
		return (
			<div
				role="status"
				aria-busy="true"
				aria-label="Loading chapters"
				className="grid gap-page sm:grid-cols-2 xl:grid-cols-3"
			>
				{[0, 1, 2].map((key) => (
					<Card key={key} className="flex flex-col gap-2">
						<ShellBar className="h-3 w-16" />
						<ShellBar className="h-6 w-3/4" />
						<ShellBar className="h-4 w-1/2" />
					</Card>
				))}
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
	if (query.data.length === 0) {
		return (
			<Card>
				<EmptyState icon={BookOpen} title="No chapters yet">
					Chapters are Markdown files in the repo's history folder.
				</EmptyState>
			</Card>
		);
	}

	return (
		<ol className="m-0 grid animate-fade-in list-none gap-page p-0 sm:grid-cols-2 xl:grid-cols-3">
			{query.data.map((chapter) => (
				<li
					key={chapter.slug}
					className={cn("flex", chapter.number === 0 && "col-span-full")}
				>
					<Link
						to="/story/$chapter"
						params={{ chapter: chapter.slug }}
						className="flex w-full flex-col gap-1.5 rounded-xl border border-rule bg-surface p-5 text-ink no-underline shadow-raise transition-[border-color,box-shadow] hover:border-accent hover:shadow-float"
					>
						<span className="text-muted text-sm">
							{chapter.number === 0
								? "Start here"
								: `Chapter ${chapter.number}`}
						</span>
						<span
							className={cn(
								"font-display leading-tight",
								chapter.number === 0
									? "font-medium text-3xl sm:text-4xl"
									: "font-semibold text-2xl",
							)}
						>
							{chapter.title}
						</span>
						{chapter.subtitle ? (
							<span className="font-display text-muted italic">
								{chapter.subtitle}
							</span>
						) : null}
						<span className="mt-auto flex items-center gap-1 pt-3 text-muted text-sm">
							<Clock aria-hidden="true" className="size-3.5" />
							{readingMinutes(chapter.words)} min read
						</span>
					</Link>
				</li>
			))}
		</ol>
	);
}
