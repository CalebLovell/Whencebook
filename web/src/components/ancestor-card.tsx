import { Link } from "@tanstack/react-router";
import { Heart, HeartCrack, Ship, Swords } from "lucide-react";
import type { ReactNode } from "react";
import { lineLabel, ProofTag } from "~/components/person-badges.tsx";
import { MarkFacts } from "~/components/person-marks.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import { Tip } from "~/components/ui/tip.tsx";
import { lifespan } from "~/lib/dates.ts";
import type { PersonSummary } from "~/lib/family.ts";
import { type Markers, serviceLabel } from "~/lib/markers.ts";
import { useStructure } from "~/lib/use-structure.ts";

const CARD_CLASS =
	"relative flex h-full flex-col rounded-xl border border-rule bg-surface p-4 text-ink no-underline shadow-raise";

function initialsOf(shortName: string) {
	return shortName
		.split(" ")
		.filter(Boolean)
		.map((part) => part[0])
		.slice(0, 2)
		.join("")
		.toUpperCase();
}

/** A round portrait: the photo, or the person's initials. */
export function Portrait({
	person,
	className = "size-12",
}: {
	person: Pick<PersonSummary, "photo" | "name" | "shortName">;
	className?: string;
}) {
	if (person.photo) {
		return (
			<img
				src={`${person.photo}?thumb`}
				alt={person.name}
				loading="lazy"
				decoding="async"
				className={`${className} ring-rule-strong shrink-0 rounded-full object-cover object-top ring-1`}
			/>
		);
	}
	return (
		<span
			role="img"
			aria-label={`No photo of ${person.name}`}
			className={`${className} bg-wash font-display text-muted ring-rule flex shrink-0 items-center justify-center rounded-full ring-1`}
		>
			<span aria-hidden="true">{initialsOf(person.shortName)}</span>
		</span>
	);
}

interface Mark {
	year: number;
	label: string;
	short: string;
	icon: ReactNode;
}

function marksOnTimeline(markers: Markers, service: boolean): Mark[] {
	const marks: Mark[] = [];
	for (const union of markers.unions) {
		if (union.year === null) continue;
		const divorced = union.kind === "divorced";
		marks.push({
			year: union.year,
			label: `${divorced ? "Divorced" : "Married"}${union.spouse ? ` ${union.spouse}` : ""}`,
			short: String(union.year),
			icon: divorced ? (
				<HeartCrack className="text-muted size-3" />
			) : (
				<Heart className="text-review/70 size-3 fill-current" />
			),
		});
	}
	if (markers.origin?.arrived) {
		marks.push({
			year: markers.origin.arrived,
			label: markers.origin.arrivedBy
				? "First record in America"
				: `Arrived${markers.origin.country ? ` from ${markers.origin.country}` : ""}`,
			short: `${markers.origin.arrivedBy ? "by " : ""}${markers.origin.arrived}`,
			icon: <Ship className="text-immigrant size-3" />,
		});
	}
	for (const served of service ? markers.service : []) {
		if (served.year === null) continue;
		marks.push({
			year: served.year,
			label: serviceLabel(served),
			short: String(served.year),
			icon: <Swords className="text-war size-3" />,
		});
	}
	return marks.sort((a, b) => a.year - b.year);
}

/**
 * Birth to death as one line, with marriages, divorces, arrival and war
 * service placed where they fall and their years beneath. Falls back to the
 * plain lifespan when either end is unknown.
 */
export function LifeTimeline({
	person,
	service = true,
}: {
	person: Pick<PersonSummary, "born" | "died" | "markers">;
	/** Whether war service is on it: not on the People grid. */
	service?: boolean;
}) {
	const { bornYear, diedYear } = person.markers;
	const text = lifespan(person.born, person.died) || "Dates unknown";
	if (bornYear === null || diedYear === null || diedYear <= bornYear) {
		return <p className="text-muted m-0 h-9 text-sm leading-9">{text}</p>;
	}
	const marks = marksOnTimeline(person.markers, service).filter(
		(mark) => mark.year >= bornYear && mark.year <= diedYear,
	);
	const fraction = (year: number) => (year - bornYear) / (diedYear - bornYear);
	let lastLabel = 0.1;
	const labelled = marks.map((mark) => {
		const at = fraction(mark.year);
		const show = at - lastLabel >= 0.18 && at <= 0.82;
		if (show) lastLabel = at;
		return { ...mark, at, show };
	});
	return (
		<div className="flex h-9 flex-col justify-center">
			<div className="relative mx-1.5 h-4">
				<span className="bg-rule-strong absolute inset-x-0 top-1/2 h-px -translate-y-1/2" />
				<span className="bg-muted absolute top-1/2 left-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" />
				<span className="bg-ink absolute top-1/2 right-0 size-2 translate-x-1/2 -translate-y-1/2 rounded-full" />
				{labelled.map((mark, index) => (
					<span
						// biome-ignore lint/suspicious/noArrayIndexKey: marks can repeat
						key={index}
						className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
						style={{ left: `${mark.at * 100}%` }}
					>
						<Tip text={`${mark.label}, ${mark.year}`}>
							<span
								aria-hidden="true"
								className="bg-surface flex size-4 items-center justify-center rounded-full"
							>
								{mark.icon}
							</span>
						</Tip>
					</span>
				))}
			</div>
			<p className="text-muted relative m-0 flex h-4 justify-between text-xs tabular-nums">
				<span>{person.born}</span>
				{labelled.map((mark, index) =>
					mark.show ? (
						<span
							// biome-ignore lint/suspicious/noArrayIndexKey: marks can repeat
							key={index}
							aria-hidden="true"
							className="absolute -translate-x-1/2 text-[11px]"
							style={{ left: `calc(0.375rem + ${mark.at} * (100% - 0.75rem))` }}
						>
							{mark.short}
						</span>
					) : null,
				)}
				<span className="sr-only">
					{marks.map((mark) => `${mark.label} ${mark.year}`).join(", ")}
				</span>
				<span>{person.died}</span>
			</p>
		</div>
	);
}

export function AncestorCard({
	person,
	showLine,
}: {
	person: PersonSummary;
	/** Names their line, where the cards around it aren't all from one. */
	showLine: boolean;
}) {
	const structure = useStructure();
	return (
		<Link
			to="/people/$personKey"
			params={{ personKey: person.key }}
			className={`${CARD_CLASS} hover:border-accent hover:shadow-float gap-2.5 transition-[border-color,box-shadow] max-sm:p-3`}
		>
			<div className="flex min-h-14 items-center gap-3 max-sm:min-h-12">
				<Portrait person={person} className="size-14 text-lg max-sm:size-12" />
				<div className="min-w-0">
					<h3 className="font-display m-0 line-clamp-2 text-lg leading-tight font-semibold [overflow-wrap:anywhere]">
						{person.name}
					</h3>
					<p className="text-muted m-0 truncate text-sm sm:hidden">
						{[lifespan(person.born, person.died), person.birthPlace]
							.filter(Boolean)
							.join(" · ") || "Dates unknown"}
					</p>
					{showLine ? (
						<p className="text-muted m-0 truncate text-sm">
							{lineLabel(structure, person.line)}
						</p>
					) : null}
				</div>
			</div>
			<div className="flex flex-1 flex-col gap-2.5 max-sm:hidden">
				<LifeTimeline person={person} service={false} />
				<p className="m-0 truncate text-sm" title={person.birthPlace}>
					{person.birthPlace ? (
						<>
							<span className="text-muted">Born in </span>
							{person.birthPlace}
						</>
					) : (
						<span className="text-muted">Birthplace not known</span>
					)}
				</p>
				<MarkFacts person={person} compact />
				<ProofTag
					person={person}
					className="border-rule mt-auto border-t pt-2.5"
				/>
			</div>
		</Link>
	);
}

export function AncestorCardShell() {
	return (
		<div aria-hidden="true" className={`${CARD_CLASS} gap-3`}>
			<div className="flex items-center gap-3">
				<ShellBar className="size-14 shrink-0 rounded-full" />
				<div className="flex flex-1 flex-col gap-1.5">
					<ShellBar className="h-5 w-4/5" />
					<ShellBar className="h-3.5 w-20" />
				</div>
			</div>
			<ShellBar className="my-2 h-4 w-full" />
			<ShellBar className="h-4 w-3/4" />
			<ShellBar className="mt-6 h-4 w-24" />
		</div>
	);
}
