import { createContext, useContext } from "react";
import { type PaintOf, paintByProof } from "~/lib/chart-colors.ts";
import type { PersonSummary } from "~/lib/family.ts";

/** How a chart draws its people: their colour, and who fades behind the filters. */
export interface ChartLook {
	paint: PaintOf;
	/** Null when no filter is on, so nobody fades. */
	stands: ((person: PersonSummary) => boolean) | null;
}

export const ChartLookContext = createContext<ChartLook>({
	paint: paintByProof,
	stands: null,
});

export function useChartLook() {
	const look = useContext(ChartLookContext);
	return {
		...look,
		faded: (person: PersonSummary | null) =>
			look.stands !== null && (person === null || !look.stands(person)),
	};
}
