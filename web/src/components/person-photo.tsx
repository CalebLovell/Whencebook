import { UserRound } from "lucide-react";
import { cn } from "~/lib/utils.ts";

export function PersonPhoto({
	src,
	name,
	className,
}: {
	src: string | null;
	name: string;
	className?: string;
}) {
	if (src) {
		return (
			<img
				src={`${src}?thumb`}
				alt={name}
				loading="lazy"
				decoding="async"
				className={cn("block object-cover object-top", className)}
			/>
		);
	}
	return (
		<span
			role="img"
			aria-label={`No photo of ${name}`}
			className={cn("flex items-center justify-center bg-wash", className)}
		>
			<UserRound
				aria-hidden="true"
				className="size-1/3 text-muted opacity-60"
			/>
		</span>
	);
}
