import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { WrittenDoc } from "~/components/written-doc.tsx";
import { prefetchInBrowser, proofDocQuery } from "~/lib/queries.ts";
import { proofSlugSchema } from "~/lib/research.ts";
import { pageTitle } from "~/lib/site.ts";

export const Route = createFileRoute("/proofs/$slug")({
	loader: ({ context, params }) => {
		if (proofSlugSchema.safeParse(params.slug).success) {
			prefetchInBrowser(context.queryClient, proofDocQuery(params.slug));
		}
	},
	head: () => ({ meta: [{ title: pageTitle("Written proof") }] }),
	component: ProofDocPage,
});

function ProofDocPage() {
	const { slug } = Route.useParams();
	const query = useQuery({
		...proofDocQuery(slug),
		enabled: proofSlugSchema.safeParse(slug).success,
	});
	return (
		<WrittenDoc
			kind="proof"
			about="The whole case for one question: every source searched, the ones that found nothing included, what each says, how conflicts were settled, and the conclusion."
			peopleLabel="About"
			query={query}
		/>
	);
}
