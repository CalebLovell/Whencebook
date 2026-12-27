import { type RefObject, useEffect } from "react";

const THRESHOLD = 4;

/**
 * Drag a wide chart to move it: sideways scrolls the chart's own row, up and
 * down scrolls the page, so the page is the only thing that scrolls
 * vertically. A drag that moved doesn't count as a click on what it started on.
 */
export function useDragPan(ref: RefObject<HTMLElement | null>) {
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		let start: { x: number; y: number; left: number; id: number } | null = null;
		let last = { x: 0, y: 0 };
		let moved = false;

		const down = (event: PointerEvent) => {
			if (event.button !== 0 || event.pointerType === "touch") return;
			start = {
				x: event.clientX,
				y: event.clientY,
				left: element.scrollLeft,
				id: event.pointerId,
			};
			last = { x: event.clientX, y: event.clientY };
			moved = false;
		};
		const move = (event: PointerEvent) => {
			if (!start || event.pointerId !== start.id) return;
			if (
				!moved &&
				Math.hypot(event.clientX - start.x, event.clientY - start.y) < THRESHOLD
			)
				return;
			if (!moved) {
				moved = true;
				element.setPointerCapture(event.pointerId);
				element.style.cursor = "grabbing";
				// The press already started a text selection; drop it and
				// keep the drag from selecting anything until it ends.
				window.getSelection()?.removeAllRanges();
				document.documentElement.style.userSelect = "none";
			}
			element.scrollLeft = start.left - (event.clientX - start.x);
			window.scrollBy(0, last.y - event.clientY);
			last = { x: event.clientX, y: event.clientY };
		};
		const up = () => {
			start = null;
			element.style.cursor = "";
			document.documentElement.style.userSelect = "";
		};
		const click = (event: MouseEvent) => {
			if (!moved) return;
			event.stopPropagation();
			event.preventDefault();
			moved = false;
		};

		element.addEventListener("pointerdown", down);
		element.addEventListener("pointermove", move);
		element.addEventListener("pointerup", up);
		element.addEventListener("pointercancel", up);
		element.addEventListener("click", click, true);
		return () => {
			element.removeEventListener("pointerdown", down);
			element.removeEventListener("pointermove", move);
			element.removeEventListener("pointerup", up);
			element.removeEventListener("pointercancel", up);
			element.removeEventListener("click", click, true);
			document.documentElement.style.userSelect = "";
		};
	}, [ref]);
}
