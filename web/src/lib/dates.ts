export type GrampsDate =
	| { kind: "single"; value: string; qualifier: string; quality: string }
	| { kind: "range" | "span"; value: string; end: string; quality: string }
	| { kind: "text"; value: string };

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

const QUALIFIERS: Record<string, string> = {
	about: "abt",
	before: "bef",
	after: "aft",
};

const QUALITIES: Record<string, string> = {
	estimated: "est",
	calculated: "calc",
};

function formatValue(value: string) {
	const [year, month, day] = value.split("-").map(Number);
	if (!year) return value;
	const monthName = month ? MONTHS[month - 1] : "";
	return [day || "", monthName, year].filter(Boolean).join(" ");
}

export function yearOf(date: GrampsDate | null): number | null {
	if (!date) return null;
	const match = /(\d{3,4})/.exec(date.value);
	return match ? Number(match[1]) : null;
}

export function sortKeyOf(date: GrampsDate | null): string {
	if (!date || date.kind === "text") return "9999";
	return date.value.padEnd(10, "0");
}

export function formatDate(date: GrampsDate | null): string {
	if (!date) return "";
	if (date.kind === "text") return date.value;
	const prefix = [
		QUALITIES[date.quality],
		date.kind === "single" ? QUALIFIERS[date.qualifier] : "",
	]
		.filter(Boolean)
		.join(" ");
	const body =
		date.kind === "single"
			? formatValue(date.value)
			: date.kind === "range"
				? `bet ${formatValue(date.value)} and ${formatValue(date.end)}`
				: `${formatValue(date.value)} to ${formatValue(date.end)}`;
	return prefix ? `${prefix} ${body}` : body;
}

export function formatYear(date: GrampsDate | null): string {
	const year = yearOf(date);
	if (year === null) return "";
	if (date?.kind === "single" && QUALIFIERS[date.qualifier]) {
		return `${QUALIFIERS[date.qualifier]} ${year}`;
	}
	if (date?.kind === "range") return `abt ${year}`;
	return String(year);
}

export function lifespan(born: string, died: string) {
	if (!born && !died) return "";
	return `${born || "?"} – ${died || "?"}`;
}
