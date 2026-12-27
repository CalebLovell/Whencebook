import { useRouteContext } from "@tanstack/react-router";
import type { Structure } from "~/lib/lines.ts";

/** The families and lines, loaded once by the root route. */
export function useStructure(): Structure {
	return useRouteContext({
		from: "__root__",
		select: (context) => context.structure,
	});
}
