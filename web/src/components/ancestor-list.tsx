import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { createContext, useContext, useEffect, useState } from "react";
import { useChartLook } from "~/components/chart-look.tsx";
import { EndFlag } from "~/components/person-marks.tsx";
import { Tip } from "~/components/ui/tip.tsx";
import { lifespan } from "~/lib/dates.ts";
import type { ChartSlot, PersonSummary } from "~/lib/family.ts";
import { proofFill } from "~/lib/proof.ts";
import { cn } from "~/lib/utils.ts";

/** "default" opens the first few generations; the others open or close all. */
export type AncestorOpenMode = "default" | "all" | "none";

/** Generations below the first person that start open. */
const OPEN_BY_DEFAULT = 3;

export const AncestorListContext = createContext<{
	query: string;
	mode: AncestorOpenMode;
}>({ query: "", mode: "default" });

/** One person in the outline, with their father and mother below. */
interface AncestorNode {
	slot: Extract<ChartSlot, { kind: "person" }>;
	/** Only the parents found; a missing parent gets no row. */
	parents: AncestorNode[];
	/** Everyone above this person, for the filters. */
	above: PersonSummary[];
	/** Lower-case names of this person and everyone above them, for search. */
	names: string;
}

/** Turns a branch's ahnen-numbered slots into a tree from its first person. */
export function ancestorTree(slots: ChartSlot[]): AncestorNode | null {
	const byAhnen = new Map(slots.map((slot) => [slot.ahnen, slot]));
	const build = (ahnen: number): AncestorNode | null => {
		const slot = byAhnen.get(ahnen);
		if (slot?.kind !== "person") return null;
		const parents = [build(ahnen * 2), build(ahnen * 2 + 1)].filter(
			(node): node is AncestorNode => node !== null,
		);
		const own = slot.person.name.toLowerCase();
		return {
			slot,
			parents,
			above: parents.flatMap((parent) => [parent.slot.person, ...parent.above]),
			names: [own, ...parents.map((parent) => parent.names)]
				.filter(Boolean)
				.join("\n"),
		};
	};
	return build(1);
}

export function AncestorTreeList({ node }: { node: AncestorNode }) {
	return (
		<ul className="m-0 list-none p-0">
			<AncestorRow node={node} depth={0} />
		</ul>
	);
}

function startsOpen(depth: number, mode: AncestorOpenMode) {
	if (mode === "all") return true;
	if (mode === "none") return false;
	return depth < OPEN_BY_DEFAULT;
}

function AncestorRow({ node, depth }: { node: AncestorNode; depth: number }) {
	const { query, mode } = useContext(AncestorListContext);
	const [open, setOpen] = useState(() => startsOpen(depth, mode));
	const hasParents = node.parents.length > 0;
	const { stands, faded } = useChartLook();
	const matchAbove =
		(query.length >= 2 &&
			node.parents.some((parent) => parent.names.includes(query))) ||
		(stands !== null && node.above.some(stands));
	// A search or a filter opens every branch with a match in it; closing one afterwards still works.
	useEffect(() => {
		if (matchAbove && mode !== "none") setOpen(true);
	}, [matchAbove, mode]);
	const name = node.slot.person.name;

	return (
		<li
			className={cn(
				"relative",
				depth > 0 &&
					"before:border-rule-strong after:border-rule-strong before:absolute before:top-0 before:bottom-0 before:-left-4 before:border-l after:absolute after:top-4 after:-left-4 after:w-3 after:border-t last:before:bottom-auto last:before:h-4",
			)}
		>
			<div className="flex items-start gap-x-2 py-0.5">
				{hasParents ? (
					<button
						type="button"
						onClick={() => setOpen(!open)}
						aria-expanded={open}
						aria-label={`${open ? "Hide" : "Show"} ${name}'s parents`}
						className="text-muted hover:bg-wash hover:text-ink -ml-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded"
					>
						{open ? (
							<ChevronDown aria-hidden="true" className="size-4" />
						) : (
							<ChevronRight aria-hidden="true" className="size-4" />
						)}
					</button>
				) : (
					<span
						aria-hidden="true"
						className="-ml-1 inline-block size-6 shrink-0"
					/>
				)}
				<div
					className={cn(
						"flex min-h-6 min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 transition-opacity",
						faded(node.slot.person) && "opacity-40",
					)}
				>
					<PersonRow person={node.slot.person} />
				</div>
			</div>
			{hasParents && open ? (
				<ul className="m-0 list-none py-0 pr-0 pl-6 sm:pl-10">
					{node.parents.map((parent) => (
						<AncestorRow
							key={parent.slot.ahnen}
							node={parent}
							depth={depth + 1}
						/>
					))}
				</ul>
			) : null}
		</li>
	);
}

function PersonRow({ person }: { person: PersonSummary }) {
	const { query } = useContext(AncestorListContext);
	const hit = query.length >= 2 && person.name.toLowerCase().includes(query);
	const life = lifespan(person.born, person.died);
	const { endFlag } = person.markers;
	const proof = person.ancestorProof
		? `${person.ancestorProof} ancestor`
		: "Not graded";
	return (
		<>
			<span
				className={cn(
					"relative inline-flex items-center gap-1.5 overflow-hidden rounded-md border border-transparent px-2 py-0.5",
					hit &&
						"border-accent bg-[color-mix(in_srgb,var(--accent)_18%,transparent)]",
				)}
			>
				<Tip text={proof}>
					<span
						className="border-rule-strong inline-block size-3 shrink-0 rounded-sm border"
						style={{ background: proofFill(person.ancestorProof) }}
					/>
					<span className="sr-only">{proof}:</span>
				</Tip>
				{person.hasPage ? (
					<Link
						to="/people/$personKey"
						params={{ personKey: person.key }}
						className="font-display text-ink hover:text-accent text-[1.05rem] no-underline hover:underline hover:underline-offset-2"
					>
						{person.name}
					</Link>
				) : (
					<span className="font-display">{person.name}</span>
				)}
			</span>
			{life ? (
				<span className="text-muted text-sm tabular-nums">{life}</span>
			) : null}
			{person.birthPlace ? (
				<span className="text-muted text-sm">b. {person.birthPlace}</span>
			) : null}
			{endFlag ? (
				<span className="bg-wash inline-flex items-center gap-1 rounded-full px-2 py-px text-xs">
					<EndFlag endFlag={endFlag} className="h-2.5 w-[15px] shrink-0" />
					{endFlag.label}
				</span>
			) : null}
		</>
	);
}
