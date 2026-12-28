import { spawn } from "node:child_process";
import path from "node:path";

const WEB = path.resolve(import.meta.dirname, "..");
const SAMPLE = path.join(WEB, "../examples/sample-family");
const PORT = "3111";

/** Runs `use` with the website open on the made-up family, never on a real one. */
export async function withSite(use: (origin: string) => Promise<void>) {
	const origin = `http://localhost:${PORT}`;
	if (await fetch(origin).catch(() => null))
		throw new Error(`Something is already running on port ${PORT}.`);
	const site = spawn(
		process.execPath,
		[path.join(WEB, "scripts/start.mjs"), SAMPLE, "--port", PORT],
		{ stdio: ["ignore", "ignore", "inherit"] },
	);
	try {
		for (let tries = 0; ; tries++) {
			if (site.exitCode !== null) throw new Error("The website didn't start.");
			if (tries === 120) throw new Error("The website took too long to start.");
			await new Promise((resolve) => setTimeout(resolve, 500));
			const answer = await fetch(origin).catch(() => null);
			if (answer?.ok) break;
		}
		await use(origin);
	} finally {
		site.kill();
	}
}
