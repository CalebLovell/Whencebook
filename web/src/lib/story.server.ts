import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { storyPerson, storyPhotoUrl } from "~/lib/family.server.ts";
import { dataRoot } from "~/lib/gramps.server.ts";
import {
	type Block,
	type Chapter,
	type ChapterSummary,
	type Inline,
	type Segment,
	type Visual,
	visualSourceSchema,
	visualsFileSchema,
} from "~/lib/story.ts";

const CHAPTER_FILE = /^(\d{2})-([a-z0-9-]+)\.md$/;

function historyDir() {
	return path.join(dataRoot(), "history");
}

// Links between chapters ("01-ashgrove.md") become story routes; links to
// repo files (research notes) aren't served, so they render as plain text.
export type HrefResolver = (
	href: string,
) => { href: string; external: boolean } | null;

function resolveHref(href: string): { href: string; external: boolean } | null {
	if (/^https?:\/\//.test(href)) return { href, external: true };
	if (href.startsWith("/")) return { href, external: false };
	const [file, hash] = href.split("#");
	const match = CHAPTER_FILE.exec(file ?? "");
	if (match) {
		return {
			href: `/story/${match[2]}${hash ? `#${hash}` : ""}`,
			external: false,
		};
	}
	return null;
}

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function parseInline(
	text: string,
	resolve: HrefResolver = resolveHref,
): Inline[] {
	const out: Inline[] = [];
	let last = 0;
	for (const match of text.matchAll(INLINE)) {
		const index = match.index ?? 0;
		if (index > last) out.push({ kind: "text", text: text.slice(last, index) });
		const [, strong, em, code, label, href] = match;
		if (strong !== undefined) {
			out.push({ kind: "strong", children: parseInline(strong, resolve) });
		} else if (em !== undefined) {
			out.push({ kind: "em", children: parseInline(em, resolve) });
		} else if (code !== undefined) {
			out.push({ kind: "code", text: code });
		} else if (label !== undefined && href !== undefined) {
			const target = resolve(href);
			if (target) {
				out.push({
					kind: "link",
					...target,
					children: parseInline(label, resolve),
				});
			} else {
				out.push(...parseInline(label, resolve));
			}
		}
		last = index + match[0].length;
	}
	if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
	return out;
}

export function plainText(inlines: Inline[]): string {
	return inlines
		.map((node) =>
			node.kind === "text" || node.kind === "code"
				? node.text
				: plainText(node.children),
		)
		.join("");
}

function slugify(text: string) {
	return text
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

type Parsed = { title: string; subtitle: string | null; blocks: Block[] };

function tableCells(line: string) {
	return line
		.replace(/^\|/, "")
		.replace(/\|$/, "")
		.split("|")
		.map((cell) => cell.trim());
}

export function parseChapter(
	markdown: string,
	resolve: HrefResolver = resolveHref,
): Parsed {
	const inline = (text: string) => parseInline(text, resolve);
	const blocks: Block[] = [];
	let title = "";
	let subtitle: string | null = null;
	let paragraph: string[] = [];
	let quote: string[] = [];
	let list: { ordered: boolean; items: string[] } | null = null;
	let table: string[][] = [];
	const usedIds = new Set<string>();

	const flush = () => {
		if (paragraph.length) {
			const text = paragraph.join(" ");
			const isSubtitle =
				!blocks.length &&
				title &&
				subtitle === null &&
				/^\*[^*].*\*$/.test(text);
			if (isSubtitle) subtitle = text.slice(1, -1);
			else blocks.push({ kind: "paragraph", children: inline(text) });
			paragraph = [];
		}
		if (quote.length) {
			blocks.push({ kind: "quote", children: inline(quote.join(" ")) });
			quote = [];
		}
		if (list) {
			blocks.push({
				kind: "list",
				ordered: list.ordered,
				items: list.items.map(inline),
			});
			list = null;
		}
		if (table.length) {
			const [header = [], ...rows] = table;
			blocks.push({
				kind: "table",
				header: header.map(inline),
				rows: rows.map((row) => row.map(inline)),
			});
			table = [];
		}
	};

	for (const raw of markdown.split("\n")) {
		const line = raw.trimEnd();
		const heading = /^(#{1,4}) (.+)$/.exec(line);
		const item = /^(?:(-)|\d+\.) (.+)$/.exec(line);
		if (table.length && !line.startsWith("|")) flush();
		if (!line.trim()) {
			flush();
		} else if (line.startsWith("|")) {
			if (!table.length) flush();
			// The |---|---| row under the header carries no text.
			if (!/^\|[\s|:-]+\|?$/.test(line)) table.push(tableCells(line));
		} else if (heading) {
			flush();
			const [, hashes = "", text = ""] = heading;
			if (hashes.length === 1) {
				title = text;
				continue;
			}
			const children = inline(text);
			let id = slugify(plainText(children)) || "section";
			while (usedIds.has(id)) id = `${id}-x`;
			usedIds.add(id);
			blocks.push({
				kind: "heading",
				level: hashes.length as 2 | 3 | 4,
				id,
				children,
			});
		} else if (item) {
			const ordered = item[1] === undefined;
			if (
				paragraph.length ||
				quote.length ||
				(list && list.ordered !== ordered)
			)
				flush();
			list ??= { ordered, items: [] };
			list.items.push(item[2] ?? "");
		} else if (list && /^\s+\S/.test(raw)) {
			list.items[list.items.length - 1] += ` ${line.trim()}`;
		} else if (line.startsWith(">")) {
			if (list || paragraph.length) flush();
			quote.push(line.replace(/^>\s?/, ""));
		} else {
			if (list || quote.length) flush();
			paragraph.push(line);
		}
	}
	flush();
	return { title, subtitle, blocks };
}

function countWords(blocks: Block[]) {
	const text = blocks.map(blockText).join(" ");
	return text.split(/\s+/).filter(Boolean).length;
}

type LoadedChapter = ChapterSummary & { blocks: Block[] };

function loadChapters(): LoadedChapter[] {
	const dir = historyDir();
	return readdirSync(dir)
		.map((file) => ({ file, match: CHAPTER_FILE.exec(file) }))
		.filter(({ match }) => match)
		.sort((a, b) => a.file.localeCompare(b.file))
		.map(({ file, match }) => {
			const parsed = parseChapter(readFileSync(path.join(dir, file), "utf8"));
			return {
				slug: match?.[2] ?? file,
				number: Number(match?.[1]),
				title: parsed.title || file,
				subtitle: parsed.subtitle,
				words: countWords(parsed.blocks),
				blocks: parsed.blocks,
			};
		});
}

function summary({ blocks: _blocks, ...rest }: LoadedChapter): ChapterSummary {
	return rest;
}

export function storyChapters(): ChapterSummary[] {
	return loadChapters().map(summary);
}

function blockText(block: Block) {
	if (block.kind === "list") return block.items.map(plainText).join(" ");
	if (block.kind === "table") {
		return [block.header, ...block.rows].flat().map(plainText).join(" ");
	}
	return plainText(block.children);
}

/** Where a segment starts: "top", a heading's id, or a phrase in the text. */
function anchorIndex(blocks: Block[], at: string, from: number) {
	if (at === "top") return 0;
	const heading = blocks.findIndex(
		(block) => block.kind === "heading" && block.id === at,
	);
	if (heading >= 0) return heading;
	const phrase = blocks.findIndex(
		(block, index) => index >= from && blockText(block).includes(at),
	);
	return phrase >= 0 ? phrase : null;
}

function resolveVisual(raw: unknown, where: string): Visual | null {
	const parsed = visualSourceSchema.safeParse(raw);
	if (!parsed.success) {
		console.warn(`story visuals ${where}: ${parsed.error.message}`);
		return null;
	}
	const source = parsed.data;
	switch (source.kind) {
		case "photo": {
			const src = storyPhotoUrl(source.object);
			return src
				? {
						kind: "image",
						src,
						thumb: true,
						caption: parseInline(source.caption),
						credit: "Family photo",
						source: null,
					}
				: null;
		}
		case "picture":
			return existsSync(path.join(historyDir(), "images", source.file))
				? {
						kind: "image",
						src: `/story-images/${source.file}`,
						thumb: false,
						caption: parseInline(source.caption),
						credit: source.credit,
						source: source.source,
					}
				: null;
		case "ship":
			return {
				...source,
				aboard: source.aboard ?? null,
				note: parseInline(source.note ?? ""),
			};
		case "fact":
			return { ...source, text: parseInline(source.text) };
		case "person": {
			const person = storyPerson(source.key);
			return person ? { kind: "person", ...person } : null;
		}
		case "journey":
			return source;
		default:
			return null;
	}
}

/**
 * The chapter's visuals file, matched to its blocks. A segment whose anchor
 * isn't found (the chapter was rewritten) is left out, with a warning, so a
 * stale visuals file never breaks the chapter.
 */
function loadSegments(slug: string, blocks: Block[]): Segment[] {
	const file = path.join(historyDir(), "visuals", `${slug}.json`);
	if (!existsSync(file)) return [];
	const parsed = visualsFileSchema.safeParse(
		JSON.parse(readFileSync(file, "utf8")),
	);
	if (!parsed.success) {
		console.warn(`story visuals ${slug}: ${parsed.error.message}`);
		return [];
	}
	const segments: Segment[] = [];
	let from = 0;
	for (const segment of parsed.data.segments) {
		const start = anchorIndex(blocks, segment.at, from);
		if (start === null) {
			console.warn(`story visuals ${slug}: no place for "${segment.at}"`);
			continue;
		}
		from = start;
		const items = segment.items.flatMap((item) => {
			const visual = resolveVisual(item, `${slug} at "${segment.at}"`);
			return visual ? [visual] : [];
		});
		const same = segments.find((existing) => existing.start === start);
		if (same) same.items.push(...items);
		else if (items.length) segments.push({ start, items });
	}
	return segments.sort((a, b) => a.start - b.start);
}

export function storyChapter(slug: string): Chapter | null {
	const chapters = loadChapters();
	const index = chapters.findIndex((chapter) => chapter.slug === slug);
	const chapter = chapters[index];
	if (!chapter) return null;
	const previous = chapters[index - 1];
	const next = chapters[index + 1];
	return {
		...chapter,
		segments: loadSegments(chapter.slug, chapter.blocks),
		previous: previous ? summary(previous) : null,
		next: next ? summary(next) : null,
	};
}
