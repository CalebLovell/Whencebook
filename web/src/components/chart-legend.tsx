import type { ReactNode } from "react";
import { Flag } from "~/components/person-marks.tsx";
import { PROOF_LEVELS, PROOF_MEANING, proofFill } from "~/lib/proof.ts";

const FLAGS = [
	{ flag: "England", meaning: "Immigrant: the country they left" },
	{
		flag: "England",
		faded: true,
		meaning: "Immigrant whose birthplace is unproven",
	},
	{ flag: "", meaning: "Immigrant, country not known" },
	{
		flag: "English red ensign",
		meaning: "Line stops in the colonies: the colony's flag of the day",
	},
	{ flag: "Brick wall", meaning: "Line stops here: parents not found" },
];

function Entry({ sign, children }: { sign: ReactNode; children: ReactNode }) {
	return (
		<li className="flex items-start gap-2.5">
			<span className="flex h-5 w-6 shrink-0 items-center justify-center">
				{sign}
			</span>
			<span>{children}</span>
		</li>
	);
}

function Part({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-2">
			<h2 className="m-0 font-display font-semibold text-base">{title}</h2>
			<ul className="m-0 flex list-none flex-col gap-1.5 p-0">{children}</ul>
		</section>
	);
}

/** What everything on the family tree means. Colored by country, the page names the colors itself. */
export function ChartKey({ byCountry }: { byCountry: boolean }) {
	return (
		<div className="flex flex-col gap-5 text-sm leading-snug">
			{byCountry ? null : (
				<Part title="Color: how sure we are">
					{PROOF_LEVELS.map((level) => (
						<Entry
							key={level}
							sign={
								<span
									className="size-4 rounded"
									style={{ background: proofFill(level) }}
								/>
							}
						>
							<strong>{level}.</strong>{" "}
							<span className="text-muted">{PROOF_MEANING[level]}</span>
						</Entry>
					))}
					<Entry
						sign={
							<span className="size-4 rounded border border-rule-strong border-dashed" />
						}
					>
						<strong>Not found yet.</strong>{" "}
						<span className="text-muted">A parent nobody has traced.</span>
					</Entry>
				</Part>
			)}
			<Part title="Flags: where a line ends">
				{FLAGS.map(({ flag, faded, meaning }) => (
					<Entry
						key={meaning}
						sign={
							<Flag
								country={flag}
								aria-hidden="true"
								className={faded ? "h-4 w-6 opacity-40" : "h-4 w-6"}
							/>
						}
					>
						{meaning}
					</Entry>
				))}
			</Part>
		</div>
	);
}
