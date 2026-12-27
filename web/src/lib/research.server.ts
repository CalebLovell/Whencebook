import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { dataRoot } from "~/lib/gramps.server.ts";
import type {
	LogEntry,
	OpenItem,
	ProofRef,
	ResearchIndex,
} from "~/lib/research.ts";
import {
	type HrefResolver,
	parseChapter,
	parseInline,
	plainText,
} from "~/lib/story.server.ts";
import type { Block, Inline } from "~/lib/story.ts";

// The written research. GPS proofs are Markdown files in ../research/proofs/,
// attached in Gramps as media (text/markdown) to the people they are about.
// Research notes are Gramps notes whose type says what they are: Research,
// Proof, Proof statement and Settled make the research log, To Do the open
// questions. A note's text starts with its date ("2026-12-02: ...", sometimes
// "2026-12-02 (round 3): ...").

const PROOF_DIR = path.join("research", "proofs");

function proofsDir() {
	return path.join(dataRoot(), PROOF_DIR);
}

/** The proof a media path points to (`research/proofs/nutter.md` → `nutter`). */
export function proofSlugOf(mediaPath: string) {
	const match = /(?:^|\/)research\/proofs\/([A-Za-z0-9-]+)\.md$/.exec(
		mediaPath,
	);
	return match?.[1] ?? null;
}

interface LoadedProof {
	slug: string;
	title: string;
	blocks: Block[];
}

const proofCache = new Map<string, { modified: number; proof: LoadedProof }>();

/** Plain-text proof titles read like "John Ashgrove [I0017] and ...". */
function cleanTitle(title: string) {
	return title
		.replace(/\s*\[(?:I\d+|[A-Z][A-Za-z -]+)\]/g, "")
		.replace(/\*\*/g, "")
		.trim();
}

/** Inside a proof, "[I0092]" names a person in the tree and becomes a link to their page. */
function linkPeople(markdown: string) {
	return markdown.replace(
		/\[(I\d+)\](?!\()/g,
		(whole, id: string) => `[${whole.slice(1, -1)}](/people/${id})`,
	);
}

/** Links between the proofs and the logs: a bare "x.md" is in the same folder. */
function docResolver(here: "proofs" | "logs"): HrefResolver {
	return (href) => {
		if (/^https?:\/\//.test(href)) return { href, external: true };
		if (href.startsWith("/")) return { href, external: false };
		const match =
			/^(?:\.\/)?(?:\.\.\/(proofs|log)\/)?([A-Za-z0-9-]+)\.md(#.*)?$/.exec(
				href,
			);
		if (!match || match[2] === "README") return null;
		const folder = match[1] === "log" ? "logs" : (match[1] ?? here);
		return { href: `/${folder}/${match[2]}${match[3] ?? ""}`, external: false };
	};
}
const resolveProofHref = docResolver("proofs");

function loadProof(slug: string): LoadedProof | null {
	return loadDoc(proofsDir(), slug, resolveProofHref);
}

const LOG_DIR = path.join("research", "log");

/** A research log (research/log/<slug>.md): what was searched, found and changed. */
export function logDocument(slug: string) {
	return loadDoc(path.join(dataRoot(), LOG_DIR), slug, docResolver("logs"));
}

function loadDoc(
	dir: string,
	slug: string,
	resolve: HrefResolver,
): LoadedProof | null {
	const file = path.join(dir, `${slug}.md`);
	if (!existsSync(file)) return null;
	const modified = statSync(file).mtimeMs;
	const key = file;
	const cached = proofCache.get(key);
	if (cached && cached.modified === modified) return cached.proof;
	const markdown = readFileSync(file, "utf8");
	const parsed = parseChapter(linkPeople(markdown), resolve);
	const title = /^# (.+)$/m.exec(markdown)?.[1] ?? "";
	const proof = {
		slug,
		title: cleanTitle(title) || slug,
		blocks: parsed.blocks,
	};
	proofCache.set(key, { modified, proof });
	return proof;
}

/** The Markdown files in a research folder, by slug. */
function slugsIn(dir: string) {
	if (!existsSync(dir)) return [];
	return readdirSync(dir)
		.filter((file) => file.endsWith(".md") && file !== "README.md")
		.map((file) => file.replace(/\.md$/, ""));
}

/** Every proof by title, and every log, newest first, numbered ones in order. */
export function researchIndex(): ResearchIndex {
	const natural = new Intl.Collator("en", { numeric: true });
	const proofs = slugsIn(proofsDir())
		.map((slug) => ({ slug, title: loadProof(slug)?.title ?? slug }))
		.sort((a, b) => natural.compare(a.title, b.title));
	const logs = slugsIn(path.join(dataRoot(), LOG_DIR))
		.map((slug) => ({
			slug,
			title: logDocument(slug)?.title ?? slug,
			date: noteDate(/^\d{4}-\d{2}-\d{2}/.exec(slug)?.[0] ?? ""),
		}))
		.sort(
			(a, b) =>
				natural.compare(b.slug.slice(0, 10), a.slug.slice(0, 10)) ||
				natural.compare(a.slug, b.slug),
		);
	return { proofs, logs };
}

export function proofDocument(slug: string) {
	return loadProof(slug);
}

/** The level-2 section whose heading starts with `name`. */
function section(blocks: Block[], name: string): Block[] {
	const start = blocks.findIndex(
		(block) =>
			block.kind === "heading" &&
			block.level === 2 &&
			plainText(block.children).startsWith(name),
	);
	if (start < 0) return [];
	const rest = blocks.slice(start + 1);
	const end = rest.findIndex(
		(block) => block.kind === "heading" && block.level === 2,
	);
	return end < 0 ? rest : rest.slice(0, end);
}

/** The written proofs attached to a person, by their slugs. */
export function proofsFor(slugs: string[]) {
	const proofs: ProofRef[] = [];
	for (const slug of [...new Set(slugs)].sort()) {
		const proof = loadProof(slug);
		if (!proof) continue;
		const conclusion = section(proof.blocks, "Conclusion");
		// What follows is wording for the history chapters, not a finding.
		const editing = conclusion.findIndex(
			(block) =>
				block.kind === "paragraph" &&
				plainText(block.children).startsWith("For the family history"),
		);
		proofs.push({
			slug,
			title: proof.title,
			conclusion: editing < 0 ? conclusion : conclusion.slice(0, editing),
		});
	}
	return proofs;
}

export interface NoteText {
	type: string;
	text: string;
}

const LOG_KIND: Record<string, string> = {
	Research: "Research",
	Proof: "Proof",
	"Proof statement": "Proof statement",
	Settled: "Settled",
};

const DATED = /^(\d{4}-\d{2}-\d{2}[a-z]?)\s*(?:\(([^)]*)\))?\s*:\s*/;

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

function noteDate(value: string) {
	const [year, month, day] = value.slice(0, 10).split("-").map(Number);
	if (!year || !month || !day) return "";
	return `${day} ${MONTHS[month - 1]} ${year}`;
}

const DOC_PATH =
	/(?:research\/)?(proofs|log)\/([A-Za-z0-9-]+)\.md|(?:research\/)?([A-Za-z0-9-]+-findings(?:-\d+)?)\.md/g;

/** Plain note text, with proof and log paths turned into links. */
function noteInline(text: string): Inline[] {
	const out: Inline[] = [];
	let last = 0;
	for (const match of text.matchAll(DOC_PATH)) {
		const index = match.index ?? 0;
		if (match[3]) continue; // findings files aren't served
		if (index > last) out.push({ kind: "text", text: text.slice(last, index) });
		const log = match[1] === "log";
		out.push({
			kind: "link",
			href: log ? `/logs/${match[2]}` : `/proofs/${match[2]}`,
			external: false,
			children: [
				{ kind: "text", text: log ? "the research log" : "the written proof" },
			],
		});
		last = index + match[0].length;
	}
	if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
	return out;
}

/** Notes the research log shows. */
export function isLogNote(note: NoteText) {
	return note.type in LOG_KIND;
}

/** The newest entries first; notes with no date last. */
export function researchLog(notes: NoteText[]): LogEntry[] {
	return notes
		.map((note) => {
			const match = DATED.exec(note.text);
			const body = match ? note.text.slice(match[0].length) : note.text;
			return {
				sort: match?.[1] ?? "",
				entry: {
					kind: LOG_KIND[note.type] ?? "Note",
					date: match?.[1] ? noteDate(match[1]) : "",
					context: match?.[2] ?? "",
					text: noteInline(body),
				},
			};
		})
		.sort((a, b) => b.sort.localeCompare(a.sort))
		.map(({ entry }) => entry);
}

/** Open questions: Gramps's own To Do notes. */
export function isOpenNote(note: NoteText) {
	return note.type === "To Do";
}

export function openNote(note: NoteText): OpenItem {
	const match = DATED.exec(note.text);
	const body = match ? note.text.slice(match[0].length) : note.text;
	const conflict = /^Date conflict[.:]\s*/.exec(body);
	return {
		kind: conflict ? "dateConflict" : "question",
		text: conflict
			? noteInline(body.slice(conflict[0].length))
			: parseInline(linkPeople(body), resolveProofHref),
	};
}
