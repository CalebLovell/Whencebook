import { z } from "zod";

/**
 * Lines and families are worked out from the Family tree itself
 * (`src/lib/structure.server.ts`): the Home Person, the child links'
 * types (Birth, Adopted, Stepchild) and the great-grandparents. Nothing about
 * who they are is written here. The browser gets them once, from
 * `structureQuery`, and reads them with `useStructure`.
 */

/** A line's id: its first ancestor's surname, lower-case ("ashgrove", "penhallow"). */
export const lineIdSchema = z.string().regex(/^[a-z0-9-]+$/);
export type LineId = z.infer<typeof lineIdSchema>;

export const lineInfoSchema = z.object({
	id: lineIdSchema,
	/** The surname of the line's first ancestor. */
	name: z.string(),
	family: z.string(),
	/** Person key of the great-grandparent the line starts at. */
	rootKey: z.string(),
});
export type LineInfo = z.infer<typeof lineInfoSchema>;

export const familyInfoSchema = z.object({
	id: z.string(),
	/** One surname, its first line's: never a pair. */
	name: z.string(),
	/** "Adoptive family", "Birth family", "By marriage" or ""
	 * (always "" for the first two where the family asks for plain parent labels). */
	note: z.string(),
	lines: z.array(lineIdSchema),
	/**
	 * Person keys a family's charts start at: the great-grandparents, or for a
	 * family that comes in through one of the Home Person's parents (a parent's two
	 * families), that family's parents.
	 */
	startKeys: z.array(z.string()),
});
export type FamilyInfo = z.infer<typeof familyInfoSchema>;

export const structureSchema = z.object({
	homeKey: z.string().nullable(),
	families: z.array(familyInfoSchema),
	lines: z.array(lineInfoSchema),
});
export type Structure = z.infer<typeof structureSchema>;

export function lineInfo(structure: Structure, line: LineId) {
	return structure.lines.find((candidate) => candidate.id === line);
}

export function lineName(structure: Structure, line: LineId | null) {
	return line ? (lineInfo(structure, line)?.name ?? line) : "";
}

export function linesOf(structure: Structure, family: string): LineId[] {
	return structure.families.find((f) => f.id === family)?.lines ?? [];
}

/**
 * The lines a page shows, in the URL as `lines=ashgrove,tolliver`. Absent means
 * every line; an unknown id is dropped.
 */
export const linesParamSchema = z.string().optional().catch(undefined);

export function parseLines(
	structure: Structure,
	param: string | undefined,
): LineId[] {
	const all = structure.lines.map((line) => line.id);
	const chosen = (param ?? "").split(",").filter((id) => all.includes(id));
	return chosen.length > 0 ? all.filter((l) => chosen.includes(l)) : all;
}

export function linesParam(
	structure: Structure,
	lines: readonly LineId[],
): string | undefined {
	const all = structure.lines.map((line) => line.id);
	const chosen = all.filter((line) => lines.includes(line));
	return chosen.length === 0 || chosen.length === all.length
		? undefined
		: chosen.join(",");
}
