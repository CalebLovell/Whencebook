import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
	icon: Icon,
	title,
	children,
}: {
	icon: LucideIcon;
	title: string;
	children?: ReactNode;
}) {
	return (
		<div className="px-page text-muted flex flex-col items-center justify-center gap-2 py-10 text-center">
			<Icon aria-hidden="true" className="size-6" />
			<p className="text-ink m-0 font-medium">{title}</p>
			{children ? <div className="max-w-prose text-sm">{children}</div> : null}
		</div>
	);
}
