import { Link, useRouterState } from "@tanstack/react-router";
import {
	BookOpen,
	Files,
	FileText,
	History,
	Home,
	Info,
	type LucideIcon,
	Map as MapIcon,
	Menu,
	Monitor,
	Moon,
	Network,
	PanelLeftClose,
	PanelLeftOpen,
	Scale,
	Search,
	Sun,
	Users,
	X,
} from "lucide-react";
import {
	type CSSProperties,
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import { SiteSearch } from "~/components/site-search.tsx";
import { FilterRow } from "~/components/ui/filter.tsx";
import { IconButton } from "~/components/ui/icon-button.tsx";
import { Logo } from "~/components/ui/logo.tsx";
import { Popover } from "~/components/ui/popover.tsx";
import { SITE_NAME } from "~/lib/site.ts";
import { cn } from "~/lib/utils.ts";

type PagePath =
	| "/"
	| "/story"
	| "/pedigree"
	| "/map"
	| "/people"
	| "/timeline"
	| "/documents"
	| "/proof"
	| "/research";

interface PageLink {
	to: PagePath;
	label: string;
	icon: LucideIcon;
	/** Other paths that belong to this link: the family tree's views. */
	also?: string[];
}

const HOME: PageLink = { to: "/", label: "Home", icon: Home };
const TREE: PageLink = {
	to: "/pedigree",
	label: "Family tree",
	icon: Network,
	also: ["/fan", "/ancestor-list", "/list"],
};
const PEOPLE: PageLink = { to: "/people", label: "People", icon: Users };
const MAP: PageLink = { to: "/map", label: "Map", icon: MapIcon };

const PAGE_GROUPS: { label: string; pages: PageLink[] }[] = [
	{ label: "", pages: [HOME] },
	{
		label: "Explore",
		pages: [
			TREE,
			PEOPLE,
			MAP,
			{ to: "/timeline", label: "Timeline", icon: History },
		],
	},
	{
		label: "Read",
		pages: [
			{ to: "/story", label: "Family history", icon: BookOpen },
			{ to: "/documents", label: "Documents", icon: Files },
		],
	},
	{
		label: "Behind it",
		pages: [
			{ to: "/proof", label: "How sure we are", icon: Scale },
			{
				to: "/research",
				label: "Research",
				icon: FileText,
				also: ["/proofs", "/logs"],
			},
		],
	},
];

/** Always at the foot of a phone's screen, beside the menu. */
const PHONE_PAGES = [HOME, TREE, PEOPLE, MAP];

function isOn(page: PageLink, pathname: string) {
	if (page.to === "/") return pathname === "/";
	return [page.to, ...(page.also ?? [])].some(
		(path) => pathname === path || pathname.startsWith(`${path}/`),
	);
}

const STORAGE_KEY = "site:sidebar";
const THEME_KEY = "site:theme";

type Theme = "system" | "light" | "dark";
const THEMES: { theme: Theme; label: string; icon: LucideIcon }[] = [
	{ theme: "system", label: "Match my device", icon: Monitor },
	{ theme: "light", label: "Light", icon: Sun },
	{ theme: "dark", label: "Dark", icon: Moon },
];

/**
 * Runs in <head> before the page paints: puts data-theme="dark" on <html>
 * when the saved choice is dark, or is "system" and the system is dark, and
 * follows the system while the choice is "system". window.__setTheme applies
 * a new choice.
 */
export const THEME_SCRIPT = `(() => {
	const key = ${JSON.stringify(THEME_KEY)};
	const media = window.matchMedia("(prefers-color-scheme: dark)");
	const apply = () => {
		const choice = localStorage.getItem(key) || "system";
		const dark = choice === "dark" || (choice === "system" && media.matches);
		if (dark) document.documentElement.dataset.theme = "dark";
		else delete document.documentElement.dataset.theme;
	};
	window.__setTheme = (choice) => {
		if (choice === "system") localStorage.removeItem(key);
		else localStorage.setItem(key, choice);
		apply();
	};
	media.addEventListener("change", apply);
	apply();
})();`;

declare global {
	interface Window {
		__setTheme?: (theme: Theme) => void;
	}
}

/** Cycles system → light → dark. */
function ThemeToggle({ rail }: { rail: boolean }) {
	const [theme, setTheme] = useState<Theme>("system");
	useEffect(() => {
		const saved = window.localStorage.getItem(THEME_KEY);
		if (saved === "light" || saved === "dark") setTheme(saved);
	}, []);
	const index = THEMES.findIndex((t) => t.theme === theme);
	const { label, icon: Icon } = THEMES[index];
	const next = THEMES[(index + 1) % THEMES.length].theme;
	return (
		<button
			type="button"
			title={rail ? label : undefined}
			aria-label={label}
			onClick={() => {
				setTheme(next);
				window.__setTheme?.(next);
			}}
			className={cn(
				"text-muted hover:bg-wash hover:text-ink flex h-9 w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm",
				rail && "lg:justify-center lg:px-0",
			)}
		>
			<Icon aria-hidden="true" className="size-4 shrink-0" />
			<span className={cn("truncate", rail && "lg:sr-only")}>{label}</span>
		</button>
	);
}

/** The lines and people last chosen: they stay chosen from page to page. */
type Scope = {
	lines?: string;
	mark?: string;
	proof?: string;
	country?: string;
};

const CHOOSES_LINES =
	/^\/(pedigree|fan|ancestor-list|list|people|map|timeline|documents)\/?$/;
const CHOOSES_PEOPLE = /^\/(pedigree|fan|ancestor-list|people|map)\/?$/;

function nextScope(scope: Scope, pathname: string, search: Scope): Scope {
	const { lines, mark, proof, country } = search;
	if (CHOOSES_PEOPLE.test(pathname)) return { lines, mark, proof, country };
	if (CHOOSES_LINES.test(pathname)) return { ...scope, lines };
	return scope;
}

/** The part of the scope a page can use. */
function scopeFor(scope: Scope, to: string) {
	if (CHOOSES_PEOPLE.test(to)) return scope;
	return CHOOSES_LINES.test(to) ? { lines: scope.lines } : {};
}

type SidebarState = {
	/** Wide screens: the full sidebar, or just a rail of icons. */
	expanded: boolean;
	setExpanded: (expanded: boolean) => void;
	/** Narrow screens: the sidebar slides over the page. */
	drawerOpen: boolean;
	setDrawerOpen: (open: boolean) => void;
	/** What was last chosen, carried by the page links. */
	scope: Scope;
	/** False until the saved state is read, so the first paint doesn't animate. */
	ready: boolean;
};

const SidebarContext = createContext<SidebarState | null>(null);

export function SidebarProvider({ children }: { children: ReactNode }) {
	const [expanded, setExpandedState] = useState(true);
	const [drawerOpen, setDrawerOpen] = useState(false);
	const [ready, setReady] = useState(false);
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const search = useRouterState({ select: (s) => s.location.search }) as Scope;
	const [scope, setScope] = useState<Scope>({});
	const latest = nextScope(scope, pathname, search);
	if (JSON.stringify(latest) !== JSON.stringify(scope)) setScope(latest);

	useEffect(() => {
		if (window.localStorage.getItem(STORAGE_KEY) === "rail") {
			setExpandedState(false);
		}
		const frame = window.requestAnimationFrame(() => setReady(true));
		return () => window.cancelAnimationFrame(frame);
	}, []);

	// Going to another page closes the drawer; picking a filter doesn't.
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs on page change
	useEffect(() => setDrawerOpen(false), [pathname]);

	useEffect(() => {
		if (!drawerOpen) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setDrawerOpen(false);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [drawerOpen]);

	const setExpanded = (next: boolean) => {
		setExpandedState(next);
		window.localStorage.setItem(STORAGE_KEY, next ? "open" : "rail");
	};

	return (
		<SidebarContext.Provider
			value={{
				expanded,
				setExpanded,
				drawerOpen,
				setDrawerOpen,
				scope,
				ready,
			}}
		>
			{children}
		</SidebarContext.Provider>
	);
}

/** Opens the menu's search, wherever the page is. */
export const OPEN_SEARCH = "site:open-search";

function useSidebar() {
	const state = useContext(SidebarContext);
	if (!state) throw new Error("useSidebar needs a SidebarProvider");
	return state;
}

/**
 * The page: a menu of pages beside the content, which starts with a header
 * holding the title, the page's views and options, and its filters.
 */
export function AppShell({
	title,
	description,
	views,
	filters,
	options,
	bare = false,
	children,
}: {
	title?: string;
	description?: string;
	views?: ReactNode;
	filters?: ReactNode;
	options?: ReactNode;
	bare?: boolean;
	children: ReactNode;
}) {
	const { expanded, setExpanded, drawerOpen, setDrawerOpen, scope, ready } =
		useSidebar();
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const rail = !expanded;
	const searchRef = useRef<HTMLInputElement>(null);
	const [focusSearch, setFocusSearch] = useState(false);
	const revealSearch = useCallback(() => {
		if (!window.matchMedia("(min-width: 1024px)").matches) {
			setDrawerOpen(true);
		} else if (!expanded) {
			setExpanded(true);
		}
		setFocusSearch(true);
	}, [expanded, setDrawerOpen, setExpanded]);
	useEffect(() => {
		window.addEventListener(OPEN_SEARCH, revealSearch);
		return () => window.removeEventListener(OPEN_SEARCH, revealSearch);
	}, [revealSearch]);
	const headerRef = useRef<HTMLElement>(null);
	// Published so that what sticks or scrolls into view clears the header.
	useEffect(() => {
		const header = headerRef.current;
		const root = document.documentElement;
		if (!header) {
			root.style.setProperty("--header-h", "0px");
			return;
		}
		const observer = new ResizeObserver(() => {
			const sticks = getComputedStyle(header).position === "sticky";
			root.style.setProperty(
				"--header-h",
				`${sticks ? header.offsetHeight : 0}px`,
			);
		});
		observer.observe(header);
		return () => observer.disconnect();
	}, []);
	// Focus once the sidebar is open (it may have just been a rail or closed).
	useEffect(() => {
		if (!focusSearch) return;
		const frame = window.requestAnimationFrame(() => {
			searchRef.current?.focus();
			setFocusSearch(false);
		});
		return () => window.cancelAnimationFrame(frame);
	}, [focusSearch]);
	const motion = ready
		? cn(
				"duration-200",
				// Hidden once it has slid away, but shown at once, so the search can take the focus.
				drawerOpen
					? "transition-[width,padding,translate]"
					: "transition-[width,padding,translate,visibility]",
			)
		: "";

	return (
		<>
			<button
				type="button"
				aria-label="Close menu"
				tabIndex={-1}
				onClick={() => setDrawerOpen(false)}
				className={cn(
					"bg-ink/30 fixed inset-0 z-30 transition-opacity lg:hidden",
					drawerOpen ? "opacity-100" : "pointer-events-none opacity-0",
				)}
			/>
			<aside
				aria-label="Menu"
				className={cn(
					"border-rule bg-surface fixed inset-y-0 left-0 z-40 flex w-72 [scrollbar-width:thin] flex-col overflow-x-hidden overflow-y-auto border-r",
					drawerOpen ? "translate-x-0" : "-translate-x-full max-lg:invisible",
					"lg:translate-x-0",
					rail ? "lg:w-14" : "lg:w-60",
					motion,
				)}
			>
				<div
					className={cn(
						"flex h-16 shrink-0 items-center justify-between gap-2 pr-2 pl-4",
						rail && "lg:justify-center lg:px-0",
					)}
				>
					<Link
						to="/"
						className={cn(
							"font-display text-ink flex min-w-0 items-center gap-2 text-xl font-semibold no-underline",
							rail && "lg:hidden",
						)}
					>
						<Logo className="text-accent size-6 shrink-0" />
						<span className="truncate">{SITE_NAME}</span>
					</Link>
					<IconButton
						label="Close menu"
						icon={X}
						onClick={() => setDrawerOpen(false)}
						className="lg:hidden"
					/>
					<IconButton
						label={rail ? "Open the sidebar" : "Close the sidebar"}
						icon={rail ? PanelLeftOpen : PanelLeftClose}
						onClick={() => setExpanded(rail)}
						className="hidden lg:inline-flex"
					/>
				</div>
				<search className={cn("px-2.5 pb-4", rail && "lg:hidden")}>
					<SiteSearch inputRef={searchRef} reveal={revealSearch} />
				</search>
				{rail ? (
					<div className="hidden justify-center pb-1 lg:flex">
						<IconButton
							label="Search people"
							icon={Search}
							onClick={revealSearch}
						/>
					</div>
				) : null}
				<nav
					aria-label="Pages"
					className={cn("flex flex-col gap-4 px-2.5 pb-2", rail && "lg:px-1.5")}
				>
					{PAGE_GROUPS.map((group) => (
						<div key={group.label} className="flex flex-col gap-0.5">
							{group.label ? (
								<p
									className={cn(
										"text-muted m-0 px-2.5 pb-1 text-xs",
										rail && "lg:hidden",
									)}
								>
									{group.label}
								</p>
							) : null}
							{group.pages.map((page) => (
								<Link
									key={page.to}
									to={page.to}
									search={scopeFor(scope, page.to) as never}
									title={rail ? page.label : undefined}
									aria-current={isOn(page, pathname) ? "page" : undefined}
									className={cn(
										"flex h-9 items-center gap-3 rounded-lg px-2.5 text-[0.95rem] no-underline transition-colors pointer-coarse:h-11",
										isOn(page, pathname)
											? "bg-accent-soft text-accent font-semibold"
											: "text-ink hover:bg-wash",
										rail && "lg:justify-center lg:px-0",
									)}
								>
									<page.icon
										aria-hidden="true"
										className="size-[1.1rem] shrink-0"
									/>
									<span className={cn("truncate", rail && "lg:sr-only")}>
										{page.label}
									</span>
								</Link>
							))}
						</div>
					))}
				</nav>
				<div
					className={cn(
						"border-rule mt-auto border-t px-2 py-2",
						rail && "lg:px-1.5",
					)}
				>
					<ThemeToggle rail={rail} />
				</div>
			</aside>
			<div
				className={cn("min-w-0", rail ? "lg:pl-14" : "lg:pl-60", motion)}
				style={{ "--sidebar-w": rail ? "3.5rem" : "15rem" } as CSSProperties}
			>
				{bare ? null : (
					<header
						ref={headerRef}
						className="border-rule bg-paper px-page relative z-20 flex flex-col gap-2.5 border-b pt-3 pb-3 sm:sticky sm:top-0"
					>
						<div className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-2">
							<div className="flex min-w-0 items-center gap-1 max-sm:w-full">
								<h1 className="font-display text-ink m-0 truncate text-2xl leading-tight font-semibold text-nowrap">
									{title ?? SITE_NAME}
								</h1>
								{description && (
									<Popover
										label="About this page"
										icon={Info}
										width={420}
										iconOnly
									>
										<p className="m-0 leading-relaxed text-pretty">
											{description}
										</p>
									</Popover>
								)}
								<IconButton
									label="Search people"
									icon={Search}
									onClick={revealSearch}
									className="ml-auto lg:hidden"
								/>
							</div>
							{views}
							{options ? (
								<div className="flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:hidden sm:ml-auto">
									{options}
								</div>
							) : null}
						</div>
						{filters || options ? (
							<FilterRow>
								{filters}
								<div className="contents sm:hidden">{options}</div>
							</FilterRow>
						) : null}
					</header>
				)}
				<main
					id="main"
					className="gap-page p-page flex w-full flex-col max-lg:pb-24"
				>
					{children}
				</main>
			</div>
			<nav
				aria-label="Main pages"
				className="border-rule bg-surface fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
			>
				{PHONE_PAGES.map((page) => (
					<Link
						key={page.to}
						to={page.to}
						search={scopeFor(scope, page.to) as never}
						aria-current={isOn(page, pathname) ? "page" : undefined}
						className={cn(
							PHONE_ITEM,
							isOn(page, pathname) ? "text-accent font-semibold" : "text-muted",
						)}
					>
						<page.icon aria-hidden="true" className="size-5" />
						{page.label}
					</Link>
				))}
				<button
					type="button"
					onClick={() => setDrawerOpen(true)}
					className={cn(PHONE_ITEM, "text-muted cursor-pointer")}
				>
					<Menu aria-hidden="true" className="size-5" />
					Menu
				</button>
			</nav>
		</>
	);
}

const PHONE_ITEM =
	"flex h-14 flex-col items-center justify-center gap-0.5 text-xs no-underline";
