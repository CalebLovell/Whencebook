/**
 * Draws the picture GitHub shows when someone shares a link to the repo, from
 * the wordmark and the made-up family's fan. After it changes, upload it in the
 * repo's Settings, under "Social preview".
 *
 *   npm run social-image
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { withSite } from "./with-site.ts";

const ASSETS = path.resolve(import.meta.dirname, "../../.github/assets");

await withSite(async (origin) => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage({
			viewport: { width: 1280, height: 640 },
			colorScheme: "light",
			reducedMotion: "reduce",
		});
		await page.goto(`${origin}/fan`, { waitUntil: "networkidle" });
		const fan = await page
			.getByRole("img", { name: "Fan chart of ancestors" })
			.evaluate((chart) => {
				const svg = chart.closest("svg") ?? chart.querySelector("svg");
				if (!svg) throw new Error("The fan isn't an SVG any more.");
				// Only the drawing itself, without the empty space around it
				const { x, y, width, height } = svg.getBBox();
				const copy = svg.cloneNode(true) as SVGSVGElement;
				copy.setAttribute("viewBox", `${x} ${y} ${width} ${height}`);
				copy.removeAttribute("style");
				copy.removeAttribute("class");
				return copy.outerHTML;
			});
		const wordmark = await readFile(
			path.join(ASSETS, "wordmark-light.svg"),
			"utf8",
		);
		// Drawn inside the website, so it has the website's fonts and colors
		await page.evaluate(
			({ fan, wordmark }) => {
				document.body.innerHTML = `
					<style>
						body { width: 1280px; height: 640px; overflow: hidden; display: flex; align-items: center;
							gap: 40px; padding: 0 56px 0 80px; background: var(--paper); }
						.words { width: 560px; }
						.words svg { width: 540px; height: auto; display: block; }
						.words p { margin: 36px 0 0; font: 500 38px/1.3 "Newsreader Variable", serif; color: var(--ink); }
						.fan { flex: 1; } .fan svg { width: 100%; height: 570px; display: block; }
					</style>
					<div class="words">${wordmark}<p>A private website for your family tree, with a source on every fact</p></div>
					<div class="fan">${fan}</div>`;
			},
			{ fan, wordmark },
		);
		await page.evaluate(() => document.fonts.ready);
		await page.waitForTimeout(500);
		await page.screenshot({ path: path.join(ASSETS, "social-preview.png") });
		console.log("social-preview.png");
	} finally {
		await browser.close();
	}
});
