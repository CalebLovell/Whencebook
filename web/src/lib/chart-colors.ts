import { z } from "zod";
import type { AncestorTree, ChartSlot, LineSummary } from "~/lib/family.ts";
import { proofFill, proofText } from "~/lib/proof.ts";

/** What a person's colour says in the fan and the pedigree. */
export const chartColorSchema = z.enum(["proof", "country"]);
export type ChartColor = z.infer<typeof chartColorSchema>;

interface Paint {
	fill: string;
	text: string;
}

const UNGRADED: Paint = { fill: "var(--wash)", text: "var(--ink)" };
const MIXED: Paint = {
	fill: "color-mix(in srgb, var(--rule-strong) 55%, var(--surface))",
	text: "var(--ink)",
};
const ELSEWHERE: Paint = { fill: "var(--series-other)", text: "#231e18" };
const COUNTRY_SLOTS = 5;

/**
 * The countries with a colour of their own: the ones most immigrants in the
 * whole tree came from, so a country keeps its colour whatever lines are shown.
 */
export function coloredCountries(lines: LineSummary[]) {
	const counts = new Map<string, number>();
	for (const { country, count } of lines.flatMap((line) => line.countries)) {
		if (country) counts.set(country, (counts.get(country) ?? 0) + count);
	}
	return [...counts.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, COUNTRY_SLOTS)
		.map(([country]) => country);
}

function countryPaint(country: string, colored: string[]): Paint {
	const slot = colored.indexOf(country) + 1;
	return slot > 0
		? { fill: `var(--series-${slot})`, text: `var(--series-${slot}-text)` }
		: ELSEWHERE;
}

/** Each person's countries: their own if they crossed, or all of those above them. */
export function countriesAbove(tree: AncestorTree) {
	const found = new Map<string, Set<string>>();
	for (const { slots } of tree.branches) {
		const byAhnen = new Map(slots.map((slot) => [slot.ahnen, slot]));
		const collect = (ahnen: number): Set<string> => {
			const slot = byAhnen.get(ahnen);
			if (slot?.kind !== "person") return new Set();
			const own = slot.person.immigrant
				? slot.person.markers.origin?.country
				: undefined;
			const countries = new Set([
				...(own ? [own] : []),
				...collect(ahnen * 2),
				...collect(ahnen * 2 + 1),
			]);
			found.set(slot.person.key, countries);
			return countries;
		};
		collect(1);
	}
	return found;
}

export type PaintOf = (slot: ChartSlot) => Paint;

export const paintByProof: PaintOf = (slot) => {
	if (slot.kind === "unknown")
		return { fill: "transparent", text: "var(--muted)" };
	const level = slot.person.ancestorProof;
	return level ? { fill: proofFill(level), text: proofText(level) } : UNGRADED;
};

export function paintByCountry(tree: AncestorTree, colored: string[]): PaintOf {
	const above = countriesAbove(tree);
	return (slot) => {
		if (slot.kind === "unknown")
			return { fill: "transparent", text: "var(--muted)" };
		const countries = [...(above.get(slot.person.key) ?? [])];
		const [only] = countries;
		if (!only) return UNGRADED;
		return countries.length > 1 ? MIXED : countryPaint(only, colored);
	};
}

/** The key to `paintByCountry`. */
export function countryKey(colored: string[]) {
	return [
		...colored.map((country) => ({
			label: country,
			fill: countryPaint(country, colored).fill,
		})),
		{ label: "Another country", fill: ELSEWHERE.fill },
		{ label: "More than one country", fill: MIXED.fill },
		{ label: "Not known yet", fill: UNGRADED.fill },
	];
}

export function slotLabel(slot: ChartSlot) {
	if (slot.kind === "unknown")
		return `Unknown ${slot.role} of ${slot.childName}`;
	const born = slot.person.born ? `, born ${slot.person.born}` : "";
	const level = slot.person.ancestorProof;
	const proof = level ? ` (${level.toLowerCase()} ancestor)` : "";
	const origin = slot.person.markers.origin;
	const from = origin?.country ? `, born in ${origin.country}` : "";
	const arrived =
		origin?.arrived != null
			? `, ${origin.arrivedBy ? "in America by" : "arrived"} ${origin.arrived}`
			: "";
	const story = slot.person.lifeStory ? ", life story written" : "";
	return `${slot.person.name}${born}${from}${arrived}${proof}${story}`;
}
