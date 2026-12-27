import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { createContext, useContext, useEffect, useState } from "react";
import type {
	DescendantBranch,
	DescendantNode,
	DescendantPerson,
	DescendantUnion,
} from "~/lib/descendants.ts";
import { cn } from "~/lib/utils.ts";

/** "default" opens the first level and the direct line; the others open or close all. */
export type OpenMode = "default" | "all" | "none";

/** The search text and how branches start, shared by every node in the list. */
export const TreeContext = createContext<{ query: string; mode: OpenMode }>({
	query: "",
	mode: "default",
});

export function DescendantLegend() {
	return (
		<ul className="m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-1 p-0 text-muted text-xs">
			<li className="flex items-center gap-1.5">
				<LivingDot /> Living (no death recorded)
			</li>
			<li className="flex items-center gap-1.5">
				<span aria-hidden="true">†</span> Deceased
			</li>
			<li className="flex items-center gap-1.5">
				<span
					aria-hidden="true"
					className="inline-block h-3 w-5 rounded border border-rule-strong bg-wash"
				/>
				Our direct line
			</li>
		</ul>
	);
}

function LivingDot() {
	return (
		<span
			aria-hidden="true"
			className="inline-block size-2 shrink-0 rounded-full bg-immigrant"
		/>
	);
}

export function BranchTree({ branch }: { branch: DescendantBranch }) {
	return (
		<section className="overflow-x-auto border-rule border-t pt-3">
			<h3 className="m-0 font-display font-semibold text-base">
				{branch.label}
			</h3>
			<p className="m-0 mb-1 text-muted text-xs">{branch.subtitle}</p>
			<ul className="m-0 list-none p-0">
				{branch.roots.map((node) => (
					<TreeNode key={node.person.id} node={node} depth={0} />
				))}
			</ul>
		</section>
	);
}

function startsOpen(node: DescendantNode, depth: number, mode: OpenMode) {
	if (mode === "all") return true;
	if (mode === "none") return false;
	return depth === 0 || node.person.onPath;
}

function TreeNode({ node, depth }: { node: DescendantNode; depth: number }) {
	const { query, mode } = useContext(TreeContext);
	const [open, setOpen] = useState(() => startsOpen(node, depth, mode));
	const hasChildren = node.unions.some((union) => union.children.length > 0);
	const matchBelow =
		query.length >= 2 && hasChildren && node.names.includes(query);
	// A search opens every branch with a match in it; closing one afterwards still works.
	useEffect(() => {
		if (matchBelow && mode !== "none") setOpen(true);
	}, [matchBelow, mode]);
	const several = node.unions.filter((u) => u.children.length > 0).length > 1;

	return (
		<li
			className={cn(
				"relative",
				depth > 0 &&
					"before:absolute before:top-0 before:bottom-0 before:-left-4 before:border-rule-strong before:border-l after:absolute after:top-4 after:-left-4 after:w-3 after:border-rule-strong after:border-t last:before:bottom-auto last:before:h-4",
			)}
		>
			<div className="flex items-start gap-x-2 py-0.5">
				{hasChildren ? (
					<button
						type="button"
						onClick={() => setOpen(!open)}
						aria-expanded={open}
						aria-label={`${open ? "Hide" : "Show"} ${node.person.name}'s children`}
						className="mt-0.5 -ml-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted hover:bg-wash hover:text-ink"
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
				<div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
					<PersonTag
						person={node.person}
						badge={node.adopted ? "adopted" : ""}
					/>
					{node.unions.map((union, index) =>
						union.spouse ? (
							<SpouseTag
								// biome-ignore lint/suspicious/noArrayIndexKey: unions keep their order
								key={index}
								union={union}
							/>
						) : null,
					)}
					{node.repeat ? (
						<span className="text-muted text-xs italic">shown above</span>
					) : null}
					{node.childrenNote ? (
						<span className="text-muted text-xs italic">
							{node.childrenNote}
						</span>
					) : null}
				</div>
			</div>
			{hasChildren && open ? (
				<ul className="m-0 list-none py-0 pr-0 pl-6 sm:pl-10">
					{node.unions.map((union, index) =>
						union.children.length === 0 ? null : several && union.spouse ? (
							// biome-ignore lint/suspicious/noArrayIndexKey: unions keep their order
							<li key={index}>
								<span className="block py-0.5 text-muted text-xs italic">
									with {union.spouse.name}
								</span>
								<ul className="m-0 list-none p-0">
									{union.children.map((child) => (
										<TreeNode
											key={child.person.id}
											node={child}
											depth={depth + 1}
										/>
									))}
								</ul>
							</li>
						) : (
							union.children.map((child) => (
								<TreeNode
									key={child.person.id}
									node={child}
									depth={depth + 1}
								/>
							))
						),
					)}
				</ul>
			) : null}
		</li>
	);
}

function SpouseTag({ union }: { union: DescendantUnion }) {
	if (!union.spouse) return null;
	return (
		<span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5">
			<span className="whitespace-nowrap text-muted text-xs">
				m.{union.marriage ? ` ${union.marriage}` : ""}
			</span>
			<PersonTag person={union.spouse} badge="" />
		</span>
	);
}

function PersonTag({
	person,
	badge,
}: {
	person: DescendantPerson;
	badge: string;
}) {
	const { query } = useContext(TreeContext);
	const hit = query.length >= 2 && person.name.toLowerCase().includes(query);
	const details = [
		person.born ? `Born ${person.born}` : "",
		person.died ? `Died ${person.died}`.replace("Died Buried", "Buried") : "",
	]
		.filter(Boolean)
		.join("\n");
	return (
		<span
			title={details || undefined}
			className={cn(
				"relative inline-flex max-w-full items-baseline gap-1.5 overflow-hidden rounded-md border border-transparent px-2 py-0.5",
				person.onPath && "border-rule-strong bg-wash",
				person.isHome && "border-accent ring-1 ring-accent",
				hit &&
					"border-accent bg-[color-mix(in_srgb,var(--accent)_18%,transparent)]",
			)}
		>
			{person.living ? (
				<span className="self-center">
					<LivingDot />
				</span>
			) : (
				<span aria-hidden="true" className="text-muted text-xs">
					†
				</span>
			)}
			<span className="sr-only">{person.living ? "Living:" : "Deceased:"}</span>
			{person.href ? (
				<Link
					to="/people/$personKey"
					params={{ personKey: person.href }}
					className="font-display text-[1.05rem] text-ink no-underline hover:text-accent hover:underline hover:underline-offset-2"
				>
					{person.name}
				</Link>
			) : (
				<span
					className={cn(
						"font-display",
						!person.living && "text-muted",
						person.isHome && "font-semibold",
					)}
				>
					{person.name}
				</span>
			)}
			{person.years ? (
				<span className="whitespace-nowrap text-muted text-xs tabular-nums">
					{person.years}
				</span>
			) : null}
			{badge ? (
				<span className="rounded-full border border-rule-strong px-1.5 text-muted text-xs">
					{badge}
				</span>
			) : null}
		</span>
	);
}
