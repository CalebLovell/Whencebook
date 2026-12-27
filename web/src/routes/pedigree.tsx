import { createFileRoute } from "@tanstack/react-router";
import {
	prefetchTree,
	TreePage,
	treeHead,
	treeSearchSchema,
} from "~/components/tree-views.tsx";

export const Route = createFileRoute("/pedigree")({
	validateSearch: treeSearchSchema,
	loaderDeps: ({ search }) => search,
	loader: ({ context, deps }) =>
		prefetchTree(context.queryClient, context.structure, "pedigree", deps),
	head: () => treeHead("pedigree"),
	component: () => <TreePage view="pedigree" />,
});
