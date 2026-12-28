import { QueryClientProvider } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { createQueryClient } from "~/lib/queries.ts";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
	const queryClient = createQueryClient();
	return createRouter({
		routeTree,
		context: { queryClient },
		// biome-ignore lint/correctness/noComponentHookFactories: the router is made once for each page load
		Wrap: ({ children }) => (
			<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
		),
		scrollRestoration: true,
		defaultPreload: "intent",
		defaultPendingMs: 0,
		defaultPendingMinMs: 0,
	});
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
