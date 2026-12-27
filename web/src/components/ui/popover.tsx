import type { LucideIcon } from "lucide-react";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { cn } from "~/lib/utils.ts";

const MARGIN = 12;

/**
 * A button and the panel it opens, in the browser's top layer: under the button
 * on wide screens, a sheet at the bottom of a phone. Escape or a click outside
 * closes it.
 */
export function Popover({
	label,
	icon: Icon,
	width,
	iconOnly = false,
	className,
	children,
}: {
	label: string;
	icon: LucideIcon;
	/** The panel's width on wide screens, in pixels. */
	width: number;
	iconOnly?: boolean;
	className?: string;
	children: ReactNode;
}) {
	const id = useId();
	const button = useRef<HTMLButtonElement>(null);
	const [open, setOpen] = useState(false);
	const [place, setPlace] = useState({ left: 0, top: 0 });
	const position = () => {
		const rect = button.current?.getBoundingClientRect();
		if (!rect) return;
		setPlace({
			left: Math.max(
				MARGIN,
				Math.min(rect.left, window.innerWidth - width - MARGIN),
			),
			top: rect.bottom + 6,
		});
	};
	return (
		<>
			<button
				ref={button}
				type="button"
				popoverTarget={id}
				aria-expanded={open}
				aria-label={iconOnly ? label : undefined}
				title={iconOnly ? label : undefined}
				className={cn(
					"inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border text-sm transition-colors",
					iconOnly
						? "size-8 border-transparent text-muted hover:bg-wash hover:text-ink"
						: "h-8 border-rule-strong bg-surface px-3 font-medium text-ink hover:bg-wash",
					open && "bg-wash text-ink",
					className,
				)}
			>
				<Icon aria-hidden="true" className="size-4 shrink-0 text-muted" />
				{iconOnly ? null : (
					<>
						<span className="max-w-48 truncate">{label}</span>
						<ChevronDown
							aria-hidden="true"
							className="size-3.5 shrink-0 text-muted"
						/>
					</>
				)}
			</button>
			<div
				id={id}
				popover="auto"
				onBeforeToggle={(event) => {
					if (event.newState === "open") position();
				}}
				onToggle={(event) => setOpen(event.newState === "open")}
				style={{
					...place,
					width,
					maxHeight: `calc(100dvh - ${place.top}px - 1rem)`,
				}}
				className="fixed inset-auto m-0 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl border border-rule bg-surface p-4 text-ink shadow-float max-sm:top-auto! max-sm:right-0! max-sm:bottom-0! max-sm:left-0! max-sm:max-h-[80dvh]! max-sm:w-full! max-sm:max-w-none max-sm:rounded-b-none max-sm:pb-8 max-sm:backdrop:bg-ink/40"
			>
				{children}
			</div>
		</>
	);
}
