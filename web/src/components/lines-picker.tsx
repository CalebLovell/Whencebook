import { useNavigate } from "@tanstack/react-router";
import { Check, Layers } from "lucide-react";
import type { CSSProperties } from "react";
import { Popover } from "~/components/ui/popover.tsx";
import {
	type FamilyInfo,
	type LineId,
	lineName,
	linesParam,
	type Structure,
} from "~/lib/lines.ts";
import { useStructure } from "~/lib/use-structure.ts";

export function linesSummary(structure: Structure, lines: readonly LineId[]) {
	const all = structure.lines.length;
	if (lines.length === all) return "All lines";
	const family = structure.families.find(
		(candidate) =>
			candidate.lines.length === lines.length &&
			candidate.lines.every((line) => lines.includes(line)),
	);
	if (family && family.lines.length > 1) return `${family.name} family`;
	if (lines.length <= 2)
		return lines.map((line) => lineName(structure, line)).join(", ");
	return `${lines.length} of ${all} lines`;
}

/**
 * Which lines a page shows: a button that names the choice and opens a panel
 * of every line, grouped by family. The choice lives in the URL (`lines`).
 */
export function LinesPicker({ lines }: { lines: readonly LineId[] }) {
	const navigate = useNavigate();
	const structure = useStructure();
	const allLines = structure.lines.map((line) => line.id);

	const choose = (next: readonly LineId[]) => {
		if (next.length === 0) return;
		navigate({
			to: ".",
			search: (prev: Record<string, unknown>) => ({
				...prev,
				lines: linesParam(structure, next),
			}),
		});
	};
	const toggle = (members: LineId[]) => {
		const allOn = members.every((line) => lines.includes(line));
		choose(
			allOn
				? lines.filter((line) => !members.includes(line))
				: [...new Set([...lines, ...members])],
		);
	};

	const columns = Math.min(4, Math.max(2, structure.families.length));
	return (
		<Popover
			label={linesSummary(structure, lines)}
			icon={Layers}
			width={columns * 190 + 32}
			className={
				lines.length < allLines.length
					? "border-transparent bg-accent-soft text-accent hover:bg-accent-soft"
					: undefined
			}
		>
			<div className="flex flex-col gap-4">
				<div className="flex items-start justify-between gap-4">
					<div>
						<h2 className="m-0 font-display font-semibold text-lg leading-tight">
							Which lines to show
						</h2>
						<p className="m-0 mt-0.5 text-muted text-sm">
							A line is everyone above one great-grandparent. Your choice stays
							as you move between pages.
						</p>
					</div>
					<button
						type="button"
						onClick={() => choose(allLines)}
						disabled={lines.length === allLines.length}
						className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 text-accent text-sm hover:bg-wash disabled:cursor-default disabled:text-muted disabled:hover:bg-transparent"
					>
						<Check aria-hidden="true" className="size-3.5" />
						All lines
					</button>
				</div>
				<div
					className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-[repeat(var(--columns),minmax(0,1fr))]"
					style={{ "--columns": columns } as CSSProperties}
				>
					{structure.families.map((family) => (
						<FamilyColumn
							key={family.id}
							structure={structure}
							family={family}
							lines={lines}
							onToggle={toggle}
							onOnly={choose}
						/>
					))}
				</div>
			</div>
		</Popover>
	);
}

function FamilyColumn({
	structure,
	family,
	lines,
	onToggle,
	onOnly,
}: {
	structure: Structure;
	family: FamilyInfo;
	lines: readonly LineId[];
	onToggle: (members: LineId[]) => void;
	onOnly: (members: LineId[]) => void;
}) {
	const members = family.lines;
	const on = members.filter((line) => lines.includes(line)).length;
	return (
		<fieldset className="m-0 flex min-w-0 flex-col gap-0.5 border-0 p-0">
			<legend className="contents">
				<span className="flex items-center justify-between gap-1 border-rule border-b pb-1">
					<label className="flex min-w-0 cursor-pointer items-center gap-2">
						<input
							type="checkbox"
							checked={on === members.length}
							ref={(input) => {
								if (input) input.indeterminate = on > 0 && on < members.length;
							}}
							onChange={() => onToggle(members)}
							className="size-4 accent-[var(--accent)]"
						/>
						<span className="min-w-0">
							<span className="block truncate font-display font-semibold">
								{family.name}
							</span>
							{family.note ? (
								<span className="block text-muted text-xs">{family.note}</span>
							) : null}
						</span>
					</label>
					<OnlyButton onClick={() => onOnly(members)} />
				</span>
			</legend>
			{members.length > 1
				? members.map((line) => (
						<span
							key={line}
							className="group flex items-center justify-between gap-1 rounded-md hover:bg-wash"
						>
							<label className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
								<input
									type="checkbox"
									checked={lines.includes(line)}
									onChange={() => onToggle([line])}
									className="size-4 accent-[var(--accent)]"
								/>
								<span className="truncate">{lineName(structure, line)}</span>
							</label>
							<OnlyButton onClick={() => onOnly([line])} />
						</span>
					))
				: null}
		</fieldset>
	);
}

function OnlyButton({ onClick }: { onClick: () => void }) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="h-6 shrink-0 cursor-pointer rounded px-1.5 text-accent text-xs hover:bg-surface hover:underline"
		>
			only
		</button>
	);
}
