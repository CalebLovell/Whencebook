import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Scale } from "lucide-react";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { Card, CardTitle } from "~/components/ui/card.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import type { ProofCounts, ProofSummary } from "~/lib/family.ts";
import { lineInfo, lineName } from "~/lib/lines.ts";
import {
	CONFIDENCE_LABELS,
	PROOF_LEVELS,
	PROOF_MEANING,
	type ProofLevel,
	proofFill,
	proofText,
} from "~/lib/proof.ts";
import { prefetchInBrowser, proofSummaryQuery } from "~/lib/queries.ts";
import { pageTitle } from "~/lib/site.ts";
import { useStructure } from "~/lib/use-structure.ts";

export const Route = createFileRoute("/proof")({
	loader: ({ context }) =>
		prefetchInBrowser(context.queryClient, proofSummaryQuery()),
	head: () => ({ meta: [{ title: pageTitle("How sure we are") }] }),
	component: ProofPage,
});

type Column = ProofLevel | "notGraded";
const COLUMNS: Column[] = [...PROOF_LEVELS, "notGraded"];
const columnLabel = (column: Column) =>
	column === "notGraded" ? "Not graded" : column;

function ProofPage() {
	const query = useQuery(proofSummaryQuery());
	return (
		<PageFrame
			title="How sure we are"
			description="Each direct ancestor is graded by how sure we are that they are ours, by the Genealogical Proof Standard, the method professional genealogists use. Family trees online are treated as hints and records as evidence. Each person is graded on their own evidence, so the colors show where it thins out."
		>
			{query.isPending ? (
				<ProofShell />
			) : query.isError ? (
				<Card>
					<CardError retry={query.refetch} />
				</Card>
			) : query.data.byLine.length === 0 ? (
				<Card>
					<EmptyState icon={Scale} title="Nothing graded yet">
						No ancestors have a proof level yet.
					</EmptyState>
				</Card>
			) : (
				<div className="animate-fade-in gap-page flex flex-col">
					<Levels summary={query.data.byLine} />
					<div className="gap-page grid items-start xl:grid-cols-2">
						<GenerationCard summary={query.data.byGeneration} />
						<LinesCard summary={query.data.byLine} />
					</div>
				</div>
			)}
			<EvidenceCard />
		</PageFrame>
	);
}

/** The four levels with how many people each holds: what the colors mean, and the way to those people. */
function Levels({ summary }: { summary: ProofSummary["byLine"] }) {
	const all = sumOf(summary.map(({ counts }) => counts));
	return (
		<section className="flex flex-col gap-4">
			<p className="font-display m-0 text-2xl leading-snug">
				{total(all).toLocaleString("en-US")} direct ancestors,{" "}
				{Math.round((all.Proven / total(all)) * 100)}% of them proven
			</p>
			<ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
				{PROOF_LEVELS.map((level) => (
					<li key={level} className="flex">
						<Link
							to="/people"
							search={{ proof: level }}
							className="border-rule bg-surface text-ink shadow-raise hover:border-accent hover:shadow-float flex w-full flex-col gap-1 rounded-xl border p-4 no-underline transition-[border-color,box-shadow]"
						>
							<span
								aria-hidden="true"
								className="mb-2 h-2 w-12 rounded-full"
								style={{ background: proofFill(level) }}
							/>
							<span className="font-display flex items-baseline justify-between gap-2 text-xl font-semibold">
								{level}
								<span className="tabular-nums">
									{all[level].toLocaleString("en-US")}
								</span>
							</span>
							<span className="text-muted text-sm">{PROOF_MEANING[level]}</span>
						</Link>
					</li>
				))}
			</ul>
		</section>
	);
}

function EvidenceCard() {
	return (
		<Card className="flex flex-col gap-3">
			<CardTitle>What counts as evidence</CardTitle>
			<ul className="marker:text-muted m-0 grid list-disc gap-x-10 gap-y-2 pl-5 lg:grid-cols-2">
				<li>
					Online family trees, ours included, are hints. Many trees agreeing
					usually means one tree copied many times.
				</li>
				<li>
					A record made at the time by someone who was there, such as a will, a
					census page or a church register, outweighs a later index or a
					published family history.
				</li>
				<li>
					Two records made by different people that agree count for more than
					many copies of one.
				</li>
				<li>
					A link is only taken out when the evidence contradicts it, not because
					nothing has been found yet.
				</li>
			</ul>
			<p className="text-muted m-0 max-w-[80ch]">
				Each source on a person's page is labelled by kind, from strongest:{" "}
				{[...CONFIDENCE_LABELS]
					.reverse()
					.map((label) => label.toLowerCase())
					.join(", ")}
				.
			</p>
		</Card>
	);
}

/** Generation 1 is each line's first couple; a family that starts below the lines (a parent's two sets of parents) comes before. */
function generationLabel(generation: number) {
	if (generation < 0) return "First parents";
	if (generation === 0) return "Generation 1";
	return `Generation ${generation + 1}`;
}

function GenerationCard({
	summary,
}: {
	summary: ProofSummary["byGeneration"];
}) {
	return (
		<Card className="flex flex-col gap-3">
			<CardTitle>Where the evidence thins out</CardTitle>
			<p className="text-muted m-0">
				One row for each generation going back. Select part of a bar to see who
				it is.
			</p>
			<ul className="m-0 flex list-none flex-col gap-1.5 p-0">
				{summary.map(({ generation, counts }) => (
					<ProofRow
						key={generation}
						label={generationLabel(generation)}
						counts={counts}
						search={{ generation }}
					/>
				))}
			</ul>
		</Card>
	);
}

function LinesCard({ summary }: { summary: ProofSummary["byLine"] }) {
	const structure = useStructure();
	const familyOf = (line: string) => lineInfo(structure, line)?.family ?? "";
	const families = [...new Set(summary.map((row) => familyOf(row.line)))];
	return (
		<Card className="flex flex-col gap-3">
			<CardTitle>Line by line</CardTitle>
			{families.map((family) => (
				<section key={family} className="flex flex-col gap-1.5">
					<h3 className="text-muted m-0 text-sm font-semibold">
						{structure.families.find((f) => f.id === family)?.name ?? family}{" "}
						family
					</h3>
					<ul className="m-0 flex list-none flex-col gap-1.5 p-0">
						{summary
							.filter((row) => familyOf(row.line) === family)
							.map((row) => (
								<ProofRow
									key={row.line}
									label={lineName(structure, row.line)}
									counts={row.counts}
									search={{ lines: row.line }}
								/>
							))}
					</ul>
				</section>
			))}
		</Card>
	);
}

function total(counts: ProofCounts) {
	return COLUMNS.reduce((sum, column) => sum + counts[column], 0);
}

function sumOf(all: ProofCounts[]): ProofCounts {
	const sum = {
		Proven: 0,
		Probable: 0,
		Possible: 0,
		Unproven: 0,
		notGraded: 0,
	};
	for (const counts of all)
		for (const column of COLUMNS) sum[column] += counts[column];
	return sum;
}

/** The share of a bar a part needs before its number fits inside. */
const NUMBER_FITS = 0.09;

/** One bar split by level, each part a way to the people in it. */
function ProofRow({
	label,
	counts,
	search,
}: {
	label: string;
	counts: ProofCounts;
	search: { generation?: number; lines?: string };
}) {
	const sum = total(counts);
	if (sum === 0) return null;
	return (
		<li className="grid grid-cols-[7rem_minmax(0,1fr)_2.25rem] items-center gap-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_2.25rem]">
			<span>{label}</span>
			<span className="flex h-7 gap-0.5 pointer-coarse:h-9">
				{COLUMNS.filter((column) => counts[column] > 0).map((column) => {
					const level = column === "notGraded" ? null : column;
					const name = `${columnLabel(column)}: ${counts[column]} of ${sum}`;
					const className =
						"flex h-full min-w-1.5 items-center justify-center overflow-hidden rounded-sm text-xs tabular-nums no-underline first:rounded-l-md last:rounded-r-md";
					const style = {
						width: `${(counts[column] / sum) * 100}%`,
						background: proofFill(level),
						color: proofText(level),
						boxShadow: level ? undefined : "inset 0 0 0 1px var(--rule-strong)",
					};
					const number =
						counts[column] / sum >= NUMBER_FITS ? counts[column] : "";
					return level ? (
						<Link
							key={column}
							to="/people"
							search={{ ...search, proof: level }}
							title={name}
							aria-label={`${label}, ${name}`}
							className={`${className} transition-opacity hover:opacity-80`}
							style={style}
						>
							{number}
						</Link>
					) : (
						<span key={column} title={name} className={className} style={style}>
							{number}
						</span>
					);
				})}
			</span>
			<span className="text-muted text-right tabular-nums">{sum}</span>
		</li>
	);
}

function ProofShell() {
	return (
		<div
			role="status"
			aria-busy="true"
			aria-label="Loading"
			className="gap-page flex flex-col"
		>
			<ShellBar className="h-8 w-96 max-w-full" />
			<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
				{PROOF_LEVELS.map((level) => (
					<ShellBar key={level} className="h-36 rounded-xl" />
				))}
			</div>
			<div className="gap-page grid xl:grid-cols-2">
				<ShellBar className="h-96 rounded-xl" />
				<ShellBar className="h-96 rounded-xl" />
			</div>
		</div>
	);
}
