import type { MapData, MapPoint } from "~/lib/family.ts";

/** North America east of the Rockies and the Pacific coast: the US views. */
export function inNorthAmerica(point: MapPoint) {
	return point.lng < -50 && point.lng > -170 && point.lat > 15;
}

/** "Somewhere in the country": its middle would be a place nobody lived. */
function wholeCountry(point: MapPoint | null) {
	return point !== null && point.level === "Country" && inNorthAmerica(point);
}

export interface DrawnMap extends MapData {
	/** Without the filters: a picked parent's route may end at a child who isn't. */
	everyone: Pick<MapData, "crossings" | "births">;
}

/** The map's people the filters pick (`keys`), without places too vague to draw. */
export function drawable(data: MapData, keys: Set<string> | null): DrawnMap {
	const shown = (key: string) => keys === null || keys.has(key);
	const crossings = data.crossings.map((crossing) =>
		wholeCountry(crossing.to) ? { ...crossing, to: null } : crossing,
	);
	const births = data.births.filter(({ point }) => !wholeCountry(point));
	return {
		everyone: { crossings, births },
		crossings: crossings.filter(({ person }) => shown(person.key)),
		births: births.filter(({ person }) => shown(person.key)),
		graves: data.graves
			.filter(({ point }) => !wholeCountry(point))
			.map((grave) => ({
				...grave,
				people: grave.people.filter(({ person }) => shown(person.key)),
			}))
			.filter(({ people }) => people.length > 0),
		events: data.events.filter(({ person }) => shown(person.key)),
		unplaced: data.unplaced,
	};
}
