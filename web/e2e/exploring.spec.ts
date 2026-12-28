import { expect, test } from "@playwright/test";
import { open } from "./open.ts";

test("searching with only the keyboard opens a person's page", async ({
	page,
	isMobile,
}) => {
	test.skip(isMobile, "phones have no keyboard");
	await open(page, "/");
	await page.keyboard.press("/");
	const search = page.getByRole("combobox", { name: "Search people" });
	await expect(search).toBeFocused();
	await page.keyboard.type("sam ash");
	await expect(
		page.getByRole("option", { name: /Samuel Ashgrove/ }),
	).toHaveAttribute("aria-selected", "true");
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL("/people/I0009");
	await expect(
		page.getByRole("heading", { name: "Samuel Ashgrove", level: 1 }),
	).toBeVisible();
});

test("a person's page leads to their parents, their tree and their grade's reason", async ({
	page,
}) => {
	await open(page, "/people/I0009");
	await page.getByRole("button", { name: /Proven ancestor/ }).click();
	await expect(
		page.getByRole("link", { name: "What the levels mean" }),
	).toBeInViewport();
	await page.getByRole("link", { name: "Their ancestors" }).click();
	await expect(page).toHaveURL(/\/pedigree\?.*root=I0009/);
	await page.goBack();
	await page.getByRole("link", { name: "John Ashgrove" }).first().click();
	await expect(page).toHaveURL("/people/I0017");
	await expect(
		page.getByRole("heading", { name: "John Ashgrove", level: 1 }),
	).toBeVisible();
});

test("selecting someone in the pedigree shows who they are", async ({
	page,
}) => {
	await open(page, "/pedigree");
	await page
		.getByRole("button", { name: /^Samuel Ashgrove/ })
		.first()
		.click();
	const card = page.getByRole("dialog");
	await expect(card).toContainText("Married Clara Brannock");
	await card.getByRole("link", { name: "Read their page" }).click();
	await expect(page).toHaveURL("/people/I0009");
});

test("filters choose people, stay in the address and follow you to the tree", async ({
	page,
}) => {
	await open(page, "/people");
	const main = page.getByRole("main");
	await expect(main.getByText("19 ancestors")).toBeVisible();
	await page.getByRole("link", { name: /^Immigrants/ }).click();
	await expect(main.getByText("5 ancestors")).toBeVisible();
	await page.getByRole("link", { name: /^England/ }).click();
	await expect(main.getByText("2 ancestors")).toBeVisible();
	await expect(page).toHaveURL(/country=England/);

	await page.reload();
	await expect(main.getByText("2 ancestors")).toBeVisible();
	await page.getByRole("link", { name: "Family tree" }).click();
	await expect(page).toHaveURL(/\/pedigree.*country=England/);

	await open(page, "/people?country=England");
	await page.getByRole("link", { name: "Clear filters" }).click();
	await expect(main.getByText("19 ancestors")).toBeVisible();
});

test("people can be searched by place, and no match says so", async ({
	page,
}) => {
	await open(page, "/people");
	const search = page.getByRole("searchbox", { name: "Name or place" });
	await search.fill("sweden");
	await expect(page.getByText("1 ancestor", { exact: true })).toBeVisible();
	await expect(page.getByRole("main")).toContainText("Erik Lindqvist");
	await search.fill("atlantis");
	await expect(page.getByText("No one matches")).toBeVisible();
});

test("the home page's decades lead to who came then", async ({ page }) => {
	await open(page, "/");
	await page.getByRole("link", { name: "1880s: 1 immigrant" }).click();
	await expect(page).toHaveURL(/arrived=1880/);
	await expect(page.getByRole("main")).toContainText("John Ashgrove");
	await expect(page.getByText("1 ancestor", { exact: true })).toBeVisible();
});

test("the timeline changes century and finds a person's events", async ({
	page,
}) => {
	await open(page, "/timeline");
	await expect(page.getByRole("heading", { name: "1880s" })).toBeVisible();
	await page.getByRole("link", { name: /^1920s/ }).click();
	await expect(page.getByRole("heading", { name: "1920s" })).toBeVisible();
	await open(page, "/timeline?q=samuel");
	await expect(
		page.getByRole("heading", {
			name: "Samuel Ashgrove and Clara Brannock were married",
		}),
	).toBeVisible();
});

test("each map view shows its own places", async ({ page }) => {
	await open(page, "/map");
	const map = page.getByRole("img", { name: "Map" });
	await expect(map.getByLabel(/John Ashgrove: Kestrel/)).toBeAttached();
	for (const view of ["migration", "graves", "lived"]) {
		await page.locator(`a[href*="view=${view}"]`).first().click();
		await expect(page).toHaveURL(new RegExp(`view=${view}`));
		await expect(map).toBeVisible();
		await expect(map.getByLabel(/John Ashgrove: Kestrel/)).toHaveCount(0);
	}
});

test("a proof links to the people it is about", async ({ page }) => {
	await open(page, "/research");
	await page
		.getByRole("link", { name: /John Ashgrove, the immigrant/ })
		.click();
	await expect(page).toHaveURL("/proofs/ashgrove-immigrant");
	await page.getByRole("link", { name: "John Ashgrove", exact: true }).click();
	await expect(page).toHaveURL("/people/I0017");
});

test("dark mode is remembered", async ({ page, isMobile }) => {
	await open(page, "/");
	if (isMobile)
		await page.getByRole("button", { name: "Menu", exact: true }).click();
	await page.getByRole("button", { name: "Match my device" }).click();
	await page.getByRole("button", { name: "Light" }).click();
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
	await page.reload();
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the closed menu can't be reached on a phone", async ({
	page,
	isMobile,
}) => {
	test.skip(!isMobile);
	await open(page, "/");
	const search = page.getByRole("combobox", { name: "Search people" });
	await expect(search).toBeHidden();
	await page.getByRole("button", { name: "Find someone" }).click();
	await expect(search).toBeFocused();
	await page.keyboard.press("Escape");
	await page.keyboard.press("Escape");
	await expect(search).toBeHidden();
});
