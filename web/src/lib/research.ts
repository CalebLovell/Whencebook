import { z } from "zod";
import { proofLevelSchema } from "~/lib/proof.ts";
import { blockSchema, inlineSchema } from "~/lib/story.ts";

// What the research says about one person: the proof levels, research notes
// and To Do notes in Gramps, and the written GPS proofs (../research/proofs)
// that Gramps attaches to them as media.

/** The three questions a proof level answers. */
export const PROOF_QUESTIONS = ["ancestor", "birthplace", "arrival"] as const;
export const proofQuestionSchema = z.enum(PROOF_QUESTIONS);
export type ProofQuestion = z.infer<typeof proofQuestionSchema>;

export const PROOF_QUESTION_LABEL: Record<ProofQuestion, string> = {
	ancestor: "Our ancestor",
	birthplace: "Born abroad",
	arrival: "Arrival",
};

/** Gramps attributes holding each question's level. */
export const PROOF_QUESTION_ATTRIBUTE: Record<ProofQuestion, string> = {
	ancestor: "Ancestor proof",
	birthplace: "Birthplace proof",
	arrival: "Arrival proof",
};

export const gradeSchema = z.object({
	question: proofQuestionSchema,
	level: proofLevelSchema.nullable(),
});
export type Grade = z.infer<typeof gradeSchema>;

export const proofRefSchema = z.object({
	slug: z.string(),
	title: z.string(),
	/** The proof's "Conclusion" section. */
	conclusion: z.array(blockSchema),
	/** Its "Still to do" items: the next steps. */
});
export type ProofRef = z.infer<typeof proofRefSchema>;

export const OPEN_KINDS = ["question", "dateConflict"] as const;
export const openItemSchema = z.object({
	kind: z.enum(OPEN_KINDS),
	text: z.array(inlineSchema),
});
export type OpenItem = z.infer<typeof openItemSchema>;

export const logEntrySchema = z.object({
	/** The note type: "Research", "Proof", "Proof statement" or "Settled". */
	kind: z.string(),
	date: z.string(),
	/** What the note came from, when it says. */
	context: z.string(),
	text: z.array(inlineSchema),
});
export type LogEntry = z.infer<typeof logEntrySchema>;

/** Where the research on a person stands, worked out from the tree. */
export const RESEARCH_STATUSES = [
	"noCase",
	"doubtful",
	"lifeOpen",
	"openEnd",
	"done",
	"collateral",
] as const;
export const researchStatusSchema = z.object({
	kind: z.enum(RESEARCH_STATUSES),
	/** Whose link is only Possible or Unproven: theirs, or someone's below them. */
	doubtfulLink: z.object({ key: z.string(), name: z.string() }).nullable(),
	/** The written case behind their grade. */
	written: z.enum(["proof", "statement", "none"]),
	/** Their life has been researched (the "Life story" tag). */
	lifeResearched: z.boolean(),
	/** The research logs their notes name, newest first. */
	logs: z.array(z.object({ slug: z.string(), title: z.string() })),
	/** How the line goes on above them. */
	lineEnd: z.enum(["parents", "immigrant", "brickWall", "open"]),
	/** Their facts that rest only on the earlier trees, with no record yet. */
	carried: z.number(),
	facts: z.number(),
});
export type ResearchStatus = z.infer<typeof researchStatusSchema>;

export const researchSchema = z.object({
	status: researchStatusSchema,
	grades: z.array(gradeSchema),
	proofs: z.array(proofRefSchema),
	open: z.array(openItemSchema),
	log: z.array(logEntrySchema),
});
export type Research = z.infer<typeof researchSchema>;

export const proofSlugSchema = z
	.string()
	.regex(/^[A-Za-z0-9-]{1,120}$/, "Not a proof.");

export const proofDocSchema = z.object({
	slug: z.string(),
	title: z.string(),
	blocks: z.array(blockSchema),
	/** People the proof is attached to in Gramps. */
	people: z.array(
		z.object({ key: z.string(), name: z.string(), lifespan: z.string() }),
	),
});
export type ProofDoc = z.infer<typeof proofDocSchema>;

/** Every written proof and research log, for the Research page. */
export const researchIndexSchema = z.object({
	proofs: z.array(z.object({ slug: z.string(), title: z.string() })),
	/** Newest first; `date` is "" when the file name has none. */
	logs: z.array(
		z.object({ slug: z.string(), title: z.string(), date: z.string() }),
	),
});
export type ResearchIndex = z.infer<typeof researchIndexSchema>;
