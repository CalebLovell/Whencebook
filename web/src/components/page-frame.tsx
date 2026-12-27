import type { ReactNode } from "react";
import { AppShell } from "~/components/sidebar.tsx";

/**
 * Every page: the sidebar of page links beside the content, which starts with
 * a header holding the title, description, views and filters.
 */
export function PageFrame(props: {
	title?: string;
	description?: string;
	/** Ways to look at the same thing, beside the title. */
	views?: ReactNode;
	filters?: ReactNode;
	/** How the page draws its people, beside the views: color, order, key. */
	options?: ReactNode;
	/** The page draws its own opening instead of the header. */
	bare?: boolean;
	children: ReactNode;
}) {
	return <AppShell {...props} />;
}
