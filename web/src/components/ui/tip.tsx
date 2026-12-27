import type { ReactNode } from "react";
import { cn } from "~/lib/utils.ts";

/**
 * A small label that appears above its child on hover, at once rather than
 * after the browser's title delay. The child stays where it was laid out.
 */
export function Tip({
	text,
	children,
	className,
}: {
	text: string;
	children: ReactNode;
	className?: string;
}) {
	return (
		<span className={cn("group/tip relative inline-flex", className)}>
			{children}
			<span
				aria-hidden="true"
				className="pointer-events-none invisible absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 font-normal font-sans text-surface text-xs normal-case tracking-normal opacity-0 shadow-md transition-opacity group-hover/tip:visible group-hover/tip:opacity-100"
			>
				{text}
			</span>
		</span>
	);
}
