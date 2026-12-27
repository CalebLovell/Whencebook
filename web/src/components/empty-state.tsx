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
		<div className="flex flex-col items-center justify-center gap-2 px-page py-10 text-center text-muted">
			<Icon aria-hidden="true" className="size-6" />
			<p className="m-0 font-medium text-ink">{title}</p>
			{children ? <div className="max-w-prose text-sm">{children}</div> : null}
		</div>
	);
}
