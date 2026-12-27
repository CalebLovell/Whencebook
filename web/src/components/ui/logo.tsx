/** The site's mark: a book with a map pin on its cover. `public/favicon.svg` is the same drawing. */
export function Logo({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={2}
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
		>
			<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
			<path
				fill="currentColor"
				stroke="none"
				fillRule="evenodd"
				d="M12.3 14.6c-2.7-2.7-4-4.6-4-6.3a4 4 0 0 1 8 0c0 1.7-1.3 3.6-4 6.3zM12.3 9.7a1.45 1.45 0 1 0 0-2.9 1.45 1.45 0 0 0 0 2.9z"
			/>
		</svg>
	);
}
