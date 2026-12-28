import type { ComponentProps } from "react";
import { cn } from "~/lib/utils.ts";

export function Card({ className, ...props }: ComponentProps<"section">) {
	return (
		<section
			{...props}
			className={cn(
				"border-rule bg-surface p-page shadow-raise min-w-0 rounded-xl border",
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
				"font-display text-ink m-0 text-xl leading-tight font-semibold",
				className,
			)}
		/>
	);
}
