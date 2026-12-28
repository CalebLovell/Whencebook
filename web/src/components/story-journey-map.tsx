import { geoMercator, geoPath } from "d3-geo";
import type { Feature, Geometry, MultiLineString } from "geojson";
import { useEffect, useState } from "react";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";

type Stop = { label: string; lat: number; lng: number };

const WIDTH = 400;
const HEIGHT = 260;
const PAD = 26;

type Shapes = {
	countries: Feature<Geometry>[];
	borders: MultiLineString;
	states: MultiLineString;
};

let shapes: Promise<Shapes> | null = null;

/** Countries (1:50m) and US state lines, loaded once, the first time a map is drawn. */
function loadShapes() {
	shapes ??= Promise.all([
		import("world-atlas/countries-50m.json"),
		import("us-atlas/states-10m.json"),
	]).then(([world, us]) => {
		const countries = world.default as unknown as Topology<{
			countries: GeometryCollection;
		}>;
		const states = us.default as unknown as Topology<{
			states: GeometryCollection;
		}>;
		return {
			countries: feature(countries, countries.objects.countries).features,
			borders: mesh(countries, countries.objects.countries, (a, b) => a !== b),
			states: mesh(states, states.objects.states, (a, b) => a !== b),
		};
	});
	return shapes;
}

/** The stops' box, widened so a short journey still shows its country. */
function frame(stops: Stop[]) {
	const lngs = stops.map((stop) => stop.lng);
	const lats = stops.map((stop) => stop.lat);
	let [west, east] = [Math.min(...lngs), Math.max(...lngs)];
	let [south, north] = [Math.min(...lats), Math.max(...lats)];
	// A margin around the stops, and a least size, so a short journey still
	// shows a coast or a state line to place it by.
	const widen = (low: number, high: number, least: number) => {
		const margin = (high - low) * 0.18 + 1;
		const extra = Math.max(0, least - (high - low) - 2 * margin) / 2;
		return [low - margin - extra, high + margin + extra];
	};
	[west, east] = widen(west, east, 7);
	[south, north] = widen(south, north, 4.5);
	return {
		type: "MultiPoint" as const,
		coordinates: [
			[west, south],
			[east, north],
		],
	};
}

/**
 * A still map of one journey: land on the paper, numbered stops joined by a
 * dashed line (a great circle, so ocean crossings curve as ships sailed).
 * Drawn offline from the bundled atlases, no map tiles.
 */
export function StoryJourneyMap({ stops }: { stops: Stop[] }) {
	const [loaded, setLoaded] = useState<Shapes | null>(null);
	useEffect(() => {
		let live = true;
		loadShapes()
			.then((value) => {
				if (live) setLoaded(value);
			})
			.catch((error: unknown) => {
				// The route and stops still draw without the land.
				shapes = null;
				console.error("journey map: no atlas", error);
			});
		return () => {
			live = false;
		};
	}, []);

	const projection = geoMercator().fitExtent(
		[
			[PAD, PAD],
			[WIDTH - PAD, HEIGHT - PAD],
		],
		frame(stops),
	);
	projection.clipExtent([
		[0, 0],
		[WIDTH, HEIGHT],
	]);
	const path = geoPath(projection);
	const route = path({
		type: "LineString",
		coordinates: stops.map((stop) => [stop.lng, stop.lat]),
	});
	const points = stops.map((stop) => projection([stop.lng, stop.lat]));

	return (
		<svg
			viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
			role="img"
			aria-label={`Map: ${stops.map((stop) => stop.label).join(", then ")}`}
			className="block h-auto w-full"
		>
			<rect
				width={WIDTH}
				height={HEIGHT}
				fill="color-mix(in oklab, var(--surface), var(--accent) 6%)"
			/>
			{loaded ? (
				<g>
					{loaded.countries.map((country, index) => (
						<path
							// biome-ignore lint/suspicious/noArrayIndexKey: fixed atlas order
							key={index}
							d={path(country) ?? undefined}
							fill="color-mix(in oklab, var(--surface), var(--ink) 16%)"
						/>
					))}
					<path
						d={path(loaded.borders) ?? undefined}
						fill="none"
						stroke="var(--rule-strong)"
						strokeWidth={0.9}
					/>
					<path
						d={path(loaded.states) ?? undefined}
						fill="none"
						stroke="var(--rule-strong)"
						strokeWidth={0.6}
						strokeDasharray="2 2"
					/>
				</g>
			) : null}
			{route ? (
				<path
					d={route}
					fill="none"
					stroke="var(--ink)"
					strokeWidth={1.6}
					strokeDasharray="5 4"
					strokeLinecap="round"
				/>
			) : null}
			{points.map((point, index) =>
				point ? (
					<g
						key={stops[index]?.label}
						transform={`translate(${point[0]} ${point[1]})`}
					>
						<circle
							r={8}
							fill="var(--ink)"
							stroke="var(--surface)"
							strokeWidth={2}
						/>
						<text
							textAnchor="middle"
							dy="0.35em"
							fill="var(--surface)"
							className="font-sans text-[9px] font-semibold"
						>
							{index + 1}
						</text>
					</g>
				) : null,
			)}
		</svg>
	);
}
