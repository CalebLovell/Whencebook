import { BookOpenText } from "lucide-react";
import type { PersonSummary } from "~/lib/family.ts";
import { type LineId, lineInfo, type Structure } from "~/lib/lines.ts";
import { PROOF_MEANING, proofFill } from "~/lib/proof.ts";
import { cn } from "~/lib/utils.ts";

/** "Ashgrove line", or "Tolliver line · by marriage". */
export function lineLabel(structure: Structure, line: LineId | null) {
	const info = line ? lineInfo(structure, line) : undefined;
	if (!info) return "";
	const family = structure.families.find((f) => f.id === info.family);
	return family?.note === "By marriage"
		? `${info.name} line · by marriage`
		: `${info.name} line`;
}

/**
 * How sure we are that this person is our ancestor, in words beside the colour
 * the charts give them. Nothing for people who aren't direct ancestors.
 */
export function ProofTag({
	person,
	className,
}: {
	person: Pick<PersonSummary, "ancestorProof" | "lifeStory">;
	className?: string;
}) {
	const level = person.ancestorProof;
	if (!level) return null;
	return (
		<p
			title={PROOF_MEANING[level]}
			className={cn("m-0 flex items-center gap-1.5 text-sm", className)}
		>
			<span
				aria-hidden="true"
				className="size-3 shrink-0 rounded-[3px]"
				style={{ background: proofFill(level) }}
			/>
			{level}
			{person.lifeStory ? (
				<LifeStoryMark className="ml-auto text-muted" />
			) : null}
		</p>
	);
}

/**
 * "Life story" beside the grade: the full life story is
 * written (the Life story tag in Gramps). On the family tree the Life stories
 * filter picks them out instead.
 */
export function LifeStoryMark({ className }: { className?: string }) {
	return (
		<span
			title="Life story written"
			className={cn("flex shrink-0 items-center gap-1", className)}
		>
			<BookOpenText aria-hidden="true" className="size-[1.1em]" />
			Life story
		</span>
	);
}

/** A small headstone: lucide has no grave icon. */
export function GraveIcon({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={2}
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
		>
			<path d="M6 21V10a6 6 0 0 1 12 0v11" />
			<path d="M3 21h18" />
			<path d="M12 9v6M9.5 11.5h5" />
		</svg>
	);
}

/**
 * Chain links, for people who enslaved others: lucide's link icon reads as a
 * web link, so this one is drawn as a chain.
 */
export function ChainIcon({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={2}
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
		>
			<g transform="rotate(-40 12 12)">
				<rect x="0.5" y="8" width="8.5" height="8" rx="4" />
				<rect x="6" y="10.25" width="12" height="3.5" rx="1.75" />
				<rect x="15" y="8" width="8.5" height="8" rx="4" />
			</g>
		</svg>
	);
}
