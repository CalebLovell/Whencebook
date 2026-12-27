import { RotateCw, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button.tsx";

export function CardError({
	retry,
	message = "This couldn't be loaded.",
}: {
	retry: () => Promise<{ isError: boolean }>;
	message?: string;
}) {
	const handleRetry = async () => {
		const result = await retry();
		if (result.isError) toast.error("Something went wrong. Try again.");
		else toast.success("Loaded.");
	};
	return (
		<div
			role="alert"
			className="flex flex-col items-center justify-center gap-3 py-10 text-center text-muted"
		>
			<TriangleAlert aria-hidden="true" className="size-6 text-review" />
			<p className="m-0">{message}</p>
			<Button icon={RotateCw} onClick={handleRetry}>
				Try again
			</Button>
		</div>
	);
}
