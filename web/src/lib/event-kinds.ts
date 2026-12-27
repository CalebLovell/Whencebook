// The event types of the data format (SPEC.md) as the site
// groups them. The tree uses Gramps's built-in types plus three custom ones
// (Court, Tax list, Arrival/Departure); anything the site treats specially is
// named here, so a tree that follows the format shows correctly.

/** Words in an event that say the person held people in slavery. */
export const ENSLAVING =
	/\benslav|\bslaves?\b|\bslave[- ]?(owner|holder)|\bheld in slavery/i;

/** A slave schedule is a Census event whose description counts the people held. */
export function isSlaveSchedule(event: { type: string; description: string }) {
	return event.type === "Census" && ENSLAVING.test(event.description);
}

/** Journeys and moves between countries. */
export const CROSSING_TYPES = new Set([
	"Immigration",
	"Emigration",
	"Arrival",
	"Departure",
]);

/** Journeys of someone born here, told in the life story in date order. */
export const TRAVEL_TYPES = new Set(["Arrival", "Departure", "Emigration"]);

export const MILITARY_TYPE = "Military Service";

/** Work and calling, where a minister's work shows. */
export const WORK_TYPES = new Set(["Occupation", "Ordination", "Elected"]);

/**
 * How the page names an event: a slave schedule by its name, and a second
 * birth or death (another record that disagrees) as such.
 */
export function displayKind(
	event: { type: string; description: string; handle: string },
	preferred: { birth: string | null; death: string | null },
) {
	if (isSlaveSchedule(event)) return "Slave schedule";
	if (
		event.type === "Birth" &&
		preferred.birth &&
		event.handle !== preferred.birth
	)
		return "Birth (another record)";
	if (
		event.type === "Death" &&
		preferred.death &&
		event.handle !== preferred.death
	)
		return "Death (another record)";
	return event.type;
}
