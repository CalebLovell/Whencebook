import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import {
	type KeyboardEvent,
	type RefObject,
	useEffect,
	useId,
	useMemo,
	useState,
} from "react";
import type { SearchEntry } from "~/lib/family.ts";
import { lineName } from "~/lib/lines.ts";
import { searchIndexQuery } from "~/lib/queries.ts";
import { useStructure } from "~/lib/use-structure.ts";
import { cn } from "~/lib/utils.ts";

const MAX_RESULTS = 12;

function normalize(text: string) {
	return text
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9 ]+/g, " ");
}

interface Prepared {
	entry: SearchEntry;
	names: string[];
	words: string[];
	years: string;
}

function prepare(entries: SearchEntry[]): Prepared[] {
	return entries.map((entry) => {
		const names = [entry.name, ...entry.otherNames].map(normalize);
		return {
			entry,
			names,
			words: names.join(" ").split(" ").filter(Boolean),
			years: entry.lifespan,
		};
	});
}

/**
 * Every word typed must start a word of a name (or match a year), so "sam
 * ash" finds Samuel Ashgrove. Direct ancestors and earlier word matches rank first.
 */
function search(prepared: Prepared[], query: string) {
	const terms = normalize(query).split(" ").filter(Boolean);
	if (!terms.length) return [];
	const hits: { entry: SearchEntry; score: number }[] = [];
	for (const item of prepared) {
		let score = 0;
		let ok = true;
		for (const term of terms) {
			if (/^\d{3,4}$/.test(term)) {
				if (!item.years.includes(term)) ok = false;
				continue;
			}
			const index = item.words.findIndex((word) => word.startsWith(term));
			if (index < 0) {
				ok = false;
				break;
			}
			if (item.words[index] === term) score += 2;
		}
		if (!ok) continue;
		if (item.entry.direct) score += 3;
		hits.push({ entry: item.entry, score });
	}
	return hits
		.sort(
			(a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name),
		)
		.slice(0, MAX_RESULTS)
		.map((hit) => hit.entry);
}

/** Search everyone with a page from the sidebar; picking one opens their page. */
export function SiteSearch({
	inputRef,
	reveal,
}: {
	inputRef: RefObject<HTMLInputElement | null>;
	/** Opens the sidebar if needed and focuses the search. */
	reveal: () => void;
}) {
	const structure = useStructure();
	const [text, setText] = useState("");
	const [active, setActive] = useState(0);
	const [wanted, setWanted] = useState(false);
	const navigate = useNavigate();
	const listId = useId();
	const index = useQuery({ ...searchIndexQuery(), enabled: wanted });
	const prepared = useMemo(
		() => (index.data ? prepare(index.data) : []),
		[index.data],
	);
	const results = useMemo(() => search(prepared, text), [prepared, text]);

	// "/" anywhere outside a text field jumps to the search.
	useEffect(() => {
		const onKey = (event: globalThis.KeyboardEvent) => {
			if (event.key !== "/" || event.metaKey || event.ctrlKey) return;
			const target = event.target as HTMLElement | null;
			if (target?.closest("input, textarea, select, [contenteditable]")) return;
			event.preventDefault();
			reveal();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [reveal]);

	const open = (entry: SearchEntry) => {
		setText("");
		inputRef.current?.blur();
		navigate({ to: "/people/$personKey", params: { personKey: entry.key } });
	};

	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			setActive((current) => Math.min(current + 1, results.length - 1));
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			setActive((current) => Math.max(current - 1, 0));
		} else if (event.key === "Enter") {
			const entry = results[active];
			if (entry) {
				event.preventDefault();
				open(entry);
			}
		} else if (event.key === "Escape") {
			setText("");
			event.currentTarget.blur();
		}
	};

	const showList = text.trim().length > 0;
	return (
		<div className="flex flex-col gap-1">
			<div className="relative">
				<Search
					aria-hidden="true"
					className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
				/>
				<input
					ref={inputRef}
					type="search"
					role="combobox"
					aria-label="Search people"
					aria-expanded={showList}
					aria-controls={listId}
					aria-activedescendant={
						showList && results[active] ? `${listId}-${active}` : undefined
					}
					placeholder="Search people"
					value={text}
					onFocus={() => setWanted(true)}
					onChange={(event) => {
						setText(event.target.value);
						setActive(0);
						setWanted(true);
					}}
					onKeyDown={onKeyDown}
					className="h-9 w-full rounded-full border border-rule-strong bg-paper pr-8 pl-9 text-ink text-sm placeholder:text-muted focus:border-rule-strong focus:outline-none [&::-webkit-search-cancel-button]:hidden"
				/>
				{text ? (
					<button
						type="button"
						aria-label="Clear the search"
						onClick={() => {
							setText("");
							inputRef.current?.focus();
						}}
						className="absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-muted hover:bg-wash hover:text-ink"
					>
						<X aria-hidden="true" className="size-3.5" />
					</button>
				) : (
					<kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-rule px-1 font-sans text-[0.65rem] text-muted">
						/
					</kbd>
				)}
			</div>
			{showList ? (
				<div
					id={listId}
					role="listbox"
					aria-label="People found"
					className="flex flex-col gap-0.5"
				>
					{index.isPending ? (
						<p className="m-0 px-2 py-1 text-muted text-xs">Loading…</p>
					) : index.isError ? (
						<p className="m-0 px-2 py-1 text-muted text-xs">
							Couldn't load the people.
						</p>
					) : results.length === 0 ? (
						<p className="m-0 px-2 py-1 text-muted text-xs">
							No one by that name.
						</p>
					) : (
						results.map((entry, position) => (
							// biome-ignore lint/a11y/useKeyWithClickEvents: the keys are on the combobox input (arrows, Enter)
							<div
								key={entry.key}
								id={`${listId}-${position}`}
								role="option"
								tabIndex={-1}
								aria-selected={position === active}
								// Keep the input focused so the list stays open while clicking.
								onMouseDown={(event) => event.preventDefault()}
								onClick={() => open(entry)}
								onMouseEnter={() => setActive(position)}
								className={cn(
									"flex cursor-pointer flex-col rounded-md px-2 py-1",
									position === active ? "bg-wash" : "",
								)}
							>
								<span className="truncate text-ink text-sm">{entry.name}</span>
								<span className="truncate text-muted text-xs">
									{[
										entry.lifespan,
										entry.line ? `${lineName(structure, entry.line)} line` : "",
									]
										.filter(Boolean)
										.join(" · ")}
									{entry.direct ? " · ancestor" : ""}
								</span>
							</div>
						))
					)}
				</div>
			) : null}
		</div>
	);
}
