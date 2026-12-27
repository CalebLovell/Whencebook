/** The site's mark: a book with a map pin cut out of its cover. `public/favicon.svg` is the same drawing. */
export function Logo({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 64 64"
			fill="currentColor"
			className={className}
		>
			<path
				fillRule="evenodd"
				d="M18 4H52a4 4 0 0 1 4 4V46.5a1.5 1.5 0 0 1 -1.5 1.5H18a2 2 0 0 0 0 4H54.5a1.5 1.5 0 0 1 1.5 1.5V56a4 4 0 0 1 -4 4H18a10 10 0 0 1 -10 -10V14a10 10 0 0 1 10 -10ZM41.27 27.7L33.29 41.26A1.5 1.5 0 0 1 30.71 41.26L22.73 27.7A10.75 10.75 0 1 1 41.27 27.7ZM28 22.25a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z"
			/>
		</svg>
	);
}
