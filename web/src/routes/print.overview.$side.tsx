import { createFileRoute, notFound } from "@tanstack/react-router";
import { Fragment } from "react";
import { Flag } from "~/components/person-marks.tsx";
import {
	MinisterMark,
	OriginMark,
	PrintKey,
	PrintStyles,
	proofOutline,
	shortPlace,
	years,
} from "~/components/print-sheet.tsx";
import type { OverviewNode, PersonSummary } from "~/lib/family.ts";
import { fetchPrintOverview } from "~/lib/print.functions.ts";
import type { PrintLine, PrintOverview } from "~/lib/print.ts";
import { pageTitle } from "~/lib/site.ts";

const SIDES = { father: 0, mother: 1 } as const;

export const Route = createFileRoute("/print/overview/$side")({
	loader: async ({ params }) => {
		const side = SIDES[params.side as keyof typeof SIDES];
		if (side === undefined) throw notFound();
		const data = await fetchPrintOverview({ data: { side } });
		if (!data) throw notFound();
		return data;
	},
	head: () => ({
		meta: [
			{ title: pageTitle("Overview", "Print") },
			{ name: "robots", content: "noindex" },
		],
	}),
	component: OverviewSheet,
});

// Sheet geometry in CSS pixels (96 to the inch), letter landscape.
const SHEET = { w: 1056, h: 816 };
const TOP = 118;
const BOTTOM = 742;
const COLS = [
	{ x: 40, w: 160 },
	{ x: 222, w: 170 },
	{ x: 414, w: 186 },
	{ x: 624, w: 392 },
];

interface Leaf {
	line: PrintLine | null;
	step: boolean;
}

interface Placed {
	node: OverviewNode;
	y: number;
	leaves: { leaf: Leaf; y: number }[];
}

function OverviewSheet() {
	const data = Route.useLoaderData() as PrintOverview;
	const lineById = new Map(data.lines.map((line) => [line.line, line]));
	// Each grandparent's lines (their parents' and any step-parent's), top to bottom.
	const groups = data.parent.parents.map((grandparent) => {
		const key = grandparent.person?.key ?? "";
		const leaves: Leaf[] = [
			...grandparent.lines.map((id) => ({
				line: lineById.get(id) ?? null,
				step: false,
			})),
			...(data.stepLines[key] ?? []).map((id) => ({
				line: lineById.get(id) ?? null,
				step: true,
			})),
		];
		return {
			grandparent,
			leaves: leaves.length ? leaves : [{ line: null, step: false }],
		};
	});
	const count = groups.reduce((sum, group) => sum + group.leaves.length, 0);
	const row = (BOTTOM - TOP) / count;
	let cursor = TOP;
	const placed: Placed[] = groups.map(({ grandparent, leaves }) => {
		const ys = leaves.map((leaf) => {
			const y = cursor + row / 2;
			cursor += row;
			return { leaf, y };
		});
		const y = (ys[0].y + ys[ys.length - 1].y) / 2;
		return { node: grandparent, y, leaves: ys };
	});
	const parentY = (placed[0].y + placed[placed.length - 1].y) / 2;
	const homeY = parentY;
	const tags = new Set(placed.map((p) => p.node.tag).filter(Boolean));

	const elbows: {
		from: [number, number];
		to: [number, number];
		dashed: boolean;
	}[] = [];
	const colRight = (i: number) => COLS[i].x + COLS[i].w;
	elbows.push({
		from: [colRight(0), homeY],
		to: [COLS[1].x, parentY],
		dashed: false,
	});
	for (const p of placed) {
		elbows.push({
			from: [colRight(1), parentY],
			to: [COLS[2].x, p.y],
			dashed: false,
		});
		for (const leaf of p.leaves)
			elbows.push({
				from: [colRight(2), p.y],
				to: [COLS[3].x, leaf.y],
				dashed: leaf.leaf.step,
			});
	}

	return (
		<>
			<PrintStyles orientation="landscape" />
			<div className="sheet">
				<header className="absolute top-[36px] right-[40px] left-[40px]">
					<h1
						className="m-0 font-bold text-[26px] leading-tight"
						style={{ fontFamily: "Georgia, serif" }}
					>
						{data.parent.person?.name ?? "Our family"}: the lines
					</h1>
					<p className="m-0 mt-1 text-[13px]">
						From {data.home.shortName} up to the first ancestor of each line.
						Each line goes on in the ancestor charts named beside it, back to
						the people who came to America.
						{tags.size > 1
							? " Both families are shown: the family that adopted and raised, and the birth family."
							: ""}
					</p>
				</header>

				<svg
					className="absolute inset-0"
					width={SHEET.w}
					height={SHEET.h}
					aria-hidden="true"
				>
					{elbows.map(({ from, to, dashed }) => {
						const mid = from[0] + (to[0] - from[0]) / 2;
						return (
							<path
								key={`${from.join()}-${to.join()}`}
								d={`M${from[0]},${from[1]}H${mid}V${to[1]}H${to[0]}`}
								fill="none"
								stroke="#000"
								strokeWidth={1}
								strokeDasharray={dashed ? "4 3" : undefined}
							/>
						);
					})}
				</svg>

				<PersonBox person={data.home} x={COLS[0].x} w={COLS[0].w} y={homeY} />
				{data.parent.person ? (
					<PersonBox
						person={data.parent.person}
						x={COLS[1].x}
						w={COLS[1].w}
						y={parentY}
					/>
				) : null}
				{placed.map((p) => (
					<Fragment key={p.node.person?.key ?? p.y}>
						{p.node.person ? (
							<PersonBox
								person={p.node.person}
								x={COLS[2].x}
								w={COLS[2].w}
								y={p.y}
								caption={
									p.node.tag === "Adoptive"
										? "Adoptive parent"
										: p.node.tag === "Birth"
											? "Birth parent"
											: ""
								}
							/>
						) : null}
						{p.leaves.map(({ leaf, y }) =>
							leaf.line ? (
								<LineCard
									key={leaf.line.line}
									line={leaf.line}
									step={leaf.step ? (p.node.person?.shortName ?? "") : ""}
									y={y}
									h={row}
								/>
							) : null,
						)}
					</Fragment>
				))}

				<footer className="absolute right-[40px] bottom-[22px] left-[40px] flex items-end justify-between gap-6 border-black border-t pt-[6px]">
					<PrintKey />
					<span className="shrink-0 text-[10px]">
						From the family tree as of {data.builtAt}
					</span>
				</footer>
			</div>
		</>
	);
}

function PersonBox({
	person,
	x,
	w,
	y,
	caption = "",
}: {
	person: PersonSummary;
	x: number;
	w: number;
	y: number;
	caption?: string;
}) {
	const place = shortPlace(person.birthPlace);
	return (
		<div
			className="absolute flex -translate-y-1/2 flex-col border border-black bg-white px-[7px] py-[5px] text-[12.5px] leading-[1.25]"
			style={{
				left: x,
				top: y,
				width: w,
				...proofOutline(person.ancestorProof),
			}}
		>
			{caption ? (
				<span className="text-[9.5px] uppercase tracking-wide">{caption}</span>
			) : null}
			<span
				className={
					person.ancestorProof === "Unproven"
						? "font-bold text-[14px] italic"
						: "font-bold text-[14px]"
				}
			>
				{person.name}
			</span>
			<span>{years(person.born, person.died)}</span>
			{place ? <span>b. {place}</span> : null}
			{person.markers.clergy ? <MinisterMark words /> : null}
		</div>
	);
}

function LineCard({
	line,
	step,
	y,
	h,
}: {
	line: PrintLine;
	/** The grandparent's name when this line joins by a step-parent. */
	step: string;
	y: number;
	h: number;
}) {
	const { root } = line;
	const charts =
		line.firstChart === line.lastChart
			? `chart ${line.firstChart}`
			: `charts ${line.firstChart}–${line.lastChart}`;
	return (
		<div
			className="absolute flex -translate-y-1/2 flex-col justify-center gap-[2px] border border-black bg-white px-[8px] py-[5px] text-[12.5px] leading-[1.25]"
			style={{
				left: COLS[3].x,
				top: y,
				width: COLS[3].w,
				maxHeight: h - 8,
				...proofOutline(root.ancestorProof),
			}}
		>
			<div className="flex flex-wrap items-baseline justify-between gap-x-3">
				<span className="whitespace-nowrap">
					<span className="font-bold text-[14px]">{root.name}</span>{" "}
					<span>{years(root.born, root.died)}</span>
				</span>
				<span className="shrink-0 font-bold text-[13.5px]">
					{line.name} line · {charts}
				</span>
			</div>
			{step ? (
				<span className="italic">
					By marriage: {step}'s {root.sex === "M" ? "stepfather" : "stepmother"}
				</span>
			) : null}
			<span>
				{line.ancestors} ancestors over {line.depth + 1} generations ·{" "}
				{line.immigrants === 0
					? "no immigrant found yet"
					: `${line.immigrants} immigrant${line.immigrants === 1 ? "" : "s"}${
							line.earliestArrival
								? `, the first here by ${line.earliestArrival}`
								: ""
						}`}
			</span>
			{line.countries.length ? (
				<span className="flex flex-wrap gap-x-3 gap-y-[2px]">
					{line.countries.map(({ country, count }) => (
						<span
							key={country || "unknown"}
							className="inline-flex items-center gap-[3px]"
						>
							<Flag
								country={country}
								aria-hidden="true"
								className="h-[8px] w-[12px] outline outline-[0.5px] outline-black"
							/>
							{country || "Not known"} {count}
						</span>
					))}
				</span>
			) : null}
			{root.immigrant ? <OriginMark markers={root.markers} /> : null}
		</div>
	);
}
