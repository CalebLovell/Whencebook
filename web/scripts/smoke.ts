// Read a data repo the way the website does and print what it would show, as JSON (used by the tests).
// FAMILY_DATA=<data repo> npx tsx scripts/smoke.ts
import { index } from "../src/lib/structure.server";

const { tree, structure, direct } = index();
const shown = [...tree.people.values()].filter((p) => !p.private);
console.log(
	JSON.stringify({
		home: structure.homeKey,
		lines: structure.lines.map((l) => l.name),
		families: structure.families.map((f) => f.id),
		direct: direct.size,
		shown: shown.map((p) => p.id),
	}),
);
