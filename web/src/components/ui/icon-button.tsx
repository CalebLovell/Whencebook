import { createLink } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type ComponentProps, forwardRef } from "react";
import { cn } from "~/lib/utils.ts";

const LOOK =
	"inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-wash hover:text-ink disabled:cursor-default disabled:opacity-40";

export function IconButton({
	label,
	icon: Icon,
	className,
	...props
}: ComponentProps<"button"> & { label: string; icon: LucideIcon }) {
	return (
		<button
			{...props}
			type="button"
			aria-label={label}
			title={label}
			className={cn(LOOK, className)}
		>
			<Icon aria-hidden="true" className="size-4" />
		</button>
	);
}

type IconAnchorProps = ComponentProps<"a"> & {
	label: string;
	icon: LucideIcon;
};

const IconAnchor = forwardRef<HTMLAnchorElement, IconAnchorProps>(
	function IconAnchor({ label, icon: Icon, className, ...props }, ref) {
		return (
			<a {...props} ref={ref} title={label} className={cn(LOOK, className)}>
				<Icon aria-hidden="true" className="size-4" />
				<span className="sr-only">{label}</span>
			</a>
		);
	},
);

export const IconLink = createLink(IconAnchor);

export function ExternalIconLink(props: IconAnchorProps) {
	return <IconAnchor target="_blank" rel="noreferrer" {...props} />;
}
