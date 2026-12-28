import { Church, Swords } from "lucide-react";
import type { ReactNode, SVGProps } from "react";
import { ChainIcon, GraveIcon } from "~/components/person-badges.tsx";
import { ReligionSymbol } from "~/components/religion-symbols.tsx";
import type { PersonSummary } from "~/lib/family.ts";
import {
	arrivalText,
	enslaverLine,
	type Markers,
	RELIGION_LABEL,
	serviceLabel,
} from "~/lib/markers.ts";
import { cn } from "~/lib/utils.ts";

type FlagDrawing = () => ReactNode;

const stripes = (direction: "h" | "v", colors: string[]): FlagDrawing =>
	// biome-ignore lint/correctness/noComponentHookFactories: called once for each flag, when this file loads
	function Stripes() {
		const size = (direction === "h" ? 20 : 30) / colors.length;
		return colors.map((color, index) => (
			<rect
				key={color}
				x={direction === "v" ? index * size : 0}
				y={direction === "h" ? index * size : 0}
				width={direction === "v" ? size : 30}
				height={direction === "h" ? size : 20}
				fill={color}
			/>
		));
	};

const saltire = (ground: string, cross: string): FlagDrawing =>
	// biome-ignore lint/correctness/noComponentHookFactories: called once for each flag, when this file loads
	function Saltire() {
		return (
			<>
				<rect width={30} height={20} fill={ground} />
				<path d="M0,0L30,20M30,0L0,20" stroke={cross} strokeWidth={4} />
			</>
		);
	};

/** The red ensign: a red field with the given canton in the upper hoist. */
const redEnsign = (Canton: FlagDrawing): FlagDrawing =>
	function RedEnsign() {
		return (
			<>
				<rect width={30} height={20} fill="#c8102e" />
				<Canton />
			</>
		);
	};

/** St George's cross on white, in the canton (15 × 10). */
function StGeorgeCanton() {
	return (
		<>
			<rect width={15} height={10} fill="#fff" />
			<rect x={6.25} width={2.5} height={10} fill="#c8102e" />
			<rect y={3.75} width={15} height={2.5} fill="#c8102e" />
		</>
	);
}

/** The 1606 union of England and Scotland, in the canton. */
function UnionCanton() {
	return (
		<>
			<rect width={15} height={10} fill="#012169" />
			<path d="M0,0L15,10M15,0L0,10" stroke="#fff" strokeWidth={2} />
			<rect x={5.75} width={3.5} height={10} fill="#fff" />
			<rect y={3.25} width={15} height={3.5} fill="#fff" />
			<rect x={6.5} width={2} height={10} fill="#c8102e" />
			<rect y={4} width={15} height={2} fill="#c8102e" />
		</>
	);
}

/** The Calvert arms: paly of six gold and black, a bend counterchanged. */
function Calvert() {
	const colors = ["#e4a21b", "#111"];
	const k = 20 / 30;
	return Array.from({ length: 6 }, (_, index) => {
		const a = index * 5;
		const b = a + 5;
		return (
			<g key={a}>
				<rect x={a} width={5} height={20} fill={colors[index % 2]} />
				<path
					d={`M${a},${k * a - 3.5}L${b},${k * b - 3.5}L${b},${k * b + 3.5}L${a},${k * a + 3.5}Z`}
					fill={colors[(index + 1) % 2]}
				/>
			</g>
		);
	});
}

/** The end of a line no one has got past: a flag made of bricks. */
function BrickWall() {
	return (
		<>
			<rect width={30} height={20} fill="#b4583c" />
			<path
				d="M0,5H30M0,10H30M0,15H30M7.5,0V5M22.5,0V5M0,5V10M15,5V10M7.5,10V15M22.5,10V15M15,15V20"
				stroke="#e8dccb"
				strokeWidth={1.1}
			/>
		</>
	);
}

const FLAGS: Record<string, FlagDrawing> = {
	"English red ensign": redEnsign(StGeorgeCanton),
	"British red ensign": redEnsign(UnionCanton),
	"New England ensign": redEnsign(function NewEnglandCanton() {
		return (
			<>
				<StGeorgeCanton />
				<path d="M3.1,0.6L1.2,3.4H5Z" fill="#1f6b2a" />
				<rect x={2.7} y={3.3} width={0.8} height={0.4} fill="#5b3a1a" />
			</>
		);
	}),
	"Calvert banner": Calvert,
	"New Netherland": stripes("h", ["#f0791f", "#fff", "#21468b"]),
	"Brick wall": BrickWall,
	England: () => (
		<>
			<rect width={30} height={20} fill="#fff" />
			<rect x={12.5} width={5} height={20} fill="#ce1124" />
			<rect y={7.5} width={30} height={5} fill="#ce1124" />
		</>
	),
	Scotland: saltire("#005eb8", "#fff"),
	"Northern Ireland": saltire("#fff", "#c8102e"),
	Ireland: stripes("v", ["#169b62", "#fff", "#ff883e"]),
	Wales: () => (
		<>
			<rect width={30} height={10} fill="#fff" />
			<rect y={10} width={30} height={10} fill="#00b140" />
			<path
				d="M8,14C9,9 13,7 16,8L19,5L20,8C23,8 24,11 22,13L24,15L20,14C17,16 12,16 8,14Z"
				fill="#d30731"
			/>
		</>
	),
	"Great Britain": () => (
		<>
			<rect width={30} height={20} fill="#012169" />
			<path d="M0,0L30,20M30,0L0,20" stroke="#fff" strokeWidth={4} />
			<path d="M0,0L30,20M30,0L0,20" stroke="#c8102e" strokeWidth={1.5} />
			<rect x={11.5} width={7} height={20} fill="#fff" />
			<rect y={6.5} width={30} height={7} fill="#fff" />
			<rect x={13} width={4} height={20} fill="#c8102e" />
			<rect y={8} width={30} height={4} fill="#c8102e" />
		</>
	),
	Germany: stripes("h", ["#000", "#dd0000", "#ffce00"]),
	France: stripes("v", ["#0055a4", "#fff", "#ef4135"]),
	Netherlands: stripes("h", ["#ae1c28", "#fff", "#21468b"]),
	Switzerland: () => (
		<>
			<rect width={30} height={20} fill="#da291c" />
			<rect x={13} y={4} width={4} height={12} fill="#fff" />
			<rect x={9} y={8} width={12} height={4} fill="#fff" />
		</>
	),
	Denmark: () => (
		<>
			<rect width={30} height={20} fill="#c8102e" />
			<rect x={9} width={4} height={20} fill="#fff" />
			<rect y={8} width={30} height={4} fill="#fff" />
		</>
	),
	Norway: () => (
		<>
			<rect width={30} height={20} fill="#ba0c2f" />
			<rect x={8} width={6} height={20} fill="#fff" />
			<rect y={7} width={30} height={6} fill="#fff" />
			<rect x={9.5} width={3} height={20} fill="#00205b" />
			<rect y={8.5} width={30} height={3} fill="#00205b" />
		</>
	),
	Sweden: () => (
		<>
			<rect width={30} height={20} fill="#006aa7" />
			<rect x={9} width={4} height={20} fill="#fecc00" />
			<rect y={8} width={30} height={4} fill="#fecc00" />
		</>
	),
	/** Came over the ocean from a country not yet known: a ship on cream. */
	Unknown: () => (
		<>
			<rect width={30} height={20} fill="#f1e8d4" />
			<path d="M14.4,3.2V12.4H9Z" fill="#8a7a60" />
			<path d="M15.6,4.6V12.4H20.4Z" fill="#a8977a" />
			<path d="M6.5,13.2H23.5L21,16.8H9Z" fill="#5b4632" />
			<rect x={14.4} y={2.6} width={1.2} height={10.8} fill="#5b4632" />
		</>
	),
};

const ALIASES: Record<string, string> = {
	"Saint-Domingue": "France",
	Holland: "Netherlands",
	Prussia: "Germany",
	Bavaria: "Germany",
	Palatinate: "Germany",
	Pfalz: "Germany",
	Württemberg: "Germany",
	Hesse: "Germany",
	"Holy Roman Empire": "Germany",
	"United Kingdom": "Great Britain",
	Britain: "Great Britain",
	Ulster: "Northern Ireland",
};

function flagFor(country: string): FlagDrawing {
	return FLAGS[country] ?? FLAGS[ALIASES[country] ?? ""] ?? FLAGS.Unknown;
}

/** A country's flag, 3:2. Usable inside HTML or another SVG (give x, y). */
export function Flag({
	country,
	label,
	...props
}: { country: string; label?: string } & SVGProps<SVGSVGElement>) {
	const Drawing = flagFor(country);
	return (
		<svg viewBox="0 0 30 20" role="img" {...props}>
			<title>{label || country || "Country not known"}</title>
			<Drawing />
			<rect
				width={30}
				height={20}
				fill="none"
				stroke="#000"
				strokeOpacity={0.25}
				strokeWidth={1}
			/>
		</svg>
	);
}

/** The end-of-line flag alone, faded when an immigrant's birthplace is Unproven. */
export function EndFlag({
	endFlag,
	className,
	...props
}: {
	endFlag: NonNullable<Markers["endFlag"]>;
} & SVGProps<SVGSVGElement>) {
	return (
		<Flag
			country={endFlag.flag}
			label={endFlag.label}
			aria-hidden="true"
			className={cn(endFlag.faded && "opacity-40", className)}
			{...props}
		/>
	);
}

/** War service or enslaving as a colored disc, beside its words on a card or page. */
export function MarkPin({ kind }: { kind: "war" | "enslaver" }) {
	const Icon = kind === "war" ? Swords : ChainIcon;
	return (
		<span
			aria-hidden="true"
			className={cn(
				"text-surface inline-flex size-4 shrink-0 items-center justify-center rounded-full",
				kind === "war" ? "bg-war" : "bg-enslaver",
			)}
		>
			<Icon className="size-2.5" />
		</span>
	);
}

export function originLine(origin: NonNullable<Markers["origin"]>) {
	const country = origin.country || "Abroad";
	if (origin.arrived === null) return `Born in ${country}`;
	return origin.arrivedBy
		? `${country} · in America ${arrivalText(origin)}`
		: `${country} · arrived ${origin.arrived}`;
}

/** "Methodist minister", "Quaker", "Lutheran · Methodist", "Minister". */
export function faithLine(markers: Markers) {
	const names = markers.religions.map((religion) => RELIGION_LABEL[religion]);
	if (!markers.clergy) return names.join(" · ");
	if (names.length === 0) return "Minister";
	names[names.length - 1] = `${names[names.length - 1]} minister`;
	return names.join(" · ");
}

/**
 * What marks a person out, written beside its icon: where an immigrant came
 * from and when, their church, war service, the people they enslaved and grave.
 * `compact`, on the People grid, keeps to the origin and the church.
 */
export function MarkFacts({
	person,
	compact = false,
	className,
}: {
	person: Pick<PersonSummary, "immigrant" | "markers">;
	compact?: boolean;
	className?: string;
}) {
	const { markers } = person;
	const facts: { key: string; icon: ReactNode; text: string }[] = [];
	if (markers.endFlag) {
		facts.push({
			key: "origin",
			icon: (
				<EndFlag endFlag={markers.endFlag} className="h-3 w-[18px] shrink-0" />
			),
			text: markers.endFlag.label,
		});
	}
	const faith = faithLine(markers);
	if (faith) {
		const [first] = markers.religions;
		facts.push({
			key: "religion",
			icon: first ? (
				<ReligionSymbol religion={first} className="size-[18px] shrink-0" />
			) : (
				<Church aria-hidden="true" className="text-muted size-4 shrink-0" />
			),
			text: faith,
		});
	}
	for (const service of compact ? [] : markers.service) {
		facts.push({
			key: `war-${service.war}`,
			icon: <MarkPin kind="war" />,
			text: serviceLabel(service),
		});
	}
	if (markers.enslaver.length > 0 && !compact) {
		facts.push({
			key: "enslaver",
			icon: <MarkPin kind="enslaver" />,
			text: enslaverLine(markers.enslaver),
		});
	}
	if (markers.grave === "found" && !compact) {
		facts.push({
			key: "grave",
			icon: <GraveIcon className="text-grave size-4 shrink-0" />,
			text: markers.graveDetail,
		});
	}
	if (facts.length === 0) return null;
	return (
		<ul
			className={cn("m-0 flex list-none flex-col gap-1 p-0 text-sm", className)}
		>
			{facts.map((fact) => (
				<li key={fact.key} className="flex min-w-0 items-center gap-2">
					<span className="flex w-[18px] shrink-0 justify-center">
						{fact.icon}
					</span>
					<span className="truncate">{fact.text}</span>
				</li>
			))}
		</ul>
	);
}
