import { createLink } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type ComponentProps, forwardRef } from "react";
import { cn } from "~/lib/utils.ts";

const VARIANTS = {
	primary: "border-accent bg-accent text-surface hover:opacity-90",
	quiet: "border-rule-strong bg-surface text-ink hover:bg-wash",
};

type Variant = keyof typeof VARIANTS;

function buttonClass(variant: Variant, className?: string) {
	return cn(
		"inline-flex h-control shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-3.5 font-medium text-sm no-underline transition-colors disabled:cursor-default disabled:opacity-60",
		VARIANTS[variant],
		className,
	);
}

type ButtonProps = ComponentProps<"button"> & {
	icon: LucideIcon;
	variant?: Variant;
};

export function Button({
	icon: Icon,
	variant = "quiet",
	className,
	children,
	type = "button",
	...props
}: ButtonProps) {
	return (
		<button {...props} type={type} className={buttonClass(variant, className)}>
			<Icon aria-hidden="true" className="size-4" />
			{children}
		</button>
	);
}

type AnchorButtonProps = ComponentProps<"a"> & {
	icon: LucideIcon;
	variant?: Variant;
};

const AnchorButton = forwardRef<HTMLAnchorElement, AnchorButtonProps>(
	function AnchorButton(
		{ icon: Icon, variant = "quiet", className, children, ...props },
		ref,
	) {
		return (
			<a {...props} ref={ref} className={buttonClass(variant, className)}>
				<Icon aria-hidden="true" className="size-4" />
				{children}
			</a>
		);
	},
);

export const ButtonLink = createLink(AnchorButton);

export function ExternalButtonLink(props: AnchorButtonProps) {
	return <AnchorButton target="_blank" rel="noreferrer" {...props} />;
}
