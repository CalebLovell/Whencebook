import { createFileRoute, notFound } from "@tanstack/react-router";
import { Church, Flag as FlagIcon } from "lucide-react";
import {
	MinisterMark,
	OriginMark,
	PrintStyles,
} from "~/components/print-sheet.tsx";
import type { DescendantNode, DescendantPerson } from "~/lib/descendants.ts";
import { personKeySchema } from "~/lib/person-key.ts";
import { fetchPrintFamily } from "~/lib/print.functions.ts";
import type { PrintFamily } from "~/lib/print.ts";
import { pageTitle } from "~/lib/site.ts";

export const Route = createFileRoute("/print/family/$key")({
	loader: async ({ params }) => {
		if (!personKeySchema.safeParse(params.key).success) throw notFound();
		const data = await fetchPrintFamily({ data: { key: params.key } });
		if (!data) throw notFound();
		return data;
	},
	head: () => ({
		meta: [
			{ title: pageTitle("Family", "Print") },
			{ name: "robots", content: "noindex" },
		],
	}),
	component: FamilySheet,
});

function FamilySheet() {
	const data = Route.useLoaderData() as PrintFamily;
	const [root] = data.group.branches.flatMap((branch) => branch.roots);
	if (!root) return null;
	return (
		<>
			<PrintStyles orientation="portrait" flow />
			<div className="flow text-[13px] leading-[1.3]">
				<header className="mb-3 border-b border-black pb-2">
					<h1
						className="m-0 text-[24px] leading-tight font-bold"
						style={{ fontFamily: "Georgia, serif" }}
					>
						The family of {root.person.name}
					</h1>
					<p className="m-0 mt-1">
						Everyone we know of who descends from them, living and dead, with
						their husbands and wives. Each step in is the next generation; the
						number before a name says which generation it is. It isn't complete:
						please write in anyone missing.
					</p>
					<p className="m-0 mt-1 flex flex-wrap items-center gap-x-4 text-[11px]">
						<span className="inline-flex items-center gap-1">
							<FlagIcon className="size-[10px]" strokeWidth={2.4} />
							Immigrant: the flag of the country they left
						</span>
						<span className="inline-flex items-center gap-1">
							<Church className="size-[10px]" strokeWidth={2.4} />
							Minister
						</span>
						<span>m. married</span>
						<span>Family tree as of {data.builtAt}</span>
					</p>
				</header>
				<Branch node={root} generation={1} marks={data.marks} />
			</div>
		</>
	);
}

function Branch({
	node,
	generation,
	marks,
}: {
	node: DescendantNode;
	generation: number;
	marks: PrintFamily["marks"];
}) {
	const top = generation === 2;
	return (
		<div className={top ? "mt-3" : undefined}>
			<div className="flex break-inside-avoid items-baseline gap-[6px]">
				<span className="w-[14px] shrink-0 text-right text-[11px]">
					{generation}
				</span>
				<div className="min-w-0">
					<Person
						person={node.person}
						marks={marks}
						strong
						big={generation <= 2}
					/>
					{node.adopted ? <span className="italic"> (adopted)</span> : null}
					{node.repeat ? <span className="italic"> (shown above)</span> : null}
					{node.unions.map((union, index) =>
						union.spouse ? (
							<div
								key={union.spouse.id}
								className={node.unions.length > 1 ? "pl-3" : "pl-3"}
							>
								m.{node.unions.length > 1 ? ` (${index + 1})` : ""}{" "}
								<Person person={union.spouse} marks={marks} />
								{union.marriage ? (
									<span className="text-[11.5px]">
										{" "}
										· married {union.marriage}
									</span>
								) : null}
							</div>
						) : null,
					)}
					{node.childrenNote ? (
						<div className="pl-3 italic">{node.childrenNote}</div>
					) : null}
				</div>
			</div>
			{node.unions.some((union) => union.children.length > 0) ? (
				<div className="ml-[6px] border-l border-black pl-[14px]">
					{node.unions.flatMap((union, index) => [
						node.unions.length > 1 && union.children.length > 0 ? (
							<div
								key={`label-${union.spouse?.id ?? index}`}
								className="pt-[2px] text-[11.5px] italic"
							>
								With {union.spouse?.name ?? "an unknown spouse"}:
							</div>
						) : null,
						...union.children.map((child) => (
							<Branch
								key={child.person.id}
								node={child}
								generation={generation + 1}
								marks={marks}
							/>
						)),
					])}
				</div>
			) : null}
		</div>
	);
}

function Person({
	person,
	marks,
	strong = false,
	big = false,
}: {
	person: DescendantPerson;
	marks: PrintFamily["marks"];
	strong?: boolean;
	big?: boolean;
}) {
	const mark = marks[person.id];
	return (
		<span>
			<span
				className={strong ? "font-bold" : undefined}
				style={big ? { fontSize: 15 } : undefined}
			>
				{person.name}
			</span>
			{person.years ? <span> {person.years}</span> : null}
			{mark?.immigrant ? (
				<>
					{" "}
					<OriginMark markers={mark.markers} />
				</>
			) : null}
			{mark?.markers.clergy ? (
				<span className="ml-[6px] inline-flex gap-x-2 align-[-1px]">
					<MinisterMark words />
				</span>
			) : null}
		</span>
	);
}
