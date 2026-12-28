import { cn } from "~/lib/utils.ts";

export function ShellBar({ className }: { className?: string }) {
	return (
		<span
			aria-hidden="true"
			className={cn("bg-wash block animate-pulse rounded", className)}
		/>
	);
}
