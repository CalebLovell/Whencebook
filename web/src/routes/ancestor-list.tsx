import { createFileRoute } from "@tanstack/react-router";
import {
	prefetchTree,
	TreePage,
	treeHead,
	treeSearchSchema,
} from "~/components/tree-views.tsx";

export const Route = createFileRoute("/ancestor-list")({
	validateSearch: treeSearchSchema,
	loaderDeps: ({ search }) => search,
	loader: ({ context, deps }) =>
		prefetchTree(context.queryClient, context.structure, "ancestorList", deps),
	head: () => treeHead("ancestorList"),
	component: () => <TreePage view="ancestorList" />,
});
