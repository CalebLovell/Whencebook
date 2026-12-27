import { ChevronRight } from "lucide-react";
import { Children, type ReactNode } from "react";

/** Where a page sits, for the pages that open without the header bar: links from the top down. */
export function Crumbs({ children }: { children: ReactNode }) {
	return (
		<nav aria-label="Breadcrumb">
			<ol className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0 text-muted text-sm [&_a:hover]:underline [&_a]:text-accent [&_a]:no-underline">
				{Children.toArray(children).map((child, index) => (
					<li
						// biome-ignore lint/suspicious/noArrayIndexKey: a trail never reorders
						key={index}
						className="flex items-center gap-1.5"
					>
						{index > 0 ? (
							<ChevronRight aria-hidden="true" className="size-3.5" />
						) : null}
						{child}
					</li>
				))}
			</ol>
		</nav>
	);
}
