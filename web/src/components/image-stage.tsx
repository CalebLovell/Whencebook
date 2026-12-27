import { select } from "d3-selection";
import { type ZoomBehavior, zoom, zoomIdentity } from "d3-zoom";
import {
	ImageOff,
	Maximize,
	MoveHorizontal,
	ZoomIn,
	ZoomOut,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "~/components/ui/icon-button.tsx";
import { cn } from "~/lib/utils.ts";

const MAX_ZOOM = 12;
const STEP = 1.5;

/**
 * One image, fitted to the space it has: scroll or pinch to zoom, drag to
 * move. Give it a `key` per image, so each starts fitted.
 */
export function ImageStage({ src, alt }: { src: string; alt: string }) {
	const stage = useRef<HTMLDivElement>(null);
	const image = useRef<HTMLImageElement>(null);
	const behavior = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
	const [transform, setTransform] = useState(zoomIdentity);
	const [status, setStatus] = useState<"loading" | "ready" | "failed">(
		"loading",
	);

	useEffect(() => {
		const element = stage.current;
		if (!element) return;
		const zooming = zoom<HTMLDivElement, unknown>()
			.scaleExtent([1, MAX_ZOOM])
			.extent(() => [
				[0, 0],
				[element.clientWidth, element.clientHeight],
			])
			.on("zoom", (event) => setTransform(event.transform));
		const fitExtent = () =>
			zooming.translateExtent([
				[0, 0],
				[element.clientWidth, element.clientHeight],
			]);
		fitExtent();
		const resized = new ResizeObserver(fitExtent);
		resized.observe(element);
		behavior.current = zooming;
		const selection = select(element);
		selection.call(zooming);
		return () => {
			resized.disconnect();
			selection.on(".zoom", null);
		};
	}, []);

	// A cached image can finish before React listens for its load event.
	useEffect(() => {
		const element = image.current;
		if (element?.complete) {
			setStatus(element.naturalWidth > 0 ? "ready" : "failed");
		}
	}, []);

	const scaleBy = (factor: number) => {
		if (stage.current) {
			behavior.current?.scaleBy(select(stage.current), factor);
		}
	};
	const fitPage = () => {
		if (stage.current) {
			behavior.current?.transform(select(stage.current), zoomIdentity);
		}
	};
	const fitWidth = () => {
		const element = stage.current;
		if (!element || !image.current?.naturalWidth) return;
		const { naturalWidth, naturalHeight } = image.current;
		const { clientWidth, clientHeight } = element;
		const fitted = Math.min(
			clientWidth / naturalWidth,
			clientHeight / naturalHeight,
		);
		const scale = Math.min(MAX_ZOOM, clientWidth / (naturalWidth * fitted));
		const top = (clientHeight - naturalHeight * fitted) / 2;
		behavior.current?.transform(
			select(element),
			zoomIdentity
				.translate((clientWidth - clientWidth * scale) / 2, -top * scale)
				.scale(scale),
		);
	};

	return (
		<div className="relative size-full overflow-hidden bg-wash">
			<div
				ref={stage}
				className={cn(
					"size-full touch-none",
					transform.k > 1
						? "cursor-grab active:cursor-grabbing"
						: "cursor-zoom-in",
				)}
			>
				{status === "failed" ? (
					<div className="flex size-full flex-col items-center justify-center gap-2 text-muted text-sm">
						<ImageOff aria-hidden="true" className="size-6" />
						The image didn't load.
					</div>
				) : (
					<img
						ref={image}
						src={src}
						alt={alt}
						draggable={false}
						onLoad={() => setStatus("ready")}
						onError={() => setStatus("failed")}
						className={cn(
							"size-full origin-top-left select-none object-contain transition-opacity",
							status === "loading" && "opacity-0",
						)}
						style={{
							transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.k})`,
						}}
					/>
				)}
			</div>
			{status === "loading" ? (
				<div
					role="status"
					aria-label="Loading the image"
					className="pointer-events-none absolute inset-0 animate-pulse bg-wash"
				/>
			) : null}
			<div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-0.5 rounded-lg border border-rule bg-surface p-1 shadow-md">
				<IconButton
					label="Zoom out"
					icon={ZoomOut}
					disabled={transform.k <= 1}
					onClick={() => scaleBy(1 / STEP)}
				/>
				<IconButton
					label="Zoom in"
					icon={ZoomIn}
					disabled={transform.k >= MAX_ZOOM}
					onClick={() => scaleBy(STEP)}
				/>
				<IconButton
					label="Fit the width"
					icon={MoveHorizontal}
					onClick={fitWidth}
				/>
				<IconButton label="Fit the page" icon={Maximize} onClick={fitPage} />
			</div>
		</div>
	);
}
