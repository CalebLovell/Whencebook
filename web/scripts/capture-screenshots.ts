/**
 * Takes the README's screenshots, always of the made-up family, so they only
 * change when the website does.
 *
 *   npm run screenshots
 */
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { withSite } from "./with-site.ts";

const OUTPUT_DIR = path.resolve(
	import.meta.dirname,
	"../../.github/assets/screenshots",
);

const PAGES = [
	{ name: "home", path: "/" },
	{ name: "map", path: "/map" },
	{ name: "fan", path: "/fan" },
	{ name: "pedigree", path: "/pedigree" },
	{ name: "people", path: "/people" },
	{ name: "person", path: "/people/I0017" },
	{ name: "proof", path: "/proofs/ashgrove-immigrant" },
];

await withSite(async (origin) => {
	const browser = await chromium.launch();
	try {
		await mkdir(OUTPUT_DIR, { recursive: true });
		const page = await browser.newPage({
			viewport: { width: 1280, height: 800 },
			deviceScaleFactor: 2,
			reducedMotion: "reduce",
		});
		for (const { name, path: route } of PAGES) {
			await page.goto(origin + route, { waitUntil: "networkidle" });
			await page.evaluate(() => document.fonts.ready);
			// Cards fade in
			await page.waitForTimeout(1000);
			const file = path.join(OUTPUT_DIR, `${name}.jpg`);
			await page.screenshot({
				path: file,
				type: "jpeg",
				quality: 85,
				animations: "disabled",
			});
			console.log(
				`${name}.jpg: ${Math.round((await stat(file)).size / 1024)} KB`,
			);
		}
	} finally {
		await browser.close();
	}
});
