import type { ComponentProps } from "react";
import { cn } from "~/lib/utils.ts";

export function Card({ className, ...props }: ComponentProps<"section">) {
	return (
		<section
			{...props}
			className={cn(
				"min-w-0 rounded-xl border border-rule bg-surface p-page shadow-raise",
				className,
			)}
		/>
	);
}

export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
	return (
		<h2
			{...props}
			className={cn(
				"m-0 font-display font-semibold text-ink text-xl leading-tight",
				className,
			)}
		/>
	);
}
