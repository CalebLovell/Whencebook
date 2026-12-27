import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { WrittenDoc } from "~/components/written-doc.tsx";
import { logDocQuery, prefetchInBrowser } from "~/lib/queries.ts";
import { proofSlugSchema } from "~/lib/research.ts";
import { pageTitle } from "~/lib/site.ts";

export const Route = createFileRoute("/logs/$slug")({
	loader: ({ context, params }) => {
		if (proofSlugSchema.safeParse(params.slug).success) {
			prefetchInBrowser(context.queryClient, logDocQuery(params.slug));
		}
	},
	head: () => ({ meta: [{ title: pageTitle("Research log") }] }),
	component: LogDocPage,
});

function LogDocPage() {
	const { slug } = Route.useParams();
	const query = useQuery({
		...logDocQuery(slug),
		enabled: proofSlugSchema.safeParse(slug).success,
	});
	return (
		<WrittenDoc
			kind="log"
			about="What was searched, the searches that found nothing included, what it found and what it changed in the tree."
			peopleLabel="Names"
			query={query}
		/>
	);
}
