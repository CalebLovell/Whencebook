import type { Page } from "@playwright/test";

/** Opens a page and waits until its buttons work and its data has arrived. */
export async function open(page: Page, path: string) {
	const response = await page.goto(path);
	await page.waitForLoadState("networkidle");
	return response;
}
