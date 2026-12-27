import { z } from "zod";

/**
 * Proof levels, as the data format defines them (SPEC.md, "Attributes").
 * Stored in the trees as an `Ancestor proof` attribute on each direct
 * ancestor: how sure we are that they are the parent of their child in the
 * line. Each person is shown their own level; a weaker link further down never
 * lowers it.
 */
export const PROOF_LEVELS = [
	"Proven",
	"Probable",
	"Possible",
	"Unproven",
] as const;
export const proofLevelSchema = z.enum(PROOF_LEVELS);
export type ProofLevel = z.infer<typeof proofLevelSchema>;

export const PROOF_ATTRIBUTE = "Ancestor proof";

export const PROOF_MEANING: Record<ProofLevel, string> = {
	Proven:
		"Records show they are the parent of their child in our line, and nothing conflicts.",
	Probable:
		"The records point to them as the parent of their child in our line and nothing contradicts it, but no record says so outright.",
	Possible:
		"They fit the dates and places as the parent of their child in our line, but the evidence is thin, such as a family tree or a name match.",
	Unproven:
		"They are claimed as the parent of their child in our line, with no evidence found for it yet.",
};

/** Ink-brown ramp, light to dark by certainty; tokens in styles.css. */
export function proofFill(level: ProofLevel | null) {
	return level ? `var(--proof-${level.toLowerCase()})` : "var(--wash)";
}

export function proofText(level: ProofLevel | null) {
	return level ? `var(--proof-${level.toLowerCase()}-text)` : "var(--ink)";
}

/** Gramps citation confidence (0-4) as the format's spec names it. */
export const CONFIDENCE_LABELS = [
	"Hint only",
	"Online tree or memorial",
	"Index or compiled work",
	"Record image",
	"Original record",
] as const;

export function confidenceLabel(value: number) {
	return CONFIDENCE_LABELS[value] ?? CONFIDENCE_LABELS[2];
}
