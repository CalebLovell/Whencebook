import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";
import {
	MinisterMark,
	OriginMark,
	PrintKey,
	PrintStyles,
	proofOutline,
	shortPlace,
	years,
} from "~/components/print-sheet.tsx";
import type { PersonSummary } from "~/lib/family.ts";
import { fetchPrintChart } from "~/lib/print.functions.ts";
import {
	CHART_GENERATIONS,
	type ChartBox,
	type PrintChart,
} from "~/lib/print.ts";
import { pageTitle } from "~/lib/site.ts";

export const Route = createFileRoute("/print/chart/$number")({
	loader: async ({ params }) => {
		const number = z.coerce.number().int().min(1).safeParse(params.number);
		if (!number.success) throw notFound();
		const data = await fetchPrintChart({ data: { number: number.data } });
		if (!data) throw notFound();
		return data;
	},
	head: () => ({
		meta: [
			{ title: pageTitle("Chart", "Print") },
			{ name: "robots", content: "noindex" },
		],
	}),
	component: ChartSheet,
});

// Sheet geometry in CSS pixels (96 to the inch), letter landscape.
const SHEET = { w: 1056, h: 816 };
const LEFT = 40;
const TOP = 118;
const BOTTOM = 738;
/** Room after the last column for "▸ 12", the chart a person goes on to. */
const MORE = 36;
const GAP = 18;
const COL = (SHEET.w - LEFT * 2 - MORE) / CHART_GENERATIONS;
const BOX = COL - GAP;

function depthOf(slot: number) {
	return Math.floor(Math.log2(slot));
}

function place(slot: number) {
	const depth = depthOf(slot);
	const across = 2 ** depth;
	const row = (BOTTOM - TOP) / across;
	return {
		depth,
		x: LEFT + depth * COL,
		y: TOP + (slot - across + 0.5) * row,
		room: row,
	};
}

function ChartSheet() {
	const data = Route.useLoaderData() as PrintChart;
	const bySlot = new Map(data.boxes.map((box) => [box.slot, box]));
	const links = data.boxes
		.filter((box) => box.slot > 1)
		.map((box) => {
			const child = place(Math.floor(box.slot / 2));
			const parent = place(box.slot);
			const from = [child.x + BOX, child.y];
			const mid = child.x + BOX + GAP / 2;
			return {
				key: box.slot,
				d: `M${from[0]},${from[1]}H${mid}V${parent.y}H${parent.x}`,
				unknown: box.kind === "unknown",
			};
		});
	const generations =
		Math.max(...data.boxes.map((box) => depthOf(box.slot))) + 1;
	const root = bySlot.get(1);

	return (
		<>
			<PrintStyles orientation="landscape" />
			<div className="sheet">
				<header className="absolute top-[30px] right-[40px] left-[40px] flex items-end justify-between gap-6">
					<h1
						className="m-0 text-[26px] leading-tight font-bold"
						style={{ fontFamily: "Georgia, serif" }}
					>
						Chart {data.number}
						<span className="text-[20px] font-normal">
							{" "}
							· {data.lineName} line
						</span>
					</h1>
					<p className="m-0 text-right text-[13px] leading-snug">
						{data.from ? (
							<>
								Goes on from <b>chart {data.from.number}</b>
								{root?.kind === "person"
									? `, where ${root.person.name} is a parent of ${data.from.childName}`
									: ""}
							</>
						) : (
							<>The {data.lineName} line from its first ancestor</>
						)}
					</p>
				</header>
				<div className="absolute top-[94px] right-[40px] left-[40px] text-[11px] tracking-wide uppercase">
					{Array.from(
						{ length: generations },
						(_, depth) => data.firstGeneration + depth,
					).map((generation) => (
						<span
							key={generation}
							className="absolute"
							style={{ left: (generation - data.firstGeneration) * COL }}
						>
							Generation {generation}
						</span>
					))}
				</div>

				<svg
					className="absolute inset-0"
					width={SHEET.w}
					height={SHEET.h}
					aria-hidden="true"
				>
					{links.map((link) => (
						<path
							key={link.key}
							d={link.d}
							fill="none"
							stroke={link.unknown ? "#888" : "#000"}
							strokeWidth={1}
							strokeDasharray={link.unknown ? "2 3" : undefined}
						/>
					))}
				</svg>

				{data.boxes.map((box) => (
					<Box key={box.slot} box={box} />
				))}

				<footer className="absolute right-[40px] bottom-[22px] left-[40px] flex items-end justify-between gap-6 border-t border-black pt-[6px]">
					<PrintKey>
						<span>
							<b>▸ 12</b>: their parents go on in chart 12
						</span>
					</PrintKey>
					<span className="shrink-0 text-right text-[11px]">
						Chart {data.number} of {data.total}
						<br />
						Family tree as of {data.builtAt}
					</span>
				</footer>
			</div>
		</>
	);
}

function Box({ box }: { box: ChartBox }) {
	const { depth, x, y, room } = place(box.slot);
	if (box.kind === "unknown") {
		return (
			<span
				className="absolute -translate-y-1/2 text-[11px] text-[#666] italic"
				style={{ left: x + 4, top: y }}
			>
				not found yet
			</span>
		);
	}
	const last = depth === CHART_GENERATIONS - 1;
	return (
		<>
			<div
				className="absolute flex -translate-y-1/2 flex-col overflow-hidden border border-black bg-white px-[6px] py-[3px] leading-[1.2]"
				style={{
					left: x,
					top: y,
					width: BOX,
					maxHeight: room - 3,
					fontSize: last ? 11.5 : 12,
					...proofOutline(box.person.ancestorProof),
				}}
			>
				<Details person={box.person} compact={last} roomy={room > 70} />
			</div>
			{box.continues ? (
				<span
					className="absolute -translate-y-1/2 text-[13px] font-bold"
					style={{ left: x + BOX + 5, top: y }}
				>
					▸ {box.continues}
				</span>
			) : null}
		</>
	);
}

function Details({
	person,
	compact,
	roomy,
}: {
	person: PersonSummary;
	compact: boolean;
	roomy: boolean;
}) {
	const born = shortPlace(person.birthPlace);
	const died = shortPlace(person.deathPlace);
	const life = years(person.born, person.died);
	return (
		<>
			<span
				className={
					person.ancestorProof === "Unproven"
						? "text-[13px] font-bold italic"
						: "text-[13px] font-bold"
				}
				style={compact ? { fontSize: 12.5 } : undefined}
			>
				{person.name}
			</span>
			{compact ? (
				<span className="flex items-center gap-x-[5px] whitespace-nowrap">
					{life ? <span>{life}</span> : null}
					{person.immigrant ? (
						<OriginMark
							markers={{
								...person.markers,
								origin: person.markers.origin && {
									...person.markers.origin,
									arrived: null,
								},
							}}
						/>
					) : null}
					{person.markers.clergy ? <MinisterMark words={false} /> : null}
				</span>
			) : (
				<>
					{life ? <span>{life}</span> : null}
					{born ? <span className="truncate">b. {born}</span> : null}
					{roomy && died && died !== born ? (
						<span className="truncate">d. {died}</span>
					) : null}
					{person.immigrant ? <OriginMark markers={person.markers} /> : null}
					{person.markers.clergy ? <MinisterMark words /> : null}
				</>
			)}
		</>
	);
}
