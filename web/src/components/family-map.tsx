import { Link } from "@tanstack/react-router";
import {
	type GeoPermissibleObjects,
	type GeoProjection,
	geoAlbers,
	geoBounds,
	geoContains,
	geoNaturalEarth1,
	geoPath,
} from "d3-geo";
import { select } from "d3-selection";
import "d3-transition";
import { type ZoomBehavior, zoom, zoomIdentity } from "d3-zoom";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import {
	BookKey,
	ChevronUp,
	Maximize,
	Minus,
	Pause,
	Play,
	Plus,
	X,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { MapData, MapPerson, MapPoint } from "~/lib/family.ts";
import type { MapSeries } from "~/lib/map-colors.ts";
import { type DrawnMap, inNorthAmerica } from "~/lib/map-data.ts";
import type { ProofLevel } from "~/lib/proof.ts";
import { cn } from "~/lib/utils.ts";

export const MAP_VIEWS = ["crossings", "migration", "graves", "lived"] as const;
export type MapView = (typeof MAP_VIEWS)[number];

// ---------------------------------------------------------------- base map

interface Atlas {
	land: FeatureCollection;
	countryBorders: GeoPermissibleObjects;
	stateBorders: GeoPermissibleObjects;
	countyBorders: GeoPermissibleObjects;
	counties: { feature: Feature; name: string; bounds: [number, number][] }[];
}

let atlasPromise: Promise<Atlas> | null = null;

function loadAtlas() {
	// The outlines come with the code (no map server): world-atlas and us-atlas.
	atlasPromise ??= Promise.all([
		import("world-atlas/countries-50m.json").then(
			(module) => module.default as unknown as Topology,
		),
		import("us-atlas/counties-10m.json").then(
			(module) => module.default as unknown as Topology,
		),
	]).then(([world, us]) => {
		const countries = world.objects.countries as GeometryCollection;
		const states = us.objects.states as GeometryCollection<{
			name: string;
		}>;
		const counties = us.objects.counties as GeometryCollection;
		const stateName = new Map(
			states.geometries.map((state) => [
				String(state.id),
				String((state.properties as { name?: string } | undefined)?.name ?? ""),
			]),
		);
		return {
			land: feature(world, countries) as FeatureCollection,
			countryBorders: mesh(world, countries, (a, b) => a !== b),
			stateBorders: mesh(us, states, (a, b) => a !== b),
			countyBorders: mesh(
				us,
				counties,
				(a, b) =>
					a !== b && String(a.id).slice(0, 2) === String(b.id).slice(0, 2),
			),
			counties: (feature(us, counties) as FeatureCollection).features.map(
				(county) => ({
					feature: county,
					name: `${county.properties?.name ?? ""} County, ${stateName.get(String(county.id).slice(0, 2)) ?? ""}`,
					bounds: geoBounds(county),
				}),
			),
		};
	});
	return atlasPromise;
}

function useAtlas() {
	const [atlas, setAtlas] = useState<Atlas | null>(null);
	useEffect(() => {
		let live = true;
		loadAtlas().then((loaded) => {
			if (live) setAtlas(loaded);
		});
		return () => {
			live = false;
		};
	}, []);
	return atlas;
}

function useSize() {
	const ref = useRef<HTMLDivElement>(null);
	const [size, setSize] = useState({ width: 0, height: 0 });
	useEffect(() => {
		const node = ref.current;
		if (!node) return;
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return;
			setSize({
				width: Math.round(entry.contentRect.width),
				height: Math.round(entry.contentRect.height),
			});
		});
		observer.observe(node);
		return () => observer.disconnect();
	}, []);
	return { ref, ...size };
}

/** A projection fitted to the points, never closer than a few states' width. */
function fitted(
	projection: GeoProjection,
	points: MapPoint[],
	width: number,
	height: number,
	minLng: number,
	minLat: number,
) {
	if (points.length === 0) {
		points = [
			{ title: "", lat: 25, lng: -125, approximate: false, level: "" },
			{ title: "", lat: 49, lng: -67, approximate: false, level: "" },
		];
	}
	const lngs = points.map((point) => point.lng);
	const lats = points.map((point) => point.lat);
	let [west, east] = [Math.min(...lngs), Math.max(...lngs)];
	let [south, north] = [Math.min(...lats), Math.max(...lats)];
	const padLng = Math.max(0, minLng - (east - west)) / 2;
	const padLat = Math.max(0, minLat - (north - south)) / 2;
	west -= padLng;
	east += padLng;
	south -= padLat;
	north += padLat;
	const margin = Math.min(48, Math.min(width, height) / 10);
	// Where there is room, nothing starts out under the key.
	const left = width >= 900 ? 260 : margin;
	return projection.fitExtent(
		[
			[left, margin],
			[width - margin, height - margin],
		],
		{
			type: "MultiPoint",
			coordinates: [
				[west, south],
				[east, north],
				[west, north],
				[east, south],
			],
		},
	);
}

// ---------------------------------------------------------------- marks

export interface Detail {
	title: string;
	subtitle?: string;
	people: { person: MapPerson; note: string }[];
}

interface Handlers {
	hover: (event: React.PointerEvent, text: string) => void;
	leave: () => void;
	select: (detail: Detail) => void;
}

/** Props that make an SVG mark act as a button: hover tip, click and keys. */
function pressable(label: string, detail: () => Detail, on: Handlers) {
	return {
		role: "button",
		tabIndex: 0,
		"aria-label": label,
		onPointerMove: (event: React.PointerEvent) => on.hover(event, label),
		onPointerLeave: on.leave,
		onClick: () => on.select(detail()),
		onKeyDown: (event: React.KeyboardEvent) => {
			if (event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				on.select(detail());
			}
		},
	};
}

function sure(level: ProofLevel | null) {
	return level === "Proven" || level === "Probable";
}

const DASH = "5 4";

/** A mark that stays the same size on screen however far the map is zoomed. */
function Pin({
	x,
	y,
	label,
	detail,
	on,
	children,
}: {
	x: number;
	y: number;
	label: string;
	detail: Detail;
	on: Handlers;
	children: ReactNode;
}) {
	return (
		<g transform={`translate(${x},${y})`}>
			<g
				className="map-mark cursor-pointer outline-none"
				{...pressable(label, () => detail, on)}
			>
				<circle r={12} fill="transparent" />
				{children}
			</g>
		</g>
	);
}

/** A route: a hit area wider than the line, and the line itself. */
function Route({
	d,
	color,
	dashed,
	label,
	detail,
	on,
	width = 2,
	faint = false,
}: {
	d: string;
	color: string;
	dashed: boolean;
	label: string;
	detail: Detail;
	on: Handlers;
	width?: number;
	/** Many routes on the map: each is lighter, so the pattern shows. */
	faint?: boolean;
}) {
	return (
		<g
			className="group/route cursor-pointer outline-none"
			{...pressable(label, () => detail, on)}
		>
			<path
				d={d}
				fill="none"
				stroke="transparent"
				strokeWidth={12}
				vectorEffect="non-scaling-stroke"
			/>
			<path
				d={d}
				fill="none"
				stroke={color}
				strokeWidth={width}
				strokeLinecap="round"
				strokeDasharray={dashed ? DASH : undefined}
				vectorEffect="non-scaling-stroke"
				className={cn(
					"transition-[opacity,stroke-width] group-hover/route:[stroke-width:4px] group-hover/route:opacity-100 group-focus-visible/route:[stroke-width:4px] group-focus-visible/route:opacity-100",
					faint ? "opacity-45" : "opacity-85",
				)}
			/>
		</g>
	);
}

function MapLabel({
	x,
	y,
	dy,
	text,
}: {
	x: number;
	y: number;
	dy: number;
	text: string;
}) {
	return (
		<g transform={`translate(${x},${y})`} pointerEvents="none">
			<text
				className="map-mark font-display"
				x={8}
				y={-8 + dy}
				fontSize={14}
				fontWeight={600}
				fill="var(--ink)"
				stroke="var(--paper)"
				strokeWidth={4}
				strokeLinejoin="round"
				paintOrder="stroke"
			>
				{text}
			</text>
		</g>
	);
}

function personNote(person: MapPerson, extra = "") {
	return [person.lifespan, extra].filter(Boolean).join(" · ");
}

function groupBy<T>(items: T[], keyOf: (item: T) => string) {
	const groups = new Map<string, T[]>();
	for (const item of items) {
		const key = keyOf(item);
		groups.set(key, [...(groups.get(key) ?? []), item]);
	}
	return groups;
}

// ---------------------------------------------------------------- views

interface ViewProps {
	lineName: (line: string) => string;
	data: DrawnMap;
	series: MapSeries;
	projection: GeoProjection;
	on: Handlers;
}

function xy(projection: GeoProjection, point: MapPoint) {
	return projection([point.lng, point.lat]) ?? [0, 0];
}

/** More routes than this and each is drawn lighter. */
const MANY_ROUTES = 40;

function CrossingsMarks({ data, series, projection, on }: ViewProps) {
	const path = geoPath(projection);
	const faint = data.crossings.length > MANY_ROUTES;
	const arrivals = groupBy(
		data.crossings.filter((crossing) => crossing.to),
		(crossing) => crossing.to?.title ?? "",
	);
	const origins = groupBy(
		data.crossings.filter((crossing) => crossing.from),
		(crossing) => crossing.from?.title ?? "",
	);
	const arrivedText = (crossing: MapData["crossings"][number]) =>
		[
			crossing.country || "Country unknown",
			crossing.year === null
				? "arrival unknown"
				: crossing.yearBy
					? `in America by ${crossing.year}`
					: `arrived ${crossing.year}`,
		].join(" · ");
	return (
		<>
			{data.crossings.map((crossing) => {
				if (!crossing.from || !crossing.to) return null;
				const d = path({
					type: "LineString",
					coordinates: [
						[crossing.from.lng, crossing.from.lat],
						[crossing.to.lng, crossing.to.lat],
					],
				});
				if (!d) return null;
				return (
					<Route
						key={crossing.person.key}
						d={d}
						color={series.colorOf(crossing.person.line)}
						dashed={!sure(crossing.person.proof)}
						width={faint ? 1.5 : 2}
						faint={faint}
						label={`${crossing.person.name}: ${crossing.from.title} → ${crossing.to.title}`}
						detail={{
							title: crossing.person.name,
							subtitle: arrivedText(crossing),
							people: [
								{
									person: crossing.person,
									note: `${crossing.from.title} → ${crossing.to.title}`,
								},
							],
						}}
						on={on}
					/>
				);
			})}
			{[...origins.entries()].map(([title, group]) => {
				const point = group[0]?.from as MapPoint;
				const [x, y] = xy(projection, point);
				return (
					<Pin
						key={`from-${title}`}
						x={x}
						y={y}
						label={`Born in ${title}: ${group.map((c) => c.person.name).join(", ")}`}
						detail={{
							title,
							subtitle: `Birthplace of ${group.length} immigrant${group.length === 1 ? "" : "s"}`,
							people: group.map((crossing) => ({
								person: crossing.person,
								note: personNote(crossing.person, arrivedText(crossing)),
							})),
						}}
						on={on}
					>
						<circle
							r={4}
							fill="var(--surface)"
							stroke="var(--ink)"
							strokeWidth={1.5}
							strokeDasharray={point.approximate ? "2 2" : undefined}
						/>
					</Pin>
				);
			})}
			{[...arrivals.entries()].map(([title, group]) => {
				const point = group[0]?.to as MapPoint;
				const [x, y] = xy(projection, point);
				const radius = 3.5 + Math.sqrt(group.length) * 1.5;
				return (
					<Pin
						key={`to-${title}`}
						x={x}
						y={y}
						label={`First found in America at ${title}: ${group.map((c) => c.person.name).join(", ")}`}
						detail={{
							title,
							subtitle: `${group.length} immigrant${group.length === 1 ? "" : "s"} first found here`,
							people: group.map((crossing) => ({
								person: crossing.person,
								note: personNote(crossing.person, arrivedText(crossing)),
							})),
						}}
						on={on}
					>
						<circle
							r={radius}
							fill="var(--status-immigrant)"
							stroke="var(--surface)"
							strokeWidth={1.5}
						/>
					</Pin>
				);
			})}
		</>
	);
}

/** Where a person's mark goes in the migration view: an immigrant at their arrival. */
function migrationPoints(data: Pick<MapData, "crossings" | "births">) {
	const arrival = new Map(
		data.crossings.flatMap((crossing) =>
			crossing.to ? [[crossing.person.key, crossing.to] as const] : [],
		),
	);
	const placed = new Map<
		string,
		{ birth: MapData["births"][number]; point: MapPoint; arrived: boolean }
	>();
	for (const birth of data.births) {
		const landed = arrival.get(birth.person.key);
		const point = inNorthAmerica(birth.point) ? birth.point : landed;
		if (point && inNorthAmerica(point))
			placed.set(birth.person.key, {
				birth,
				point,
				arrived: point !== birth.point,
			});
	}
	return placed;
}

function curve(a: [number, number], b: [number, number]) {
	const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
	const bend = 0.18;
	const cx = (a[0] + b[0]) / 2 - dy * bend;
	const cy = (a[1] + b[1]) / 2 + dx * bend;
	return {
		d: `M${a[0]},${a[1]}Q${cx},${cy} ${b[0]},${b[1]}`,
		// The curve's midpoint and its direction there, for the arrowhead.
		mid: [(a[0] + 2 * cx + b[0]) / 4, (a[1] + 2 * cy + b[1]) / 4] as const,
		angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
	};
}

function MigrationMarks({ data, series, projection, on, lineName }: ViewProps) {
	const everyone = migrationPoints(data.everyone);
	const placed = migrationPoints(data);
	const steps = [...placed.values()].flatMap(({ birth, point }) => {
		const child = birth.childKey ? everyone.get(birth.childKey) : undefined;
		if (!child) return [];
		const a = xy(projection, point);
		const b = xy(projection, child.point);
		if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.5) return [];
		return [{ parent: birth, child: child.birth, ...curve(a, b) }];
	});
	const nodes = groupBy(
		[...placed.values()],
		({ point, birth }) => `${point.title}|${series.colorOf(birth.person.line)}`,
	);
	const roots = groupBy(
		[...placed.values()].filter(({ birth }) => birth.person.generation === 0),
		({ birth }) => birth.person.line,
	);
	// Each line's name at its first ancestor's birthplace, stacked where they meet.
	const labels: {
		line: string;
		x: number;
		y: number;
		dy: number;
		text: string;
	}[] = [];
	// With many lines the names would cover each other: the key has them.
	for (const [line, group] of roots.size > 4 ? [] : roots) {
		const first = group[0];
		if (!first) continue;
		const [x, y] = xy(projection, first.point);
		const near = labels.filter(
			(label) => Math.abs(label.x - x) < 90 && Math.abs(label.y - y) < 16,
		).length;
		labels.push({ line, x, y, dy: near * 16, text: lineName(line) });
	}
	return (
		<>
			{steps.map((step) => {
				const color = series.colorOf(step.parent.person.line);
				const label = `${step.parent.person.name} (${step.parent.point.title}) → ${step.child.person.name} (${step.child.point.title})`;
				return (
					<g key={`${step.parent.person.key}-${step.child.person.key}`}>
						<Route
							d={step.d}
							color={color}
							dashed={!sure(step.parent.person.proof)}
							width={steps.length > MANY_ROUTES ? 1.5 : 2}
							faint={steps.length > MANY_ROUTES}
							label={label}
							detail={{
								title: `${step.parent.point.title} → ${step.child.point.title}`,
								subtitle: "Parent's birthplace to child's",
								people: [
									{
										person: step.parent.person,
										note: personNote(
											step.parent.person,
											step.parent.year ? `born ${step.parent.year}` : "",
										),
									},
									{
										person: step.child.person,
										note: personNote(
											step.child.person,
											step.child.year ? `born ${step.child.year}` : "",
										),
									},
								],
							}}
							on={on}
						/>
						<g
							transform={`translate(${step.mid[0]},${step.mid[1]}) rotate(${step.angle})`}
							pointerEvents="none"
						>
							<path className="map-mark" d="M-4,-4L4,0L-4,4Z" fill={color} />
						</g>
					</g>
				);
			})}
			{[...nodes.entries()].map(([id, group]) => {
				const first = group[0];
				if (!first) return null;
				const [x, y] = xy(projection, first.point);
				const arrived = group.some((entry) => entry.arrived);
				return (
					<Pin
						key={id}
						x={x}
						y={y}
						label={`${first.point.title}: ${group.map((g) => g.birth.person.name).join(", ")}`}
						detail={{
							title: first.point.title,
							subtitle: arrived
								? "Born here, or (immigrants) first found here"
								: "Born here",
							people: group.map(({ birth, arrived: landed }) => ({
								person: birth.person,
								note: personNote(
									birth.person,
									landed
										? `immigrant, born ${birth.point.title}`
										: birth.year
											? `born ${birth.year}`
											: "",
								),
							})),
						}}
						on={on}
					>
						<circle
							r={4 + Math.min(4, group.length - 1)}
							fill={series.colorOf(first.birth.person.line)}
							stroke={arrived ? "var(--status-immigrant)" : "var(--surface)"}
							strokeWidth={arrived ? 2.5 : 1.5}
						/>
					</Pin>
				);
			})}
			{labels.map((label) => (
				<MapLabel key={`label-${label.line}`} {...label} />
			))}
		</>
	);
}

function Headstone({ size, filled }: { size: number; filled: boolean }) {
	const w = size;
	const h = size * 1.25;
	return (
		<path
			d={`M${-w / 2},${h / 2}V${-h / 2 + w / 2}A${w / 2},${w / 2} 0 0 1 ${w / 2},${-h / 2 + w / 2}V${h / 2}Z`}
			fill={filled ? "var(--mark-grave)" : "var(--surface)"}
			stroke={filled ? "var(--surface)" : "var(--mark-grave)"}
			strokeWidth={1.5}
		/>
	);
}

function GravesMarks({ data, projection, on }: ViewProps) {
	return (
		<>
			{data.graves.map((grave) => {
				const [x, y] = xy(projection, grave.point);
				const count = grave.people.length;
				const size = 9 + Math.min(8, Math.sqrt(count) * 2.5);
				return (
					<Pin
						key={grave.point.title}
						x={x}
						y={y}
						label={`${grave.point.title}: ${grave.people.map((p) => p.person.name).join(", ")}`}
						detail={{
							title: grave.point.title,
							subtitle: grave.cemetery
								? `${count} buried here`
								: `${count} buried here; the cemetery isn't named in the tree`,
							people: grave.people.map(({ person, date, findAGrave }) => ({
								person,
								note: personNote(
									person,
									[date && `buried ${date}`, findAGrave && "Find a Grave"]
										.filter(Boolean)
										.join(" · "),
								),
							})),
						}}
						on={on}
					>
						<Headstone size={size} filled={grave.cemetery} />
						{count > 1 ? (
							<text
								y={size * 0.25}
								textAnchor="middle"
								fontSize={9}
								fontWeight={700}
								fill={grave.cemetery ? "var(--surface)" : "var(--mark-grave)"}
								pointerEvents="none"
							>
								{count}
							</text>
						) : null}
					</Pin>
				);
			})}
		</>
	);
}

/** Places finer than a county fall inside one; a state or country doesn't. */
const COARSE_LEVELS = new Set([
	"State",
	"Country",
	"Region",
	"Province",
	"Colony",
	"Territory",
]);

function useCountyOf(atlas: Atlas | null, data: MapData) {
	return useMemo(() => {
		const found = new Map<string, number>();
		if (!atlas) return found;
		for (const event of data.events) {
			const { point } = event;
			if (found.has(point.title) || COARSE_LEVELS.has(point.level)) continue;
			if (!inNorthAmerica(point)) continue;
			const index = atlas.counties.findIndex(
				({ feature: county, bounds: [[w, s], [e, n]] }) =>
					point.lng >= w &&
					point.lng <= e &&
					point.lat >= s &&
					point.lat <= n &&
					geoContains(county, [point.lng, point.lat]),
			);
			found.set(point.title, index);
		}
		return found;
	}, [atlas, data]);
}

/** Half a generation either side of the year on the slider. */
export const LIVED_WINDOW = 12;

function LivedMarks({
	data,
	series,
	projection,
	on,
	atlas,
	year,
	lineName,
}: ViewProps & {
	atlas: Atlas;
	year: number | null;
	lineName: (line: string) => string;
}) {
	const countyOf = useCountyOf(atlas, data);
	const path = geoPath(projection);
	const shown = data.events.filter(
		(event) => year === null || Math.abs(event.year - year) <= LIVED_WINDOW,
	);
	const byCounty = groupBy(
		shown.filter((event) => (countyOf.get(event.point.title) ?? -1) >= 0),
		(event) => String(countyOf.get(event.point.title)),
	);
	return (
		<>
			{[...byCounty.entries()].map(([index, events]) => {
				const county = atlas.counties[Number(index)];
				if (!county) return null;
				const byLine = [
					...groupBy(events, (event) => event.person.line).entries(),
				]
					.map(([line, lineEvents]) => ({
						line,
						people: new Set(lineEvents.map((event) => event.person.key)).size,
						years: lineEvents.map((event) => event.year),
					}))
					.sort((a, b) => b.people - a.people);
				const top = byLine[0];
				if (!top) return null;
				const d = path(county.feature as Feature<Geometry>);
				if (!d) return null;
				const people = new Map(
					events.map(({ person }) => [person.key, person]),
				);
				const span = (years: number[]) =>
					`${Math.min(...years)}–${Math.max(...years)}`;
				const label = `${county.name}: ${byLine
					.map((entry) => `${lineName(entry.line)} ${span(entry.years)}`)
					.join("; ")}`;
				return (
					<path
						key={index}
						d={d}
						fill={series.colorOf(top.line)}
						fillOpacity={0.5}
						stroke={series.colorOf(top.line)}
						strokeWidth={1}
						vectorEffect="non-scaling-stroke"
						className="hover:fill-opacity-80 cursor-pointer transition-[fill-opacity]"
						{...pressable(
							label,
							() => ({
								title: county.name,
								subtitle: byLine
									.map(
										(entry) =>
											`${lineName(entry.line)}: ${entry.people} ${entry.people === 1 ? "person" : "people"}, ${span(entry.years)}`,
									)
									.join(" · "),
								people: [...people.values()].map((person) => ({
									person,
									note: personNote(
										person,
										events
											.filter((event) => event.person.key === person.key)
											.map(
												(event) => `${event.type.toLowerCase()} ${event.year}`,
											)
											.join(", "),
									),
								})),
							}),
							on,
						)}
					/>
				);
			})}
		</>
	);
}

// ---------------------------------------------------------------- the map

function MapButton({
	label,
	onClick,
	children,
}: {
	label: string;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			title={label}
			onClick={onClick}
			className="bg-surface text-ink hover:bg-wash flex size-9 cursor-pointer items-center justify-center"
		>
			{children}
		</button>
	);
}

function Overlay({
	className,
	children,
}: {
	className?: string;
	children: ReactNode;
}) {
	return (
		<div
			className={cn(
				"border-rule bg-surface shadow-float absolute rounded-xl border",
				className,
			)}
		>
			{children}
		</div>
	);
}

function yearRange(data: MapData, view: MapView) {
	const years =
		view === "crossings"
			? data.crossings.flatMap(({ year }) => (year === null ? [] : [year]))
			: data.events.map((event) => event.year);
	if (years.length === 0) return null;
	return {
		from: Math.floor(Math.min(...years) / 10) * 10,
		to: Math.ceil(Math.max(...years) / 10) * 10,
	};
}

function YearControl({
	data,
	view,
	year,
	setYear,
}: {
	data: DrawnMap;
	view: MapView;
	year: number | null;
	setYear: (year: number | null) => void;
}) {
	const range = yearRange(data, view);
	const [playing, setPlaying] = useState(false);
	useEffect(() => {
		if (!playing || !range) return;
		const timer = window.setInterval(() => {
			setYear(
				year === null || year >= range.to
					? range.from
					: Math.min(range.to, year + 5),
			);
		}, 450);
		return () => window.clearInterval(timer);
	}, [playing, range, year, setYear]);
	useEffect(() => {
		if (playing && range && year !== null && year >= range.to)
			setPlaying(false);
	}, [playing, range, year]);
	if (!range) return null;
	return (
		<Overlay className="bottom-3 left-1/2 flex w-[min(560px,calc(100%-24px))] -translate-x-1/2 items-center gap-3 px-3 py-2">
			<button
				type="button"
				aria-label={playing ? "Pause" : "Play through the years"}
				onClick={() => {
					if (!playing && (year === null || year >= range.to))
						setYear(range.from);
					setPlaying(!playing);
				}}
				className="bg-accent text-surface flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full"
			>
				{playing ? (
					<Pause className="size-4" aria-hidden="true" />
				) : (
					<Play className="size-4" aria-hidden="true" />
				)}
			</button>
			<input
				type="range"
				aria-label="Year"
				min={range.from}
				max={range.to}
				step={5}
				value={year ?? range.to}
				onChange={(event) => {
					setPlaying(false);
					setYear(Number(event.target.value));
				}}
				className="min-w-0 flex-1 accent-[var(--accent)]"
			/>
			<span className="font-display w-28 shrink-0 text-right text-sm tabular-nums">
				{year === null
					? "All years"
					: view === "crossings"
						? `Over by ${year}`
						: `${year - LIVED_WINDOW}–${year + LIVED_WINDOW}`}
			</span>
			{year === null ? null : (
				<button
					type="button"
					onClick={() => {
						setPlaying(false);
						setYear(null);
					}}
					className="text-muted hover:text-ink shrink-0 text-xs underline"
				>
					All
				</button>
			)}
		</Overlay>
	);
}

function DetailPanel({
	detail,
	player,
	onClose,
}: {
	detail: Detail;
	/** The year control is below it. */
	player: boolean;
	onClose: () => void;
}) {
	return (
		<Overlay
			className={cn(
				"top-3 right-3 z-10 flex w-[min(320px,calc(100%-24px))] flex-col",
				player ? "max-h-[calc(100%-6rem)]" : "max-h-[calc(100%-24px)]",
			)}
		>
			<div className="border-rule flex items-start gap-2 border-b p-3">
				<div className="min-w-0 flex-1">
					<h2 className="font-display m-0 text-base leading-snug [overflow-wrap:anywhere]">
						{detail.title}
					</h2>
					{detail.subtitle ? (
						<p className="text-muted m-0 mt-0.5 text-xs">{detail.subtitle}</p>
					) : null}
				</div>
				<button
					type="button"
					aria-label="Close"
					onClick={onClose}
					className="text-muted hover:bg-wash hover:text-ink flex size-7 shrink-0 items-center justify-center rounded"
				>
					<X className="size-4" aria-hidden="true" />
				</button>
			</div>
			<ul className="m-0 flex list-none flex-col gap-2 overflow-y-auto p-3">
				{detail.people.map(({ person, note }, index) => (
					<li
						// biome-ignore lint/suspicious/noArrayIndexKey: one person can repeat
						key={`${person.key}-${index}`}
						className="text-sm"
					>
						{person.hasPage ? (
							<Link
								to="/people/$personKey"
								params={{ personKey: person.key }}
								className="text-ink font-medium"
							>
								{person.name}
							</Link>
						) : (
							<span className="font-medium">{person.name}</span>
						)}
						{note ? (
							<span className="text-muted block text-xs">{note}</span>
						) : null}
					</li>
				))}
			</ul>
		</Overlay>
	);
}

function LegendSwatch({
	children,
	label,
}: {
	children: ReactNode;
	label: string;
}) {
	return (
		<li className="flex items-center gap-2">
			<svg width={22} height={14} aria-hidden="true" className="shrink-0">
				{children}
			</svg>
			{label}
		</li>
	);
}

/** The views that can be played year by year. */
function isPlayed(view: MapView) {
	return view === "lived" || view === "crossings";
}

function Legend({ view, series }: { view: MapView; series: MapSeries }) {
	const lineKey = (
		<>
			<LegendSwatch label="Proven or probable">
				<line
					x1={1}
					x2={21}
					y1={7}
					y2={7}
					stroke="var(--ink)"
					strokeWidth={2}
				/>
			</LegendSwatch>
			<LegendSwatch label="Possible or unproven">
				<line
					x1={1}
					x2={21}
					y1={7}
					y2={7}
					stroke="var(--ink)"
					strokeWidth={2}
					strokeDasharray={DASH}
				/>
			</LegendSwatch>
		</>
	);
	const colours =
		view === "graves"
			? null
			: series.legend.map(({ label, color, lines }) => (
					<li key={label}>
						<Link
							to="."
							search={(prev) => ({
								...prev,
								lines: series.legend.length > 1 ? lines.join(",") : undefined,
							})}
							title={
								series.legend.length > 1
									? `Show only ${label}`
									: "Show every line"
							}
							className="text-ink hover:bg-wash -mx-1 flex items-center gap-2 rounded px-1 no-underline"
						>
							<span
								aria-hidden="true"
								className="mx-1 h-2.5 w-3.5 shrink-0 rounded-[3px]"
								style={{ background: color }}
							/>
							{label}
						</Link>
					</li>
				));
	const place = cn(
		"left-3 max-w-60",
		isPlayed(view) ? "bottom-20" : "bottom-3",
	);
	const list = (
		<ul className="text-muted m-0 flex list-none flex-col gap-1 p-0 text-sm">
			{colours}
			{view === "crossings" ? (
				<>
					<LegendSwatch label="Born abroad">
						<circle
							cx={11}
							cy={7}
							r={4}
							fill="var(--surface)"
							stroke="var(--ink)"
							strokeWidth={1.5}
						/>
					</LegendSwatch>
					<LegendSwatch label="First found in America">
						<circle cx={11} cy={7} r={5} fill="var(--status-immigrant)" />
					</LegendSwatch>
					{lineKey}
				</>
			) : null}
			{view === "migration" ? (
				<>
					<LegendSwatch label="Immigrant, at arrival">
						<circle
							cx={11}
							cy={7}
							r={4}
							fill="var(--muted)"
							stroke="var(--status-immigrant)"
							strokeWidth={2.5}
						/>
					</LegendSwatch>
					{lineKey}
				</>
			) : null}
			{view === "graves" ? (
				<>
					<LegendSwatch label="Cemetery">
						<g transform="translate(11,7)">
							<Headstone size={9} filled />
						</g>
					</LegendSwatch>
					<LegendSwatch label="Town or county only">
						<g transform="translate(11,7)">
							<Headstone size={9} filled={false} />
						</g>
					</LegendSwatch>
				</>
			) : null}
			{view === "lived" ? (
				<li>Counties colored by the line with most people there</li>
			) : null}
		</ul>
	);
	return (
		<>
			<Overlay className={cn(place, "hidden px-3 py-2 sm:block")}>
				{list}
			</Overlay>
			<Overlay className={cn(place, "sm:hidden")}>
				<details className="group/key">
					<summary className="flex h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm">
						<BookKey aria-hidden="true" className="text-muted size-4" />
						Key
						<ChevronUp
							aria-hidden="true"
							className="text-muted size-4 group-open/key:rotate-180"
						/>
					</summary>
					<div className="border-rule border-t px-3 py-2">{list}</div>
				</details>
			</Overlay>
		</>
	);
}

export default function FamilyMap({
	view,
	data,
	series,
	lineName,
}: {
	view: MapView;
	data: DrawnMap;
	series: MapSeries;
	lineName: (line: string) => string;
}) {
	const atlas = useAtlas();
	const played = isPlayed(view);
	const { ref, width, height } = useSize();
	const svgRef = useRef<SVGSVGElement>(null);
	const layerRef = useRef<SVGGElement>(null);
	const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
	const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(
		null,
	);
	const [selected, setSelected] = useState<Detail | null>(null);
	const [year, setYear] = useState<number | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new view or new data starts afresh
	useEffect(() => {
		setSelected(null);
		setTip(null);
		setYear(null);
	}, [view, data]);

	useEffect(() => {
		if (!selected) return;
		const close = (event: KeyboardEvent) => {
			if (event.key === "Escape") setSelected(null);
		};
		window.addEventListener("keydown", close);
		return () => window.removeEventListener("keydown", close);
	}, [selected]);

	const projection = useMemo(() => {
		if (width === 0 || height === 0) return null;
		if (view === "crossings") {
			const points = data.crossings.flatMap((crossing) =>
				[crossing.from, crossing.to].filter(
					(point): point is MapPoint => point !== null,
				),
			);
			return fitted(
				geoNaturalEarth1().rotate([40, 0]),
				points,
				width,
				height,
				40,
				20,
			);
		}
		const points =
			view === "migration"
				? [...migrationPoints(data).values()].map(({ point }) => point)
				: view === "graves"
					? data.graves.map((grave) => grave.point)
					: data.events.map((event) => event.point);
		return fitted(
			geoAlbers(),
			points.filter(inNorthAmerica),
			width,
			height,
			10,
			6,
		);
	}, [view, data, width, height]);

	const base = useMemo(() => {
		if (!atlas || !projection) return null;
		const path = geoPath(projection);
		return {
			land: path(atlas.land) ?? "",
			countries: path(atlas.countryBorders) ?? "",
			states: path(atlas.stateBorders) ?? "",
			counties: view === "crossings" ? "" : (path(atlas.countyBorders) ?? ""),
		};
	}, [atlas, projection, view]);

	useEffect(() => {
		const svg = svgRef.current;
		const layer = layerRef.current;
		if (!svg || !layer || width === 0) return;
		const behavior = zoom<SVGSVGElement, unknown>()
			.scaleExtent([1, 60])
			.translateExtent([
				[-width, -height],
				[width * 2, height * 2],
			])
			.on("zoom", (event) => {
				layer.setAttribute("transform", event.transform.toString());
				svg.style.setProperty("--k", String(event.transform.k));
				setTip(null);
			});
		zoomRef.current = behavior;
		const selection = select(svg);
		selection.call(behavior).call(behavior.transform, zoomIdentity);
		return () => {
			selection.on(".zoom", null);
		};
	}, [width, height]);

	// A new view or new lines refit the map from the start.
	// biome-ignore lint/correctness/useExhaustiveDependencies: refit when the projection changes
	useEffect(() => {
		const svg = svgRef.current;
		if (svg && zoomRef.current)
			select(svg).call(zoomRef.current.transform, zoomIdentity);
	}, [projection]);

	const zoomBy = (factor: number) => {
		const svg = svgRef.current;
		if (svg && zoomRef.current)
			select(svg)
				.transition()
				.duration(250)
				.call(zoomRef.current.scaleBy, factor);
	};
	const resetZoom = () => {
		const svg = svgRef.current;
		if (svg && zoomRef.current)
			select(svg)
				.transition()
				.duration(250)
				.call(zoomRef.current.transform, zoomIdentity);
	};

	const on: Handlers = {
		hover: (event, text) => {
			const box = ref.current?.getBoundingClientRect();
			if (!box) return;
			setTip({ x: event.clientX - box.left, y: event.clientY - box.top, text });
		},
		leave: () => setTip(null),
		select: (detail) => {
			setTip(null);
			setSelected(detail);
		},
	};

	const viewProps = projection
		? { data, series, projection, on, lineName }
		: null;

	return (
		<div
			ref={ref}
			className="border-rule relative size-full overflow-hidden rounded-xl border bg-[var(--map-water)]"
		>
			<svg
				ref={svgRef}
				width={width}
				height={height}
				className="block touch-none select-none"
			>
				<title>Map</title>
				<g ref={layerRef}>
					{base ? (
						<g pointerEvents="none">
							<path d={base.land} fill="var(--map-land)" />
							<path
								d={base.counties}
								fill="none"
								stroke="var(--rule)"
								strokeWidth={0.5}
								vectorEffect="non-scaling-stroke"
							/>
							<path
								d={base.states}
								fill="none"
								stroke="var(--rule-strong)"
								strokeWidth={0.9}
								vectorEffect="non-scaling-stroke"
							/>
							<path
								d={base.countries}
								fill="none"
								stroke="var(--rule-strong)"
								strokeWidth={1.1}
								vectorEffect="non-scaling-stroke"
							/>
						</g>
					) : null}
					{viewProps && base ? (
						view === "crossings" ? (
							<CrossingsMarks
								{...viewProps}
								data={
									year === null
										? data
										: {
												...data,
												crossings: data.crossings.filter(
													(crossing) =>
														crossing.year !== null && crossing.year <= year,
												),
											}
								}
							/>
						) : view === "migration" ? (
							<MigrationMarks {...viewProps} />
						) : view === "graves" ? (
							<GravesMarks {...viewProps} />
						) : atlas ? (
							<LivedMarks {...viewProps} atlas={atlas} year={year} />
						) : null
					) : null}
				</g>
			</svg>
			{base ? null : (
				<div className="bg-wash/60 absolute inset-0 animate-pulse" />
			)}
			<Overlay className="top-3 left-3 flex flex-col overflow-hidden">
				<MapButton label="Zoom in" onClick={() => zoomBy(1.6)}>
					<Plus className="size-4" aria-hidden="true" />
				</MapButton>
				<MapButton label="Zoom out" onClick={() => zoomBy(1 / 1.6)}>
					<Minus className="size-4" aria-hidden="true" />
				</MapButton>
				<MapButton label="Fit" onClick={resetZoom}>
					<Maximize className="size-4" aria-hidden="true" />
				</MapButton>
			</Overlay>
			<Legend view={view} series={series} />
			{played ? (
				<YearControl
					key={view}
					data={data}
					view={view}
					year={year}
					setYear={setYear}
				/>
			) : null}
			{selected ? (
				<DetailPanel
					detail={selected}
					player={played}
					onClose={() => setSelected(null)}
				/>
			) : null}
			{tip ? (
				<div
					className="bg-ink text-surface pointer-events-none absolute z-10 max-w-72 rounded px-2 py-1 text-xs shadow-md"
					style={{
						left: Math.min(tip.x + 12, width - 200),
						top: tip.y + 14,
					}}
				>
					{tip.text}
				</div>
			) : null}
		</div>
	);
}
