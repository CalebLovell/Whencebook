import { expect, test } from "@playwright/test";
import { open } from "./open.ts";

// Nora and her parents are alive, so the tree marks them private
const LIVING = [
	["I0001", "Nora Ashgrove"],
	["I0002", "Daniel Ashgrove"],
	["I0003", "Ruth Penhallow"],
];

test("a living person has no page", async ({ page }) => {
	for (const [id, name] of LIVING) {
		await open(page, `/people/${id}`);
		await expect(page.getByText("No one with that ID")).toBeVisible();
		expect(await page.content()).not.toContain(name);
	}
});

test("a living person can't be found by searching", async ({ page }) => {
	await open(page, "/");
	await page.getByRole("button", { name: "Find someone" }).click();
	const search = page.getByRole("combobox", { name: "Search people" });
	await search.fill("ashgrove");
	await expect(
		page.getByRole("option", { name: /Samuel Ashgrove/ }),
	).toBeVisible();
	for (const [, name] of LIVING) {
		await search.fill(name);
		await expect(page.getByRole("option")).toHaveCount(0);
	}
});

test("a living person isn't on the people, timeline, map or history pages", async ({
	page,
}) => {
	for (const path of [
		"/people",
		"/timeline?show=all",
		"/map",
		"/story/ashgrove",
		"/research",
	]) {
		await open(page, path);
		for (const [, name] of LIVING)
			await expect(page.getByRole("main"), path).not.toContainText(name);
	}
});
