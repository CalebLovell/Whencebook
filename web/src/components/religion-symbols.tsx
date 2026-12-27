import type { ReactNode, SVGProps } from "react";
import { RELIGION_LABEL, type Religion } from "~/lib/markers.ts";

/**
 * Each church's own emblem, drawn small on a 20 × 20 square like the flags:
 * the cross and flame (Methodist), the burning bush (Presbyterian), the red
 * and black Quaker star, the Luther rose, the Huguenot cross (Reformed), the
 * compass rose (Anglican), the crossed keys (Catholic), the Moravian lamb, the
 * dove (Mennonite), the Star of David, and for Baptists and Congregationalists
 * the cross over water and the open Bible.
 */

/** The Quaker star: eight points, each split red and black. */
function quakerStar() {
	const point = (angle: number, radius: number) =>
		`${(10 + radius * Math.sin(angle)).toFixed(2)},${(10 - radius * Math.cos(angle)).toFixed(2)}`;
	const halves: ReactNode[] = [];
	for (let index = 0; index < 8; index++) {
		const tip = (index * Math.PI) / 4;
		const step = Math.PI / 8;
		halves.push(
			<path
				key={`a${index}`}
				d={`M10,10L${point(tip - step, 3.6)}L${point(tip, 9.5)}Z`}
				fill="#c8102e"
			/>,
			<path
				key={`b${index}`}
				d={`M10,10L${point(tip, 9.5)}L${point(tip + step, 3.6)}Z`}
				fill="#1a1a1a"
			/>,
		);
	}
	return halves;
}

const DOVE =
	"M3.5,10.5C5.5,8 8.5,8 10.5,9L14.5,5.5L13.8,8.8C15.6,8.8 16.8,9.6 17,10.6L15.4,10.9C13,12.6 10,13.4 7.4,13.2L4.8,15.2L5.6,12.3Z";

const SYMBOLS: Record<Religion, () => ReactNode> = {
	methodist: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#fff" />
			<path
				d="M7,18.5C3.5,14.5 8.5,11.5 11.5,6.5C12.6,9.5 11.6,11.2 13.6,9.6C15,8.4 15,5.6 14.4,3C18.4,7 18.6,12.6 15.4,15.6C13.2,17.8 9.8,18.8 7,18.5Z"
				fill="#d0202e"
			/>
			<rect x={6.3} y={1.5} width={2.4} height={17} fill="#1a1a1a" />
			<rect x={2.6} y={5.4} width={9.8} height={2.4} fill="#1a1a1a" />
		</>
	),
	presbyterian: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#fff" />
			<path
				d="M10,1.5C11.5,4 14.5,4.5 13.8,8C15.5,7.2 16,5.6 15.8,4.6C18,7.4 17,11 14.4,12.4L5.6,12.4C3,11 2,7.4 4.2,4.6C4,5.6 4.5,7.2 6.2,8C5.5,4.5 8.5,4 10,1.5Z"
				fill="#e8731c"
			/>
			<path
				d="M10,4.5C11,6.5 12.4,7.4 11.6,10.6L8.4,10.6C7.6,7.4 9,6.5 10,4.5Z"
				fill="#f6c343"
			/>
			<ellipse cx={10} cy={13.6} rx={7} ry={2.8} fill="#2f7d32" />
			<rect x={9.2} y={15.5} width={1.6} height={3} fill="#6d4c2e" />
		</>
	),
	quaker: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#fff" />
			{quakerStar()}
		</>
	),
	baptist: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#1f5fa8" />
			<rect x={9} y={2} width={2} height={9.5} fill="#fff" />
			<rect x={6.2} y={4.6} width={7.6} height={2} fill="#fff" />
			<path
				d="M2,14C4,12.6 6,12.6 8,14S12,15.4 14,14S18,12.6 18,14M2,17C4,15.6 6,15.6 8,17S12,18.4 14,17S18,15.6 18,17"
				fill="none"
				stroke="#fff"
				strokeWidth={1.4}
			/>
		</>
	),
	lutheran: () => (
		<>
			<circle cx={10} cy={10} r={10} fill="#1f5fa8" />
			<circle
				cx={10}
				cy={10}
				r={9.2}
				fill="none"
				stroke="#e0b43c"
				strokeWidth={1.2}
			/>
			{[0, 72, 144, 216, 288].map((angle) => (
				<circle
					key={angle}
					cx={10 + 4.2 * Math.sin((angle * Math.PI) / 180)}
					cy={10 - 4.2 * Math.cos((angle * Math.PI) / 180)}
					r={3.4}
					fill="#fff"
				/>
			))}
			<path
				d="M10,14.4C7,12 5.6,10.4 5.6,8.6C5.6,7 7.6,6.2 10,7.8C12.4,6.2 14.4,7 14.4,8.6C14.4,10.4 13,12 10,14.4Z"
				fill="#c8102e"
			/>
			<rect x={9.3} y={7.4} width={1.4} height={5} fill="#1a1a1a" />
			<rect x={7.8} y={8.7} width={4.4} height={1.3} fill="#1a1a1a" />
		</>
	),
	reformed: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#1f4e8c" />
			<path
				d="M10,9L7.2,2.2L10,3.6L12.8,2.2ZM11,10L17.8,7.2L16.4,10L17.8,12.8ZM10,11L12.8,17.8L10,16.4L7.2,17.8ZM9,10L2.2,12.8L3.6,10L2.2,7.2Z"
				fill="#fff"
			/>
			<circle cx={10} cy={10} r={1.4} fill="#e0b43c" />
		</>
	),
	anglican: () => (
		<>
			<circle cx={10} cy={10} r={10} fill="#fff" />
			<circle
				cx={10}
				cy={10}
				r={9.2}
				fill="none"
				stroke="#1f4e8c"
				strokeWidth={1.2}
			/>
			<path
				d="M10,1.6L11.6,8.4L18.4,10L11.6,11.6L10,18.4L8.4,11.6L1.6,10L8.4,8.4Z"
				fill="#1f4e8c"
			/>
			<rect x={9.3} y={6.6} width={1.4} height={6.8} fill="#c8102e" />
			<rect x={6.6} y={9.3} width={6.8} height={1.4} fill="#c8102e" />
		</>
	),
	catholic: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#b3192b" />
			<g strokeWidth={1.6} fill="none" strokeLinecap="round">
				<g stroke="#e0b43c">
					<path d="M5.5,15.5L15,4" />
					<circle cx={4.6} cy={16.4} r={1.8} />
					<path d="M13.4,5.9L15.4,7.6M12,7.6L14,9.3" />
				</g>
				<g stroke="#e6e6e6">
					<path d="M14.5,15.5L5,4" />
					<circle cx={15.4} cy={16.4} r={1.8} />
					<path d="M6.6,5.9L4.6,7.6M8,7.6L6,9.3" />
				</g>
			</g>
		</>
	),
	moravian: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#2f6b3a" />
			<rect x={13.2} y={2} width={1} height={11} fill="#fff" />
			<path d="M14.2,2.4L18.4,3.8L14.2,5.4Z" fill="#c8102e" />
			<ellipse cx={8.6} cy={11.6} rx={5} ry={3} fill="#fff" />
			<circle cx={12.4} cy={9.8} r={1.8} fill="#fff" />
			<rect x={5.4} y={13.6} width={1.1} height={3.6} fill="#fff" />
			<rect x={10.4} y={13.6} width={1.1} height={3.6} fill="#fff" />
		</>
	),
	mennonite: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#3c6e9e" />
			<path d={DOVE} fill="#fff" />
			<path
				d="M16.8,11.2L18.6,13M17.6,12.1L18.8,11.4"
				stroke="#8cc63f"
				strokeWidth={1}
			/>
		</>
	),
	congregational: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#3d3a5c" />
			<path
				d="M10,6.5C8,5 5,4.8 2.5,5.4L2.5,15.4C5,14.8 8,15 10,16.5Z"
				fill="#fff"
			/>
			<path
				d="M10,6.5C12,5 15,4.8 17.5,5.4L17.5,15.4C15,14.8 12,15 10,16.5Z"
				fill="#ece6d8"
			/>
		</>
	),
	jewish: () => (
		<>
			<rect width={20} height={20} rx={3} fill="#fff" />
			<g fill="none" stroke="#0038b8" strokeWidth={1.6} strokeLinejoin="round">
				<path d="M10,2L17,14H3Z" />
				<path d="M10,18L3,6H17Z" />
			</g>
		</>
	),
};

const ROUND = new Set<Religion>(["lutheran", "anglican"]);
const OUTLINE = {
	fill: "none",
	stroke: "#000",
	strokeOpacity: 0.25,
	strokeWidth: 0.5,
} as const;

/** A church's emblem. Usable inside HTML or another SVG (give x, y). */
export function ReligionSymbol({
	religion,
	...props
}: { religion: Religion } & SVGProps<SVGSVGElement>) {
	const Drawing = SYMBOLS[religion];
	return (
		<svg viewBox="0 0 20 20" role="img" {...props}>
			<title>{RELIGION_LABEL[religion]}</title>
			<Drawing />
			{ROUND.has(religion) ? (
				<circle cx={10} cy={10} r={9.75} {...OUTLINE} />
			) : (
				<rect
					x={0.25}
					y={0.25}
					width={19.5}
					height={19.5}
					rx={3}
					{...OUTLINE}
				/>
			)}
		</svg>
	);
}
