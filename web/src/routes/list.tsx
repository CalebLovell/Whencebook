import { createFileRoute } from "@tanstack/react-router";
import {
	prefetchTree,
	TreePage,
	treeHead,
	treeSearchSchema,
} from "~/components/tree-views.tsx";

export const Route = createFileRoute("/list")({
	validateSearch: treeSearchSchema,
	loaderDeps: ({ search }) => search,
	loader: ({ context, deps }) =>
		prefetchTree(context.queryClient, context.structure, "list", deps),
	head: () => treeHead("list"),
	component: () => <TreePage view="list" />,
});
