import { createLink } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type ComponentProps, forwardRef, type ReactNode } from "react";
import { cn } from "~/lib/utils.ts";

/**
 * A row of filters under the page title. On phones it is one line that scrolls
 * sideways, so the filters never push the page's content off the screen.
 */
export function FilterRow({ children }: { children: ReactNode }) {
	return (
		<div className="-mx-page px-page flex items-center gap-x-4 gap-y-2 max-sm:[scrollbar-width:none] max-sm:overflow-x-auto max-sm:[mask-image:linear-gradient(to_right,transparent,#000_12px,#000_calc(100%-28px),transparent)] max-sm:pb-0.5 sm:flex-wrap">
			{children}
		</div>
	);
}

/** A named set of filter chips: every option in view, the chosen one filled. */
export function FilterGroup({
	label,
	className,
	children,
}: {
	label: string;
	className?: string;
	children: ReactNode;
}) {
	return (
		<nav
			aria-label={label}
			className="flex min-w-0 items-baseline gap-2 max-sm:shrink-0"
		>
			<span aria-hidden="true" className="text-muted shrink-0 text-sm">
				{label}
			</span>
			<div className={cn("flex gap-1 sm:flex-wrap", className)}>{children}</div>
		</nav>
	);
}

type FilterAnchorProps = ComponentProps<"a"> & {
	selected: boolean;
	icon?: LucideIcon;
	swatch?: string;
	leading?: ReactNode;
	/** How many match, written after the name. */
	count?: number;
};

const FilterAnchor = forwardRef<HTMLAnchorElement, FilterAnchorProps>(
	function FilterAnchor(
		{
			icon: Icon,
			selected,
			swatch,
			leading,
			count,
			className,
			children,
			...props
		},
		ref,
	) {
		return (
			<a
				{...props}
				ref={ref}
				aria-current={selected ? "true" : undefined}
				className={cn(
					"inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sm whitespace-nowrap no-underline transition-colors sm:max-xl:px-2 pointer-coarse:h-9",
					selected
						? "bg-accent-soft text-accent font-semibold"
						: "text-ink hover:bg-wash",
					className,
				)}
			>
				{leading}
				{swatch ? (
					<span
						aria-hidden="true"
						className="size-3 shrink-0 rounded-[3px]"
						style={{ background: swatch }}
					/>
				) : null}
				{Icon ? (
					<Icon aria-hidden="true" className="size-3.5 shrink-0" />
				) : null}
				<span>{children}</span>
				{count === undefined ? null : (
					<span
						className={cn(
							"text-xs font-normal tabular-nums sm:max-xl:hidden",
							selected ? "text-accent" : "text-muted",
						)}
					>
						{count.toLocaleString("en-US")}
					</span>
				)}
			</a>
		);
	},
);

/** One option in a FilterGroup: a link that changes the page's search params. */
export const FilterLink = createLink(FilterAnchor);

/** A page's views, as one joined control: different drawings of the same people. */
export function Views({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<nav
			aria-label={label}
			className="bg-wash flex max-w-full [scrollbar-width:none] gap-0.5 overflow-x-auto rounded-lg p-0.5"
		>
			{children}
		</nav>
	);
}

type ViewAnchorProps = ComponentProps<"a"> & {
	selected: boolean;
	icon?: LucideIcon;
};

const ViewAnchor = forwardRef<HTMLAnchorElement, ViewAnchorProps>(
	function ViewAnchor({ icon: Icon, selected, children, ...props }, ref) {
		return (
			<a
				{...props}
				ref={ref}
				aria-current={selected ? "page" : undefined}
				className={cn(
					"inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm whitespace-nowrap no-underline transition-colors pointer-coarse:h-9",
					selected
						? "bg-surface text-ink shadow-raise font-semibold"
						: "text-muted hover:text-ink",
				)}
			>
				{Icon ? (
					<Icon aria-hidden="true" className="size-4 shrink-0 max-2xl:hidden" />
				) : null}
				{children}
			</a>
		);
	},
);

export const ViewLink = createLink(ViewAnchor);

export function FilterSearch({
	label,
	value,
	onChange,
	icon: Icon,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	icon: LucideIcon;
}) {
	return (
		<label className="relative block w-48 shrink-0 sm:w-56">
			<span className="sr-only">{label}</span>
			<Icon
				aria-hidden="true"
				className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
			/>
			<input
				type="search"
				value={value}
				placeholder={label}
				onChange={(event) => onChange(event.target.value)}
				className="border-rule-strong bg-surface text-ink placeholder:text-muted h-8 w-full rounded-full border pr-3 pl-9 text-sm pointer-coarse:h-9"
			/>
		</label>
	);
}
