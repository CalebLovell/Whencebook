import type { QueryClient } from "@tanstack/react-query";
import {
	createRootRouteWithContext,
	HeadContent,
	Outlet,
	Scripts,
} from "@tanstack/react-router";
import { Compass, Home } from "lucide-react";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { CardError } from "~/components/card-error.tsx";
import { EmptyState } from "~/components/empty-state.tsx";
import { PageFrame } from "~/components/page-frame.tsx";
import { SidebarProvider, THEME_SCRIPT } from "~/components/sidebar.tsx";
import { ButtonLink } from "~/components/ui/button.tsx";
import { Card } from "~/components/ui/card.tsx";
import { structureQuery } from "~/lib/queries.ts";
import { SITE_NAME } from "~/lib/site.ts";
import appCss from "../styles.css?url";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
	{
		head: () => ({
			meta: [
				{ charSet: "utf-8" },
				{ name: "viewport", content: "width=device-width, initial-scale=1" },
				{ title: SITE_NAME },
			],
			links: [
				{ rel: "stylesheet", href: appCss },
				{ rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
			],
		}),
		// The families and lines, worked out from the tree once and shared by every page.
		beforeLoad: async ({ context }) => ({
			structure: await context.queryClient.ensureQueryData(structureQuery()),
		}),
		shellComponent: RootDocument,
		component: Outlet,
		notFoundComponent: NotFound,
		errorComponent: ({ reset }) => (
			<PageFrame>
				<Card>
					<CardError
						retry={async () => {
							reset();
							return { isError: false };
						}}
						message="This page couldn't be shown."
					/>
				</Card>
			</PageFrame>
		),
	},
);

function RootDocument({ children }: { children: ReactNode }) {
	return (
		<html lang="en" suppressHydrationWarning>
			<head>
				{/* Sets the theme before the first paint, so dark mode doesn't flash. */}
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: our own constant */}
				<script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
				<HeadContent />
			</head>
			<body>
				<SidebarProvider>{children}</SidebarProvider>
				<Toaster position="bottom-center" richColors closeButton={false} />
				<Scripts />
			</body>
		</html>
	);
}

function NotFound() {
	return (
		<PageFrame title="Page not found">
			<Card>
				<EmptyState icon={Compass} title="There's no page here">
					<p className="m-0">The link may be old or mistyped.</p>
					<ButtonLink to="/" icon={Home} className="mt-3">
						Go to the home page
					</ButtonLink>
				</EmptyState>
			</Card>
		</PageFrame>
	);
}
