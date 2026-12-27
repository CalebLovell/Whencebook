import { readFileSync } from "node:fs";
import path from "node:path";
import { dataRoot } from "~/lib/gramps.server.ts";

/** The parts of the data repo's family.json the site uses. */
export type Home = { name: string; countries: string[]; pack: string };

type Manifest = {
	family: string;
	home: Home;
	plainParentLabels: boolean;
	showRecentCensus: boolean;
};

let cached: { root: string; manifest: Manifest } | null = null;

function manifest(): Manifest {
	const root = dataRoot();
	if (cached?.root === root) return cached.manifest;
	const file = JSON.parse(readFileSync(path.join(root, "family.json"), "utf8"));
	const h = file.home ?? {};
	const value: Manifest = {
		family: file.family ?? "",
		home: {
			name: h.name ?? "home",
			countries: h.countries ?? [],
			pack: h.pack ?? "",
		},
		plainParentLabels: file.preferences?.plain_parent_labels === true,
		showRecentCensus: file.preferences?.show_recent_census === true,
	};
	cached = { root, manifest: value };
	return value;
}

/** The family's home: where the lines end their crossing (SPEC.md, `home`). */
export function home(): Home {
	return manifest().home;
}

/**
 * Whether the site shows birth and adoptive parents alike, with no label on either
 * (`preferences.plain_parent_labels`). The tree keeps the exact links.
 */
export function plainParentLabels() {
	return manifest().plainParentLabels;
}

/**
 * Whether census pages less than ninety years old are shown
 * (`preferences.show_recent_census`). Living people are still never named.
 */
export function showRecentCensus() {
	return manifest().showRecentCensus;
}

/** The family's name (`family`), "" when the manifest has none. */
export function familyName() {
	return manifest().family;
}
