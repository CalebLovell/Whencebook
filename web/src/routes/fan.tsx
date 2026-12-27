import { createFileRoute } from "@tanstack/react-router";
import {
	prefetchTree,
	TreePage,
	treeHead,
	treeSearchSchema,
} from "~/components/tree-views.tsx";

export const Route = createFileRoute("/fan")({
	validateSearch: treeSearchSchema,
	loaderDeps: ({ search }) => search,
	loader: ({ context, deps }) =>
		prefetchTree(context.queryClient, context.structure, "fan", deps),
	head: () => treeHead("fan"),
	component: () => <TreePage view="fan" />,
});
