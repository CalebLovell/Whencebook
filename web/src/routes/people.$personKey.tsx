import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
	CalendarX,
	ChevronRight,
	ChevronsDownUp,
	ChevronsUpDown,
	ExternalLink,
	FileImage,
	Files,
	Flag as FlagIcon,
	Heart,
	HeartCrack,
	type LucideIcon,
	Map as MapIcon,
	Network,
	Scale,
	Ship,
	Swords,
	UserRoundX,
	Workflow,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Portrait } from "~/components/ancestor-card.tsx";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { LifeChart } from "~/components/life-chart.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import {
	ChainIcon,
	GraveIcon,
	lineLabel,
} from "~/components/person-badges.tsx";
import { EndFlag, MarkFacts, MarkPin } from "~/components/person-marks.tsx";
import { PictureGrid, PictureLink } from "~/components/picture-grid.tsx";
import { InlineNodes, StoryProse } from "~/components/story-prose.tsx";
import {
	Button,
	ButtonLink,
	ExternalButtonLink,
} from "~/components/ui/button.tsx";
import { Card, CardTitle } from "~/components/ui/card.tsx";
import { Crumbs } from "~/components/ui/crumbs.tsx";
import { ShellBar } from "~/components/ui/shell.tsx";
import type { LifeEvent, PersonDetail, PersonLink } from "~/lib/family.ts";
import { peopleCount } from "~/lib/markers.ts";
import { personKeySchema } from "~/lib/person-key.ts";
import {
	confidenceLabel,
	PROOF_MEANING,
	proofFill,
	proofText,
} from "~/lib/proof.ts";
import { personQuery, prefetchInBrowser } from "~/lib/queries.ts";
import {
	type Grade,
	type OpenItem,
	PROOF_QUESTION_LABEL,
	type ResearchStatus,
} from "~/lib/research.ts";
import { pageTitle } from "~/lib/site.ts";
import { useStructure } from "~/lib/use-structure.ts";
import { cn } from "~/lib/utils.ts";

export const Route = createFileRoute("/people/$personKey")({
	loader: ({ context, params }) => {
		if (personKeySchema.safeParse(params.personKey).success) {
			prefetchInBrowser(context.queryClient, personQuery(params.personKey));
		}
	},
	head: () => ({ meta: [{ title: pageTitle("Person") }] }),
	component: PersonPage,
});

function PersonPage() {
	const { personKey } = Route.useParams();
	const validKey = personKeySchema.safeParse(personKey).success;
	const query = useQuery({ ...personQuery(personKey), enabled: validKey });

	if (validKey && query.isPending) return <PersonShell />;
	if (query.isError) {
		return (
			<PageFrame title="Person">
				<Card>
					<CardError retry={query.refetch} />
				</Card>
			</PageFrame>
		);
	}
	if (!validKey || !query.data) {
		return (
			<PageFrame title="Person">
				<Card>
					<EmptyState icon={UserRoundX} title="No one with that ID">
						The person in the link isn't in any of the trees.
					</EmptyState>
				</Card>
			</PageFrame>
		);
	}
	const person = query.data;
	return (
		<PageFrame bare>
			<div className="animate-fade-in gap-page mx-auto flex w-full max-w-[84rem] flex-col">
				<PersonHero person={person} />
				<div className="gap-page grid items-start xl:grid-cols-[minmax(0,1fr)_22rem]">
					<div className="gap-page flex min-w-0 flex-col">
						<BioCard person={person} />
						<LifeCard person={person} />
						{person.photos.length + person.records.length > 0 ? (
							<PicturesCard person={person} />
						) : null}
						<EventsCard person={person} />
					</div>
					<aside className="gap-page flex min-w-0 flex-col">
						<FamilyCard person={person} />
						<GraveCard person={person} />
					</aside>
				</div>
				<section className="flex flex-col gap-2 pt-4">
					<h2 className="font-display m-0 mb-1 text-xl font-semibold">
						Behind this page
					</h2>
					<HowSureCard person={person} />
					<SourcesFold person={person} />
					<ResearchCard person={person} />
					{person.notes.length > 0 ? <NotesFold person={person} /> : null}
				</section>
			</div>
		</PageFrame>
	);
}

/** "9 Sep 1865 · Kestrel, England" */
function datePlace(event: LifeEvent | undefined) {
	if (!event) return "";
	return [event.date, event.place].filter(Boolean).join(" · ");
}

function findEvent(person: PersonDetail, ...types: string[]) {
	return person.events.find((event) => types.includes(event.type));
}

function openHowSure() {
	const fold = document.getElementById("how-sure");
	if (!(fold instanceof HTMLDetailsElement)) return;
	fold.open = true;
	fold.scrollIntoView({ behavior: "smooth", block: "start" });
}

function PersonHero({ person }: { person: PersonDetail }) {
	const structure = useStructure();
	const born = findEvent(person, "Birth", "Baptism", "Christening");
	const died = findEvent(person, "Death");
	const level = person.ancestorProof;
	return (
		<header className="flex flex-col gap-5 pb-2">
			<Crumbs>
				<Link to="/people">People</Link>
				{person.line ? (
					<Link to="/people" search={{ lines: person.line }}>
						{lineLabel(structure, person.line)}
					</Link>
				) : null}
			</Crumbs>
			<div className="flex flex-col gap-x-8 gap-y-5 sm:flex-row sm:items-start">
				{person.photos[0] ? (
					<PictureLink
						picture={person.photos[0]}
						personKey={person.key}
						className="shrink-0 self-start"
					>
						<Portrait person={person} className="size-28 sm:size-36" />
					</PictureLink>
				) : (
					<Portrait
						person={person}
						className="size-20 text-2xl sm:size-36 sm:text-4xl"
					/>
				)}
				<div className="flex min-w-0 flex-1 flex-col gap-2.5">
					<h1 className="font-display m-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-4xl leading-[1.05] font-medium tracking-[-0.01em] text-balance [overflow-wrap:anywhere] sm:text-5xl">
						{person.name}
						{person.markers.endFlag ? (
							<EndFlag
								endFlag={person.markers.endFlag}
								className="h-6 w-9 shrink-0 shadow-sm"
							/>
						) : null}
					</h1>
					{person.otherNames.length > 0 ? (
						<p className="text-muted m-0">
							Also recorded as {person.otherNames.join(", ")}
						</p>
					) : null}
					<dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
						<dt className="text-muted">Born</dt>
						<dd className="m-0 [overflow-wrap:anywhere]">
							{datePlace(born) || "Not recorded"}
						</dd>
						<dt className="text-muted">Died</dt>
						<dd className="m-0 [overflow-wrap:anywhere]">
							{datePlace(died) || "Not recorded"}
						</dd>
					</dl>
					<MarkFacts
						person={person}
						className="sm:flex-row sm:flex-wrap sm:gap-x-5"
					/>
					<div className="flex flex-wrap items-center gap-2 pt-1">
						{level ? (
							<button
								type="button"
								onClick={openHowSure}
								title={PROOF_MEANING[level]}
								className="border-rule-strong bg-surface hover:border-accent inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium pointer-coarse:h-11"
							>
								<span
									aria-hidden="true"
									className="size-3 rounded-[3px]"
									style={{ background: proofFill(level) }}
								/>
								{level} ancestor
								<span className="text-accent font-normal">Why?</span>
							</button>
						) : null}
						{person.line ? (
							<ButtonLink
								to="/pedigree"
								search={{ root: person.key }}
								icon={Network}
							>
								Their ancestors
							</ButtonLink>
						) : null}
						<ButtonLink
							to="/list"
							search={{ root: person.key }}
							icon={Workflow}
						>
							Their descendants
						</ButtonLink>
						{person.line ? (
							<ButtonLink
								to="/map"
								search={{ lines: person.line }}
								icon={MapIcon}
							>
								Line on the map
							</ButtonLink>
						) : null}
					</div>
				</div>
			</div>
			{person.descent.length > 0 ? (
				<nav
					aria-label="Line of descent"
					className="bg-wash flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl px-4 py-3 text-sm"
				>
					<span className="text-muted mr-1">Down to us</span>
					<span className="font-semibold">{person.shortName}</span>
					{[...person.descent].reverse().map((link) => (
						<span key={link.key} className="flex items-center gap-1.5">
							<ChevronRight
								aria-hidden="true"
								className="text-muted size-3.5"
							/>
							<PersonName link={link} />
						</span>
					))}
				</nav>
			) : null}
		</header>
	);
}

function PersonName({ link }: { link: PersonLink }) {
	return (
		<Link
			to="/people/$personKey"
			params={{ personKey: link.key }}
			className="text-accent underline-offset-2 hover:underline"
		>
			{link.name}
		</Link>
	);
}

function Section({
	title,
	children,
	className,
}: {
	title: string;
	children: ReactNode;
	className?: string;
}) {
	return (
		<Card className={cn("flex flex-col gap-3", className)}>
			<CardTitle>{title}</CardTitle>
			{children}
		</Card>
	);
}

function Muted({ children }: { children: ReactNode }) {
	return <p className="text-muted m-0 text-sm">{children}</p>;
}

/** A folded section below the page's main cards. */
function Fold({
	id,
	title,
	summary,
	children,
}: {
	id?: string;
	title: string;
	summary: ReactNode;
	children: ReactNode;
}) {
	return (
		<details
			id={id}
			className="group border-rule bg-surface shadow-raise open:pb-page scroll-mt-4 rounded-xl border"
		>
			<summary className="px-page hover:bg-wash flex cursor-pointer list-none items-center gap-3 rounded-xl py-3.5 [&::-webkit-details-marker]:hidden">
				<ChevronRight
					aria-hidden="true"
					className="text-muted size-4 shrink-0 transition-transform group-open:rotate-90"
				/>
				<span className="font-display text-ink text-lg font-semibold">
					{title}
				</span>
				<span className="text-muted ml-auto min-w-0 truncate text-sm">
					{summary}
				</span>
			</summary>
			<div className="px-page flex flex-col gap-4 pt-1">{children}</div>
		</details>
	);
}

function LifeCard({ person }: { person: PersonDetail }) {
	const chart = <LifeChart person={person} />;
	return (
		<Section title="Their life at a glance">
			{person.markers.bornYear !== null && person.markers.diedYear !== null ? (
				chart
			) : (
				<Muted>
					A birth and a death year are both needed to draw the life to scale.
				</Muted>
			)}
		</Section>
	);
}

const EVENT_ICON: Record<
	string,
	{ icon: LucideIcon | typeof ChainIcon; tone: string }
> = {
	"Slave schedule": { icon: ChainIcon, tone: "text-enslaver" },
	Marriage: { icon: Heart, tone: "text-review" },
	Divorce: { icon: HeartCrack, tone: "text-muted" },
	Immigration: { icon: Ship, tone: "text-immigrant" },
	Arrival: { icon: Ship, tone: "text-immigrant" },
	Emigration: { icon: Ship, tone: "text-immigrant" },
	Departure: { icon: Ship, tone: "text-immigrant" },
	"Military Service": { icon: Swords, tone: "text-war" },
};

/** A longer list opens on these alone. */
const EVENTS_SHOWN = 10;
const MAIN_EVENTS = new Set([
	"Birth",
	"Baptism",
	"Christening",
	"Marriage",
	"Divorce",
	"Emigration",
	"Departure",
	"Immigration",
	"Arrival",
	"Military Service",
	"Ordination",
	"Slave schedule",
	"Death",
	"Burial",
]);

function EventsCard({ person }: { person: PersonDetail }) {
	const [all, setAll] = useState(false);
	const main = person.events.filter(({ type }) => MAIN_EVENTS.has(type));
	const folds =
		person.events.length > EVENTS_SHOWN && main.length < person.events.length;
	const events = folds && !all ? main : person.events;
	const scansOf = (event: LifeEvent) => [
		...new Set(
			event.sourceNumbers.flatMap(
				(number) => person.sources[number - 1]?.documents ?? [],
			),
		),
	];
	return (
		<Section title="Life events">
			{events.length === 0 ? (
				<Muted>No events are recorded.</Muted>
			) : (
				<ol className="m-0 flex list-none flex-col gap-3 p-0">
					{events.map((event, index) => {
						const look = EVENT_ICON[event.type];
						const Icon = event.type === "Burial" ? null : (look?.icon ?? null);
						return (
							<li
								// biome-ignore lint/suspicious/noArrayIndexKey: events have no stable id here
								key={index}
								className="border-rule grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-t pt-3 first:border-t-0 first:pt-0"
							>
								<span className="text-muted text-sm tabular-nums">
									{event.date || "—"}
								</span>
								<span className="min-w-0 [overflow-wrap:anywhere]">
									<span className="flex items-center gap-1.5 font-medium">
										{Icon ? (
											<Icon
												aria-hidden="true"
												className={cn("size-4 shrink-0", look?.tone)}
											/>
										) : event.type === "Burial" ? (
											<GraveIcon className="text-grave size-4 shrink-0" />
										) : null}
										<span>
											{event.type}
											{event.spouse ? (
												<span className="font-normal"> · {event.spouse}</span>
											) : null}
											{event.sourceNumbers.length > 0 ? (
												<sup className="text-muted ml-0.5 font-normal">
													{event.sourceNumbers.join(",")}
												</sup>
											) : null}
										</span>
									</span>
									{event.place ? (
										<span className="block text-sm">{event.place}</span>
									) : null}
									{event.description ? (
										<span className="text-muted block text-sm">
											{event.description}
										</span>
									) : null}
									<span className="block text-sm">
										<ScanLinks
											documents={scansOf(event)}
											personKey={person.key}
										/>
									</span>
								</span>
							</li>
						);
					})}
				</ol>
			)}
			{folds ? (
				<Button
					icon={all ? ChevronsDownUp : ChevronsUpDown}
					onClick={() => setAll(!all)}
					className="self-start"
				>
					{all
						? "Show the main events only"
						: `Show all ${person.events.length} events`}
				</Button>
			) : null}
		</Section>
	);
}

function GraveCard({ person }: { person: PersonDetail }) {
	const { burial } = person;
	if (!burial) {
		if (person.markers.grave !== "missing") return null;
		return (
			<Section title="Grave">
				<Muted>No burial or Find a Grave record is in the tree yet.</Muted>
			</Section>
		);
	}
	return (
		<Section title="Grave">
			<div className="flex items-start gap-3">
				<span className="bg-grave text-surface mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full">
					<GraveIcon className="size-4" />
				</span>
				<div className="min-w-0 [overflow-wrap:anywhere]">
					<p className="m-0 font-medium">
						{burial.cemetery || burial.place || "Burial recorded"}
					</p>
					{burial.cemetery && burial.place ? (
						<p className="m-0 text-sm">{burial.place}</p>
					) : null}
					{burial.date ? <Muted>Buried {burial.date}</Muted> : null}
					{burial.description && burial.description !== burial.cemetery ? (
						<Muted>{burial.description}</Muted>
					) : null}
					{burial.approximate ? (
						<Muted>Map position is approximate (the town or county).</Muted>
					) : null}
				</div>
			</div>
			<div className="flex flex-wrap gap-2">
				{burial.lat !== null && burial.lng !== null ? (
					<ExternalButtonLink
						href={`https://www.openstreetmap.org/?mlat=${burial.lat}&mlon=${burial.lng}#map=13/${burial.lat}/${burial.lng}`}
						icon={ExternalLink}
					>
						OpenStreetMap
					</ExternalButtonLink>
				) : null}
				{person.line ? (
					<ButtonLink
						to="/map"
						search={{ lines: person.line, view: "graves" }}
						icon={MapIcon}
					>
						Line's graves
					</ButtonLink>
				) : null}
			</div>
		</Section>
	);
}

function PeopleList({ people }: { people: PersonLink[] }) {
	return (
		<ul className="m-0 flex list-none flex-col gap-1.5 p-0">
			{people.map((link) => (
				<li
					key={link.key}
					className="flex items-baseline gap-1.5 text-sm [overflow-wrap:anywhere]"
				>
					{link.direct ? (
						<span
							title="Direct ancestor"
							className="bg-accent size-1.5 shrink-0 translate-y-[-1px] rounded-full"
						>
							<span className="sr-only">Direct ancestor:</span>
						</span>
					) : (
						<span aria-hidden="true" className="size-1.5 shrink-0" />
					)}
					<span className="min-w-0">
						<PersonName link={link} />
						{link.lifespan ? (
							<span className="text-muted tabular-nums"> {link.lifespan}</span>
						) : null}
					</span>
				</li>
			))}
		</ul>
	);
}

function FamilyHeading({ children }: { children: ReactNode }) {
	return <h3 className="text-muted m-0 text-sm font-semibold">{children}</h3>;
}

function FamilyCard({ person }: { person: PersonDetail }) {
	return (
		<Section title="Family">
			<div className="flex flex-col gap-1">
				<FamilyHeading>Parents</FamilyHeading>
				{person.parents.length ? (
					<PeopleList people={person.parents} />
				) : (
					<Muted>Not in the tree yet.</Muted>
				)}
			</div>
			{person.families.map((family, index) => (
				<div
					// biome-ignore lint/suspicious/noArrayIndexKey: families keep their tree order
					key={index}
					className="border-rule flex flex-col gap-1 border-t pt-3"
				>
					<FamilyHeading>
						{person.families.length > 1 ? `Spouse ${index + 1}` : "Spouse"}
					</FamilyHeading>
					{family.spouse ? (
						<PeopleList people={[family.spouse]} />
					) : (
						<Muted>Unknown</Muted>
					)}
					<div className="flex flex-col gap-0.5 pl-3 text-sm">
						<span className="flex items-start gap-1.5">
							<Heart
								aria-hidden="true"
								className="text-review mt-0.5 size-3.5 shrink-0"
							/>
							<span>
								{family.marriage ? (
									<>Married {family.marriage}</>
								) : (
									<span className="text-muted">No marriage record</span>
								)}
							</span>
						</span>
						{family.divorce ? (
							<span className="flex items-start gap-1.5">
								<HeartCrack
									aria-hidden="true"
									className="text-muted mt-0.5 size-3.5 shrink-0"
								/>
								<span>Divorced {family.divorce}</span>
							</span>
						) : null}
					</div>
					{family.children.length ? (
						<>
							<FamilyHeading>
								<span className="mt-2 block">
									Children ({family.children.length})
								</span>
							</FamilyHeading>
							<PeopleList people={family.children} />
						</>
					) : null}
				</div>
			))}
			<EnslavedSection person={person} />
		</Section>
	);
}

/**
 * The people they held in slavery, as the records give them: part of the
 * household, so told on the family card with the rest of it.
 */
function EnslavedSection({ person }: { person: PersonDetail }) {
	const records = person.markers.enslaver;
	if (records.length === 0) return null;
	return (
		<div className="border-rule flex flex-col gap-1 border-t pt-3">
			<FamilyHeading>
				<span className="flex items-center gap-1.5">
					<MarkPin kind="enslaver" />
					Enslaved
				</span>
			</FamilyHeading>
			<ul className="m-0 flex list-none flex-col gap-2 p-0 pl-3 text-sm">
				{records.map((record) => (
					<li
						key={`${record.year}-${record.record}-${record.text}`}
						className="flex flex-col gap-0.5 [overflow-wrap:anywhere]"
					>
						<span className="font-medium">
							{[
								record.year,
								record.count !== null ? peopleCount(record.count) : null,
								record.record,
							]
								.filter(Boolean)
								.join(" · ")}
						</span>
						{record.place ? (
							<span className="text-muted">{record.place}</span>
						) : null}
						{record.text ? <span>{record.text}</span> : null}
					</li>
				))}
			</ul>
		</div>
	);
}

function BioCard({ person }: { person: PersonDetail }) {
	return (
		<Section title="Their story">
			<div className="font-display flex max-w-[68ch] flex-col gap-4 text-lg leading-relaxed">
				{person.bio.map((paragraph) => (
					<p key={paragraph} className="m-0">
						{paragraph}
					</p>
				))}
			</div>
		</Section>
	);
}

function howSureSummary(person: PersonDetail) {
	const { research } = person;
	const parts = [
		person.ancestorProof ?? "Not graded",
		`${person.ancestorSources.length} ${person.ancestorSources.length === 1 ? "source" : "sources"}`,
	];
	if (research.proofs.length)
		parts.push(
			`${research.proofs.length} written ${research.proofs.length === 1 ? "proof" : "proofs"}`,
		);
	return parts.join(" · ");
}

const GRADE_HINT: Record<Grade["question"], string> = {
	ancestor: "That they are our ancestor.",
	birthplace: "That they were born abroad.",
	arrival: "When they came to America.",
};

function GradeTile({ grade }: { grade: Grade }) {
	const { level } = grade;
	return (
		<div
			className="flex min-w-0 flex-col gap-0.5 rounded-md px-3 py-2"
			style={
				level
					? { background: proofFill(level), color: proofText(level) }
					: {
							background: "var(--wash)",
							boxShadow: "inset 0 0 0 1px var(--rule-strong)",
						}
			}
		>
			<p className="m-0 text-xs opacity-80">
				{PROOF_QUESTION_LABEL[grade.question]}
			</p>
			<p className="font-display m-0 text-lg leading-tight font-semibold">
				{level ?? "Not graded"}
			</p>
			<p className="m-0 text-sm opacity-90">{GRADE_HINT[grade.question]}</p>
		</div>
	);
}

const OPEN_LABEL: Record<
	OpenItem["kind"],
	{ label: string; icon: LucideIcon; className: string }
> = {
	question: {
		label: "Open question",
		icon: FlagIcon,
		className: "text-review",
	},
	dateConflict: {
		label: "Date conflict",
		icon: CalendarX,
		className: "text-review",
	},
};

function HowSureCard({ person }: { person: PersonDetail }) {
	const { research } = person;
	const evidence = person.sources.filter((source) =>
		person.ancestorSources.includes(source.number),
	);
	const ancestorGrade = research.grades.find(
		(grade) => grade.question === "ancestor",
	);
	return (
		<Fold
			id="how-sure"
			title="How sure we are"
			summary={howSureSummary(person)}
		>
			<Link to="/proof" className="text-accent w-fit text-sm">
				What the levels mean
			</Link>

			{research.grades.length > 0 ? (
				<div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,14rem))]">
					{research.grades.map((grade) => (
						<GradeTile key={grade.question} grade={grade} />
					))}
				</div>
			) : (
				<Muted>Not a direct ancestor, so not graded.</Muted>
			)}
			{ancestorGrade?.level ? (
				<Muted>{PROOF_MEANING[ancestorGrade.level]}</Muted>
			) : null}

			{ancestorGrade ? (
				<SubSection title="Evidence they are our ancestor">
					{evidence.length > 0 ? (
						<ol className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
							{evidence.map((source) => (
								<li key={source.number} className="[overflow-wrap:anywhere]">
									<span className="text-muted">[{source.number}]</span>{" "}
									{source.page || source.title}{" "}
									<span className="border-rule text-muted rounded-full border px-1.5 text-xs whitespace-nowrap">
										{confidenceLabel(source.confidence)}
									</span>{" "}
									<ScanLinks
										documents={source.documents}
										personKey={person.key}
									/>
								</li>
							))}
						</ol>
					) : (
						<Muted>No source is attached to this link yet.</Muted>
					)}
				</SubSection>
			) : null}

			{research.proofs.map((proof) => (
				<SubSection key={proof.slug} title="What the written proof found">
					<p className="m-0 text-sm font-medium">
						<Link
							to="/proofs/$slug"
							params={{ slug: proof.slug }}
							className="text-accent"
						>
							{proof.title}
						</Link>
					</p>
					{proof.conclusion.length > 0 ? (
						<StoryProse blocks={proof.conclusion} compact />
					) : (
						<Muted>The proof has no conclusion section yet.</Muted>
					)}
				</SubSection>
			))}
			{research.proofs.length === 0 && research.grades.length > 0 ? (
				<Muted>
					No written proof covers {person.shortName} yet; the grades above come
					from a quicker look at the sources.
				</Muted>
			) : null}
		</Fold>
	);
}

const STATUS_LABEL: Record<ResearchStatus["kind"], string> = {
	noCase: "Link not written up",
	doubtful: "Link in doubt",
	lifeOpen: "Life not researched yet",
	openEnd: "Line end not decided",
	done: "Done",
	collateral: "Relative off the line",
};

const LINE_END: Record<ResearchStatus["lineEnd"], string> = {
	parents: "Goes on to their parents",
	immigrant: "Ends here: the immigrant",
	brickWall: "Ends here: a brick wall",
	open: "Not decided",
};

/**
 * Where the research on this person stands: the written case for their link,
 * whether their life has been researched, the facts still resting on earlier
 * trees, and the open leads (the To Do notes).
 */
function ResearchCard({ person }: { person: PersonDetail }) {
	const { research } = person;
	const { status } = research;
	const who =
		status.doubtfulLink && status.doubtfulLink.key !== person.key ? (
			<Link
				to="/people/$personKey"
				params={{ personKey: status.doubtfulLink.key }}
				className="text-accent"
			>
				{status.doubtfulLink.name}
			</Link>
		) : null;
	const meaning: Record<ResearchStatus["kind"], ReactNode> = {
		noCase: "Nobody has written up why they belong in the line yet.",
		doubtful: who ? (
			<>
				The link of {who}, below them in the line, is only Possible or Unproven,
				so everyone above it is in doubt too.
			</>
		) : (
			"Their own link is only Possible or Unproven. The open leads say what could settle it."
		),
		lifeOpen:
			"Their link is written up. Their life hasn't been researched yet.",
		openEnd:
			"Their life is researched, but no parents are recorded and the line isn't marked as ending here.",
		done: "Their link is written up, their life is researched, and the line goes on or ends here.",
		collateral:
			"Not a direct ancestor: kept as evidence, with names, dates and sources only.",
	};
	const written =
		status.written === "proof"
			? "Written proof"
			: status.written === "statement"
				? "Proof statement"
				: "Not written yet";
	return (
		<Fold title="Research" summary={STATUS_LABEL[status.kind]}>
			<p className="[&_a]:text-accent m-0 text-sm">{meaning[status.kind]}</p>
			<dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
				{status.kind !== "collateral" ? (
					<>
						<dt className="text-muted">Our ancestor</dt>
						<dd className="m-0">
							{person.ancestorProof ?? "Not graded"} · {written}
						</dd>
						<dt className="text-muted">Line above</dt>
						<dd className="m-0">{LINE_END[status.lineEnd]}</dd>
					</>
				) : null}
				<dt className="text-muted">Life</dt>
				<dd className="m-0">
					{status.lifeResearched
						? "Researched"
						: status.kind === "collateral"
							? "Not done for relatives off the line"
							: "Not yet"}
				</dd>
				<dt className="text-muted">Facts with no record</dt>
				<dd className="m-0">
					{status.carried === 0
						? `None of ${status.facts}`
						: `${status.carried} of ${status.facts}, carried over from the earlier trees`}
				</dd>
				{status.logs.length > 0 ? (
					<>
						<dt className="text-muted">Research logs</dt>
						<dd className="m-0 flex flex-col gap-0.5">
							{status.logs.map((log) => (
								<Link
									key={log.slug}
									to="/logs/$slug"
									params={{ slug: log.slug }}
									className="text-accent"
								>
									{log.title}
								</Link>
							))}
						</dd>
					</>
				) : null}
			</dl>
			<SubSection title={`Open leads (${research.open.length})`}>
				{research.open.length === 0 ? (
					<Muted>No open leads are noted for {person.shortName}.</Muted>
				) : (
					<ul className="m-0 flex list-none flex-col gap-2 p-0">
						{research.open.map((item, index) => {
							const { label, icon: Icon, className } = OPEN_LABEL[item.kind];
							return (
								<li
									// biome-ignore lint/suspicious/noArrayIndexKey: built fresh from the files, never reordered
									key={index}
									className="flex gap-2 text-sm [overflow-wrap:anywhere]"
								>
									<Icon
										aria-hidden="true"
										className={`mt-0.5 size-4 shrink-0 ${className}`}
									/>
									<span className="[&_a]:text-accent min-w-0">
										<span className={`font-medium ${className}`}>{label}:</span>{" "}
										<InlineNodes nodes={item.text} />
									</span>
								</li>
							);
						})}
					</ul>
				)}
			</SubSection>

			{research.log.length > 0 ? (
				<details className="group border-rule border-t pt-3">
					<summary className="text-muted cursor-pointer text-sm font-semibold">
						Research log ({research.log.length}{" "}
						{research.log.length === 1 ? "note" : "notes"})
					</summary>
					<ol className="m-0 mt-3 flex list-none flex-col gap-3 p-0">
						{research.log.map((entry, index) => (
							<li
								// biome-ignore lint/suspicious/noArrayIndexKey: notes keep their order
								key={index}
								className="[&_a]:text-accent flex flex-col gap-0.5 text-sm [overflow-wrap:anywhere]"
							>
								<span className="text-muted text-xs">
									{[entry.date, entry.kind, entry.context]
										.filter(Boolean)
										.join(" · ")}
								</span>
								<span>
									<InlineNodes nodes={entry.text} />
								</span>
							</li>
						))}
					</ol>
				</details>
			) : null}
		</Fold>
	);
}

function SubSection({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<div className="border-rule flex flex-col gap-2 border-t pt-3">
			<h3 className="text-muted m-0 flex items-center gap-1.5 text-sm font-semibold">
				{title === "What the written proof found" ? (
					<Scale aria-hidden="true" className="size-3.5" />
				) : null}
				{title}
			</h3>
			{children}
		</div>
	);
}

function NotesFold({ person }: { person: PersonDetail }) {
	return (
		<Fold title="Notes" summary={`${person.notes.length}`}>
			{person.notes.map((note, index) => (
				<p
					// biome-ignore lint/suspicious/noArrayIndexKey: notes keep their tree order
					key={index}
					className="m-0 text-sm [overflow-wrap:anywhere] whitespace-pre-line"
				>
					{note.text}
				</p>
			))}
		</Fold>
	);
}

const RECORDS_SHOWN = 12;

function PicturesCard({ person }: { person: PersonDetail }) {
	const { photos, records } = person;
	const total = photos.length + records.length;
	return (
		<Section title="Photos and documents">
			{photos.length > 0 ? (
				<PictureGrid pictures={photos} person={person} />
			) : null}
			{records.length > 0 ? (
				<SubSection title={`Records about them (${records.length})`}>
					<PictureGrid
						pictures={records.slice(0, RECORDS_SHOWN)}
						person={person}
					/>
				</SubSection>
			) : null}
			{records.length > RECORDS_SHOWN ? (
				<ButtonLink
					to="/documents"
					search={{ person: person.key }}
					icon={Files}
					className="w-fit"
				>
					All {total} documents
				</ButtonLink>
			) : null}
		</Section>
	);
}

/** Links to the scans of one source. */
function ScanLinks({
	documents,
	personKey,
}: {
	documents: string[];
	personKey: string;
}) {
	return documents.map((id, index) => (
		<Link
			key={id}
			to="/documents/$objectId"
			params={{ objectId: id }}
			search={{ person: personKey }}
			className="text-accent mr-3 inline-flex items-center gap-1"
		>
			<FileImage aria-hidden="true" className="size-3.5" />
			{documents.length > 1 ? `See scan ${index + 1}` : "See the scan"}
		</Link>
	));
}

function SourcesFold({ person }: { person: PersonDetail }) {
	return (
		<Fold title="Sources" summary={`${person.sources.length}`}>
			{person.sources.length === 0 ? (
				<Muted>No sources are cited.</Muted>
			) : (
				<ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-sm">
					{person.sources.map((source) => (
						<li key={source.number} className="[overflow-wrap:anywhere]">
							{source.title}
							<span className="border-rule text-muted ml-1.5 rounded-full border px-1.5 text-xs whitespace-nowrap">
								{confidenceLabel(source.confidence)}
							</span>
							{source.page ? (
								<span className="text-muted block">{source.page}</span>
							) : null}
							<ScanLinks documents={source.documents} personKey={person.key} />
						</li>
					))}
				</ol>
			)}
		</Fold>
	);
}

function PersonShell() {
	return (
		<PageFrame bare>
			<div
				role="status"
				aria-busy="true"
				aria-label="Loading"
				className="gap-page mx-auto flex w-full max-w-[84rem] flex-col"
			>
				<ShellBar className="h-5 w-40" />
				<div className="flex flex-col gap-x-8 gap-y-5 pb-4 sm:flex-row">
					<ShellBar className="size-28 shrink-0 rounded-full sm:size-36" />
					<div className="flex min-w-0 flex-1 flex-col gap-3">
						<ShellBar className="h-12 w-[28rem] max-w-full" />
						<ShellBar className="h-5 w-72 max-w-full" />
						<ShellBar className="h-5 w-64 max-w-full" />
						<ShellBar className="h-9 w-96 max-w-full" />
					</div>
				</div>
				<div className="gap-page grid items-start xl:grid-cols-[minmax(0,1fr)_22rem]">
					{[0, 1].map((column) => (
						<Card key={column} className="flex flex-col gap-3">
							<ShellBar className="h-6 w-40" />
							<ShellBar className="h-4 w-full" />
							<ShellBar className="h-4 w-full" />
							<ShellBar className="h-4 w-3/4" />
						</Card>
					))}
				</div>
			</div>
		</PageFrame>
	);
}
