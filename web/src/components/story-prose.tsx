import { Link } from "@tanstack/react-router";
import type { Block, Inline } from "~/lib/story.ts";

export function InlineNodes({ nodes }: { nodes: Inline[] }) {
	return nodes.map((node, index) => {
		const key = `${node.kind}-${index}`;
		switch (node.kind) {
			case "text":
				return node.text;
			case "strong":
				return (
					<strong key={key} className="font-semibold">
						<InlineNodes nodes={node.children} />
					</strong>
				);
			case "em":
				return (
					<em key={key}>
						<InlineNodes nodes={node.children} />
					</em>
				);
			case "code":
				return (
					<code
						key={key}
						className="rounded bg-wash px-1 py-0.5 font-mono text-[0.85em]"
					>
						{node.text}
					</code>
				);
			case "link":
				return node.external ? (
					<a key={key} href={node.href} target="_blank" rel="noreferrer">
						<InlineNodes nodes={node.children} />
					</a>
				) : (
					<Link key={key} to={node.href}>
						<InlineNodes nodes={node.children} />
					</Link>
				);
			default:
				return null;
		}
	});
}

const HEADING_CLASS = {
	2: "mt-10 mb-3 border-rule border-b pb-1 text-2xl",
	3: "mt-8 mb-2 text-xl",
	4: "mt-6 mb-2 text-lg",
} as const;

/**
 * `compact` is for a section shown inside a card: smaller, no outer margins.
 * `continued` is for a stretch of a chapter that follows another, so its first
 * heading keeps its space above.
 */
export function StoryProse({
	blocks,
	compact = false,
	continued = false,
}: {
	blocks: Block[];
	compact?: boolean;
	continued?: boolean;
}) {
	return (
		<div
			className={
				compact
					? "max-w-[80ch] text-ink text-sm leading-relaxed [overflow-wrap:anywhere] [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&>*]:my-2 [&_a]:text-accent [&_a]:underline [&_a]:decoration-rule-strong [&_a]:underline-offset-2"
					: "mx-auto max-w-[68ch] font-display text-[1.075rem] text-ink leading-relaxed [overflow-wrap:anywhere] [&_a]:text-accent [&_a]:underline [&_a]:decoration-rule-strong [&_a]:underline-offset-2"
			}
		>
			{blocks.map((block, index) => {
				const key = `${block.kind}-${index}`;
				switch (block.kind) {
					case "heading": {
						const Tag = `h${block.level}` as const;
						return (
							<Tag
								key={key}
								id={block.id}
								className={`scroll-mt-20 font-display font-semibold leading-tight ${continued ? "" : "first:mt-0"} ${HEADING_CLASS[block.level]}`}
							>
								<InlineNodes nodes={block.children} />
							</Tag>
						);
					}
					case "paragraph":
						return (
							<p key={key} className="my-4">
								<InlineNodes nodes={block.children} />
							</p>
						);
					case "quote":
						return (
							<blockquote
								key={key}
								className="my-4 border-rule-strong border-l-4 pl-4 text-muted italic"
							>
								<InlineNodes nodes={block.children} />
							</blockquote>
						);
					case "list": {
						const List = block.ordered ? "ol" : "ul";
						return (
							<List
								key={key}
								className={`my-4 flex flex-col gap-2 pl-6 ${block.ordered ? "list-decimal" : "list-disc"}`}
							>
								{block.items.map((item, itemIndex) => (
									<li
										// biome-ignore lint/suspicious/noArrayIndexKey: static text, never reordered
										key={itemIndex}
										className="pl-1 marker:text-muted"
									>
										<InlineNodes nodes={item} />
									</li>
								))}
							</List>
						);
					}
					case "table":
						return (
							<div key={key} className="my-4 overflow-x-auto">
								<table className="w-full border-collapse font-sans text-sm">
									<thead>
										<tr>
											{block.header.map((cell, cellIndex) => (
												<th
													// biome-ignore lint/suspicious/noArrayIndexKey: static text, never reordered
													key={cellIndex}
													className="border-rule-strong border-b px-2 py-1.5 text-left align-bottom font-medium text-muted"
												>
													<InlineNodes nodes={cell} />
												</th>
											))}
										</tr>
									</thead>
									<tbody>
										{block.rows.map((row, rowIndex) => (
											// biome-ignore lint/suspicious/noArrayIndexKey: static text, never reordered
											<tr key={rowIndex}>
												{row.map((cell, cellIndex) => (
													<td
														// biome-ignore lint/suspicious/noArrayIndexKey: static text, never reordered
														key={cellIndex}
														className="border-rule border-b px-2 py-1.5 align-top"
													>
														<InlineNodes nodes={cell} />
													</td>
												))}
											</tr>
										))}
									</tbody>
								</table>
							</div>
						);
					default:
						return null;
				}
			})}
		</div>
	);
}
