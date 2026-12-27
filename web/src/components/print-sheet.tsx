import { Church, Flag as FlagIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Flag } from "~/components/person-marks.tsx";
import type { Markers } from "~/lib/markers.ts";
import type { ProofLevel } from "~/lib/proof.ts";
import { cn } from "~/lib/utils.ts";

/**
 * Pieces shared by the printed binder's pages (`/print/...`): a letter sheet,
 * the black-ink marks and the outline that says how sure we are.
 */

export const PRINT_FONT = '"Fira Sans Condensed", "Arial Narrow", sans-serif';

/** One sheet of letter paper; on screen, a page on a grey desk. */
export function PrintStyles({
	orientation,
	flow = false,
}: {
	orientation: "landscape" | "portrait";
	/** Content that runs on over as many pages as it needs, in a `.flow` box. */
	flow?: boolean;
}) {
	const [w, h] = orientation === "landscape" ? [11, 8.5] : [8.5, 11];
	return (
		<style>{`
@page { size: letter ${orientation}; margin: ${flow ? "0.5in 0.5in 0.55in" : "0"}; }
.flow { width: ${w - 1}in; margin: 24px auto; padding: 0.5in; background: #fff; }
@media print { .flow { width: auto; margin: 0; padding: 0; } }
html, body { background: #9a958e; }
body { margin: 0; color: #000; font-family: ${PRINT_FONT}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { position: relative; width: ${w}in; height: ${h}in; margin: 24px auto; background: #fff; overflow: hidden; box-sizing: border-box; }
@media print {
	html, body { background: #fff; }
	.sheet { margin: 0; }
	.sheet + .sheet { break-before: page; }
}
`}</style>
	);
}

/** How sure we are, as a box's outline: solid when Proven (or not graded). */
export function proofOutline(level: ProofLevel | null): CSSProperties {
	if (level === "Probable") return { borderStyle: "dashed" };
	if (level === "Possible" || level === "Unproven")
		return { borderStyle: "dotted", borderWidth: 1.6 };
	return { borderStyle: "solid" };
}

export const PROOF_KEY: { level: ProofLevel; text: string }[] = [
	{ level: "Proven", text: "Proven" },
	{ level: "Probable", text: "Probable: the evidence is indirect" },
	{ level: "Possible", text: "Possible: thin evidence, such as a family tree" },
	{ level: "Unproven", text: "Unproven (name in italics): a claim only" },
];

/** "Columbiana, Shelby, Alabama, USA" as "Columbiana, Alabama". */
export function shortPlace(place: string) {
	const parts = place
		.split(",")
		.map((part) => part.trim())
		.filter(
			(part) =>
				part &&
				!/^(USA|United States( of America)?|Colonial America)$/.test(part),
		);
	if (parts.length <= 2) return parts.join(", ");
	return `${parts[0]}, ${parts[parts.length - 1]}`;
}

export function years(born: string, died: string) {
	const clean = (text: string) =>
		text
			.replace(/^abt /, "c.")
			.replace(/^bef /, "bef. ")
			.replace(/^aft /, "aft. ");
	if (born && died) return `${clean(born)}–${clean(died)}`;
	if (born) return `b. ${clean(born)}`;
	if (died) return `d. ${clean(died)}`;
	return "";
}

/** An immigrant's flag and where they came from: "England · arr. 1719". */
export function OriginMark({
	markers,
	className,
}: {
	markers: Markers;
	className?: string;
}) {
	const origin = markers.origin;
	const country = origin?.country || "Abroad";
	const arrived =
		origin?.arrived != null
			? ` · ${origin.arrivedBy ? "here by" : "arr."} ${origin.arrived}`
			: "";
	return (
		<span className={cn("inline-flex items-center gap-[3px]", className)}>
			<Flag
				country={origin?.country ?? ""}
				aria-hidden="true"
				className="h-[8px] w-[12px] shrink-0 outline outline-[0.5px] outline-black"
			/>
			<span>
				{country}
				{arrived}
			</span>
		</span>
	);
}

/** A church and the word: "Minister", or the church alone. */
export function MinisterMark({ words }: { words: boolean }) {
	return (
		<span className="inline-flex items-center gap-[2px]">
			<Church className="size-[10px] shrink-0" strokeWidth={2.4} />
			{words ? <span>Minister</span> : null}
		</span>
	);
}

/** The key at the foot of a page: outlines and marks. */
export function PrintKey({
	className,
	children,
}: {
	className?: string;
	children?: ReactNode;
}) {
	return (
		<div
			className={cn(
				"flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]",
				className,
			)}
		>
			<span className="font-semibold">How sure we are:</span>
			{PROOF_KEY.map(({ level, text }) => (
				<span key={level} className="inline-flex items-center gap-1">
					<span
						className="inline-block h-[10px] w-[18px] border border-black"
						style={proofOutline(level)}
					/>
					{text}
				</span>
			))}
			<span className="inline-flex items-center gap-1">
				<FlagIcon className="size-[10px]" strokeWidth={2.4} />
				Immigrant: the flag of the country they left
			</span>
			<span className="inline-flex items-center gap-1">
				<Church className="size-[10px]" strokeWidth={2.4} />
				Minister
			</span>
			{children}
		</div>
	);
}
