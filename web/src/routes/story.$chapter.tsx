import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	ArrowRight,
	BookOpen,
	BookX,
	ChevronRight,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { StoryProse } from "~/components/story-prose.tsx";
import { StoryVisuals } from "~/components/story-visuals.tsx";
import { ButtonLink } from "~/components/ui/button.tsx";
import { Card } from "~/components/ui/card.tsx";
import { Crumbs } from "~/components/ui/crumbs.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import { prefetchInBrowser, storyChapterQuery } from "~/lib/queries.ts";
import { pageTitle } from "~/lib/site.ts";
import {
	type Block,
	type ChapterSummary,
	chapterSlugSchema,
	type Inline,
	readingMinutes,
	type Segment,
	type Visual,
} from "~/lib/story.ts";

export const Route = createFileRoute("/story/$chapter")({
	loader: ({ context, params }) => {
		if (chapterSlugSchema.safeParse(params.chapter).success) {
			prefetchInBrowser(context.queryClient, storyChapterQuery(params.chapter));
		}
	},
	head: () => ({ meta: [{ title: pageTitle("The family history") }] }),
	component: ChapterPage,
});

function ChapterPage() {
	const { chapter: slug } = Route.useParams();
	const validSlug = chapterSlugSchema.safeParse(slug).success;
	const query = useQuery({ ...storyChapterQuery(slug), enabled: validSlug });

	if (validSlug && query.isPending) return <ChapterShell />;
	if (query.isError) {
		return (
			<PageFrame title="The family history">
				<Card>
					<CardError retry={query.refetch} />
				</Card>
			</PageFrame>
		);
	}
	const chapter = query.data;
	if (!validSlug || !chapter) {
		return (
			<PageFrame title="The family history">
				<Card>
					<EmptyState icon={BookX} title="No such chapter">
						<Link to="/story">See all the chapters</Link>
					</EmptyState>
				</Card>
			</PageFrame>
		);
	}

	const contents = contentsOf(chapter.blocks);

	return (
		<PageFrame bare>
			<div
				aria-hidden="true"
				className="reading-progress bg-accent fixed inset-x-0 top-0 z-30 h-0.5 origin-left"
			/>
			<div className="animate-fade-in mx-auto flex w-full max-w-[84rem] flex-col gap-8">
				<Crumbs>
					<Link to="/story">The family history</Link>
					<span>
						{chapter.number === 0 ? "Overview" : `Chapter ${chapter.number}`}
					</span>
				</Crumbs>
				<ChapterBody
					blocks={chapter.blocks}
					segments={chapter.segments}
					header={
						<header className="mx-auto w-full max-w-[68ch]">
							<h1 className="font-display m-0 text-4xl leading-[1.05] font-medium tracking-[-0.01em] text-balance sm:text-6xl">
								{chapter.title}
							</h1>
							{chapter.subtitle ? (
								<p className="font-display text-muted m-0 mt-3 text-xl text-pretty italic">
									{chapter.subtitle}
								</p>
							) : null}
							<p className="text-muted m-0 mt-3 text-sm">
								{readingMinutes(chapter.words)} min read
							</p>
							{contents.length > 2 ? (
								<ChapterContents sections={contents} />
							) : null}
						</header>
					}
				/>
				<ChapterNav previous={chapter.previous} next={chapter.next} />
			</div>
		</PageFrame>
	);
}

type ContentsEntry = { id: string; text: string; children: ContentsEntry[] };

function headingText(nodes: Inline[]): string {
	return nodes
		.map((node) =>
			node.kind === "text" || node.kind === "code"
				? node.text
				: headingText(node.children),
		)
		.join("");
}

/** The chapter's sections (level 2) with their subsections (level 3). */
function contentsOf(blocks: Block[]): ContentsEntry[] {
	const sections: ContentsEntry[] = [];
	for (const block of blocks) {
		if (block.kind !== "heading" || block.level > 3) continue;
		const entry = {
			id: block.id,
			text: headingText(block.children),
			children: [],
		};
		const parent = sections.at(-1);
		if (block.level === 3 && parent) parent.children.push(entry);
		else sections.push(entry);
	}
	return sections;
}

/** A table of contents from the headings, folded until asked for. */
function ChapterContents({ sections }: { sections: ContentsEntry[] }) {
	return (
		<details className="group border-rule bg-surface mt-5 rounded-xl border px-4 py-3">
			<summary className="text-accent flex cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
				<ChevronRight
					aria-hidden="true"
					className="size-3.5 shrink-0 transition-transform group-open:rotate-90"
				/>
				In this chapter
				<span className="text-muted ml-auto text-sm font-normal">
					{sections.length} sections
				</span>
			</summary>
			<nav aria-label="Contents" className="mt-3">
				<ol className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
					{sections.map((section) => (
						<li key={section.id}>
							<a href={`#${section.id}`} className="text-accent font-medium">
								{section.text}
							</a>
							{section.children.length ? (
								<ol className="m-0 mt-1 flex list-none flex-wrap gap-x-3 gap-y-0.5 p-0 pl-4 text-xs">
									{section.children.map((child) => (
										<li key={child.id}>
											<a
												href={`#${child.id}`}
												className="text-muted hover:text-accent"
											>
												{child.text}
											</a>
										</li>
									))}
								</ol>
							) : null}
						</li>
					))}
				</ol>
			</nav>
		</details>
	);
}

/** A stretch of the chapter and the visuals that stay beside it. */
type Stretch = { start: number; end: number; items: Visual[] };

function stretchesOf(length: number, segments: Segment[]): Stretch[] {
	const stretches: Stretch[] = [];
	const first = segments[0]?.start ?? length;
	if (first > 0) stretches.push({ start: 0, end: first, items: [] });
	segments.forEach((segment, index) => {
		stretches.push({
			start: segment.start,
			end: segments[index + 1]?.start ?? length,
			items: segment.items,
		});
	});
	return stretches;
}

/** `room`: the height of the stretch's text, which its visuals try to fit. */
type Placement = { top: number; height: number; room: number };

const GROUP_GAP = 24;

/**
 * Where each stretch's visuals go in the right-hand column: level with the
 * stretch's text, and as tall as the text, so they stick beside it while it
 * scrolls past and then scroll away with it. A group taller than its text
 * pushes the next group down rather than overlapping it.
 */
function usePlacements(stretches: Stretch[]) {
	const column = useRef<HTMLDivElement | null>(null);
	const texts = useRef<(HTMLDivElement | null)[]>([]);
	const groups = useRef<(HTMLDivElement | null)[]>([]);
	const [placements, setPlacements] = useState<(Placement | null)[] | null>(
		null,
	);
	const [height, setHeight] = useState(0);

	useEffect(() => {
		const root = column.current;
		if (!root) return;
		let frame = 0;
		const measure = () => {
			frame = 0;
			const origin = root.getBoundingClientRect().top;
			// A stretch at the start of the chapter sits beside its title.
			const anchors = stretches.map((stretch, index) =>
				!stretch.items.length
					? null
					: stretch.start === 0
						? 0
						: (texts.current[index]?.getBoundingClientRect().top ?? origin) -
							origin,
			);
			const end = root.offsetHeight;
			let cursor = 0;
			const next: (Placement | null)[] = anchors.map((anchor, index) => {
				if (anchor === null) return null;
				const following = anchors.slice(index + 1).find((a) => a !== null);
				const top = Math.max(anchor, cursor);
				const content = groups.current[index]?.offsetHeight ?? 0;
				const span = (following ?? end) - top - GROUP_GAP;
				const room = (following ?? end) - anchor - GROUP_GAP;
				const placed = { top, height: Math.max(span, content), room };
				cursor = top + placed.height + GROUP_GAP;
				return placed;
			});
			setPlacements(next);
			setHeight(Math.max(end, cursor));
		};
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(measure);
		};
		const observer = new ResizeObserver(schedule);
		observer.observe(root);
		for (const group of groups.current) if (group) observer.observe(group);
		measure();
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	}, [stretches]);

	return { column, texts, groups, placements, height };
}

/**
 * The text runs down the left without a break. From 1024px each stretch's
 * pictures, ships, maps and notes sit in the right-hand column beside it and
 * stay in view (sticky) while its text scrolls past, then scroll on with it.
 * On narrower screens a stretch's visuals come after its first paragraph.
 */
function ChapterBody({
	header,
	blocks,
	segments,
}: {
	header: ReactNode;
	blocks: Block[];
	segments: Segment[];
}) {
	const stretches = useMemo(
		() => stretchesOf(blocks.length, segments),
		[blocks.length, segments],
	);
	const { column, texts, groups, placements, height } =
		usePlacements(stretches);
	if (segments.length === 0) {
		return (
			<>
				{header}
				<StoryProse blocks={blocks} />
			</>
		);
	}
	return (
		<div className="gap-x-10 lg:grid lg:grid-cols-[minmax(0,68ch)_minmax(16rem,26rem)] lg:justify-center">
			<div ref={column} className="min-w-0">
				<div className="mb-page">{header}</div>
				{stretches.map((stretch, index) => {
					const own = blocks.slice(stretch.start, stretch.end);
					const split = own.findIndex((block) => block.kind !== "heading") + 1;
					return (
						<div
							key={stretch.start}
							ref={(element) => {
								texts.current[index] = element;
							}}
						>
							{stretch.items.length ? (
								<>
									<StoryProse
										blocks={own.slice(0, split)}
										continued={index > 0}
									/>
									<div className="mx-auto my-6 max-w-[68ch] lg:hidden">
										<StoryVisuals items={stretch.items} />
									</div>
									<StoryProse blocks={own.slice(split)} continued />
								</>
							) : (
								<StoryProse blocks={own} continued={index > 0} />
							)}
						</div>
					);
				})}
			</div>
			<aside
				aria-label="Pictures and notes"
				className="relative hidden lg:block"
				style={{ minHeight: height || undefined }}
			>
				{stretches.map((stretch, index) => {
					if (!stretch.items.length) return null;
					const placed = placements?.[index];
					return (
						<div
							key={stretch.start}
							className={placed ? "absolute inset-x-0" : "mb-6"}
							style={
								placed ? { top: placed.top, height: placed.height } : undefined
							}
						>
							<div
								ref={(element) => {
									groups.current[index] = element;
								}}
								className="sticky top-4"
							>
								<StoryVisuals items={stretch.items} fit room={placed?.room} />
							</div>
						</div>
					);
				})}
			</aside>
		</div>
	);
}

function ChapterNav({
	previous,
	next,
}: {
	previous: ChapterSummary | null;
	next: ChapterSummary | null;
}) {
	return (
		<nav
			aria-label="Chapters"
			className="gap-page border-rule pt-page mx-auto flex w-full max-w-[68ch] flex-wrap justify-between border-t"
		>
			{previous ? (
				<ButtonLink
					to="/story/$chapter"
					params={{ chapter: previous.slug }}
					icon={ArrowLeft}
					className="max-w-full"
				>
					<span className="truncate">{previous.title}</span>
				</ButtonLink>
			) : (
				<ButtonLink to="/story" icon={BookOpen}>
					All chapters
				</ButtonLink>
			)}
			{next ? (
				<ButtonLink
					to="/story/$chapter"
					params={{ chapter: next.slug }}
					icon={ArrowRight}
					variant="primary"
					className="max-w-full"
				>
					<span className="truncate">{next.title}</span>
				</ButtonLink>
			) : (
				<ButtonLink to="/story" icon={BookOpen}>
					All chapters
				</ButtonLink>
			)}
		</nav>
	);
}

function ChapterShell() {
	return (
		<PageFrame bare>
			<div
				role="status"
				aria-busy="true"
				aria-label="Loading chapter"
				className="mx-auto flex w-full max-w-[84rem] flex-col gap-8"
			>
				<ShellBar className="h-5 w-48" />
				<div className="flex w-full max-w-[68ch] flex-col gap-3">
					<ShellBar className="h-14 w-3/4" />
					<ShellBar className="mb-6 h-6 w-1/2" />
					{[0, 1, 2, 3, 4, 5].map((key) => (
						<ShellBar key={key} className="h-5 w-full" />
					))}
				</div>
			</div>
		</PageFrame>
	);
}
