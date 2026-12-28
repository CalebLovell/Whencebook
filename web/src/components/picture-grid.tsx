import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Picture } from "~/lib/family.ts";

/** Opens a picture in the document viewer, or on its own when it isn't there. */
export function PictureLink({
	picture,
	personKey,
	className,
	children,
}: {
	picture: Picture;
	personKey: string;
	className?: string;
	children: ReactNode;
}) {
	return picture.inViewer ? (
		<Link
			to="/documents/$objectId"
			params={{ objectId: picture.id }}
			search={{ person: personKey }}
			className={className}
		>
			{children}
		</Link>
	) : (
		<a
			href={`/media/${picture.id}`}
			target="_blank"
			rel="noreferrer"
			className={className}
		>
			{children}
		</a>
	);
}

/** Small pictures that open in the document viewer, for a person's page. */
export function PictureGrid({
	pictures,
	person,
}: {
	pictures: Picture[];
	person: { key: string; name: string };
}) {
	return (
		<ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-3 p-0">
			{pictures.map((picture) => (
				<li key={picture.id}>
					<PictureLink
						picture={picture}
						personKey={person.key}
						className="text-ink flex flex-col gap-1 text-xs no-underline"
					>
						<img
							src={`/media/${picture.id}?thumb`}
							alt={picture.description || `Picture of ${person.name}`}
							loading="lazy"
							className="border-rule aspect-square w-full rounded-md border object-cover object-top"
						/>
						<span className="line-clamp-2 [overflow-wrap:anywhere]">
							{picture.description || "Untitled"}
						</span>
						{picture.date ? (
							<span className="text-muted">{picture.date}</span>
						) : null}
					</PictureLink>
				</li>
			))}
		</ul>
	);
}
