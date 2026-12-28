import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { open } from "./open.ts";

const PAGES: [name: string, path: string, shows: string][] = [
	["Home", "/", "The Ashgrove family"],
	["Pedigree", "/pedigree", "Samuel Ashgrove"],
	["Fan", "/fan", "19 people, 5 of them immigrants"],
	["Outline", "/ancestor-list", "Samuel Ashgrove"],
	["Descendants", "/list", "Ashgrove family"],
	["People", "/people", "19 ancestors"],
	["A person", "/people/I0009", "In 1930 he kept a hardware store"],
	["Map", "/map", "5 immigrants"],
	["Timeline", "/timeline", "John Ashgrove"],
	["Family history", "/story", "min read"],
	["A chapter", "/story/ashgrove", "Ashgrove"],
	["Documents", "/documents", "No documents match"],
	["How sure we are", "/proof", "Where the evidence thins out"],
	["Research", "/research", "John Ashgrove, the immigrant"],
	["A proof", "/proofs/ashgrove-immigrant", "Conclusion:"],
	["A wrong address", "/nope", "There's no page here"],
];

for (const [name, path, shows] of PAGES) {
	test(`${name} shows its content, without errors or accessibility problems`, async ({
		page,
		baseURL,
	}) => {
		const errors: string[] = [];
		const elsewhere: string[] = [];
		page.on("pageerror", (error) => errors.push(error.message));
		page.on("request", (request) => {
			const url = new URL(request.url());
			if (url.protocol.startsWith("http") && url.origin !== baseURL)
				elsewhere.push(url.origin);
		});
		await page.emulateMedia({ reducedMotion: "reduce" });
		const response = await open(page, path);
		expect(response?.status()).toBe(path === "/nope" ? 404 : 200);
		await expect(
			page.getByRole("main").getByText(shows).filter({ visible: true }).first(),
		).toBeVisible();

		// Cards fade in, and half-faded text has too little contrast
		await page.waitForTimeout(500);
		const { violations } = await new AxeBuilder({ page })
			// Experimental. The pedigree's boxes are named in full, not by their shortened text
			.disableRules("label-content-name-mismatch")
			.analyze();
		expect(
			violations.map(
				(x) => `${x.id}: ${x.nodes.map((node) => node.target).join(", ")}`,
			),
		).toEqual([]);
		expect(errors).toEqual([]);
		// A family's website never sends anything to anyone
		expect(elsewhere).toEqual([]);
	});
}

test("every page fits a phone's screen", async ({ page, isMobile }) => {
	test.skip(!isMobile);
	test.slow();
	for (const [name, path] of PAGES) {
		await open(page, path);
		const extra = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(extra, name).toBeLessThanOrEqual(0);
	}
});
