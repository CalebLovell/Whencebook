import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3110;
const SAMPLE = path.resolve(import.meta.dirname, "../examples/sample-family");

// The tests open the website the way a family does: `npm start`, on the made-up family.
export default defineConfig({
	testDir: "./e2e",
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
	use: { baseURL: `http://localhost:${PORT}`, trace: "on-first-retry" },
	projects: [
		{ name: "chromium", use: devices["Desktop Chrome"] },
		{ name: "phone", use: devices["Pixel 7"] },
		// Safari's and Firefox's engines. These run once a month rather than on every change
		...(process.env.ALL_BROWSERS
			? [
					{ name: "webkit", use: devices["Desktop Safari"] },
					{ name: "iphone", use: devices["iPhone 15"] },
					{ name: "firefox", use: devices["Desktop Firefox"] },
				]
			: []),
	],
	webServer: {
		command: `npm start -- "${SAMPLE}" --port ${PORT}`,
		url: `http://localhost:${PORT}`,
		// Never use a website that's already running: it could show a real family
		reuseExistingServer: false,
	},
});
