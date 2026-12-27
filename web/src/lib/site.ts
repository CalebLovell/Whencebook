/** What the site calls itself, in the sidebar and in every browser tab. */
export const SITE_NAME = "Whencebook";

/** A browser tab's title: `pageTitle("Map")` is "Map · Whencebook". */
export function pageTitle(...parts: string[]) {
	return [...parts, SITE_NAME].join(" · ");
}
