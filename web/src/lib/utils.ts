import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({
	extend: { theme: { spacing: ["page", "control"] } },
});

export function cn(...inputs: ClassValue[]) {
	return merge(clsx(inputs));
}
