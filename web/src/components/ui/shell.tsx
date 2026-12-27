import { cn } from "~/lib/utils.ts";

export function ShellBar({ className }: { className?: string }) {
	return (
		<span
			aria-hidden="true"
			className={cn("block animate-pulse rounded bg-wash", className)}
		/>
	);
}
