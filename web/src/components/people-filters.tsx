import { X } from "lucide-react";
import { Flag } from "~/components/person-marks.tsx";
import { FilterGroup, FilterLink } from "~/components/ui/filter.tsx";
import type { PersonSummary } from "~/lib/family.ts";
import {
	COUNTRY_UNKNOWN,
	filterCounts,
	isFiltered,
	PEOPLE_MARK_LABEL,
	PEOPLE_MARKS,
	type PeopleFilter,
} from "~/lib/people-filter.ts";
import { PROOF_LEVELS, PROOF_MEANING, proofFill } from "~/lib/proof.ts";

type Search = Record<string, unknown>;

/** A link's search: this page's, with the given choices changed. */
const change = (next: PeopleFilter) =>
	((prev: Search) => ({ ...prev, ...next })) as never;

/**
 * Who stands out, the same chips on the family tree, People and the map. The
 * "How sure" chips carry the charts' colours, so they are the key to them too.
 */
export function PeopleFilters({
	filter,
	people,
}: {
	filter: PeopleFilter;
	/** Everyone on the page, to count what each choice shows; absent while loading. */
	people: PersonSummary[] | undefined;
}) {
	const counts = people ? filterCounts(people, filter) : undefined;
	const { mark, proof, country } = filter;
	const countries = counts?.countries ?? (country ? [[country, 0]] : []);
	return (
		<>
			<FilterGroup label="Show">
				<FilterLink
					to="."
					search={change({ mark: undefined, country: undefined })}
					selected={!mark && !country}
					count={counts?.everyone}
				>
					Everyone
				</FilterLink>
				{PEOPLE_MARKS.map((value) => (
					<FilterLink
						key={value}
						to="."
						search={change({ mark: value, country: undefined })}
						selected={mark === value}
						count={counts?.marks[value]}
					>
						{PEOPLE_MARK_LABEL[value]}
					</FilterLink>
				))}
			</FilterGroup>
			{mark === "immigrant" || country ? (
				<FilterGroup label="From">
					<FilterLink
						to="."
						search={change({ mark: "immigrant", country: undefined })}
						selected={!country}
					>
						Anywhere
					</FilterLink>
					{countries.map(([name, count]) => (
						<FilterLink
							key={name}
							to="."
							search={change({ mark: "immigrant", country: String(name) })}
							selected={country === name}
							count={Number(count)}
							leading={
								<Flag
									country={name === COUNTRY_UNKNOWN ? "" : String(name)}
									aria-hidden="true"
									className="h-3 w-[18px] shrink-0"
								/>
							}
						>
							{name === COUNTRY_UNKNOWN ? "Not known" : name}
						</FilterLink>
					))}
				</FilterGroup>
			) : null}
			<FilterGroup label="How sure">
				<FilterLink
					to="."
					search={change({ proof: undefined })}
					selected={!proof}
				>
					Any
				</FilterLink>
				{PROOF_LEVELS.map((level) => (
					<FilterLink
						key={level}
						to="."
						search={change({ proof: level })}
						selected={proof === level}
						swatch={proofFill(level)}
						count={counts?.proofs[level]}
						title={PROOF_MEANING[level]}
					>
						{level}
					</FilterLink>
				))}
			</FilterGroup>
			{isFiltered(filter) ? (
				<FilterLink
					to="."
					search={change({
						mark: undefined,
						proof: undefined,
						country: undefined,
					})}
					selected={false}
					icon={X}
					className="text-accent"
				>
					Clear filters
				</FilterLink>
			) : null}
		</>
	);
}
