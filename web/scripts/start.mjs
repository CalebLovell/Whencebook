// Start the website on a family's folder: npm start -- <folder> [--port 3100]
// With no folder, it shows the made-up family in examples/sample-family.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: { port: { type: "string", default: process.env.PORT ?? "3100" } },
});
// npm runs this in web/, so a relative folder is read from where the command was typed.
const from = process.env.INIT_CWD ?? process.cwd();
const folder = positionals[0]
	? path.resolve(from, positionals[0])
	: (process.env.FAMILY_DATA ?? path.join(web, "../examples/sample-family"));

if (!existsSync(path.join(folder, "family.json"))) {
	console.error(`${folder} has no family.json, so it isn't a family's folder.`);
	process.exit(1);
}
const vite = path.join(web, "node_modules/vite/bin/vite.js");
if (!existsSync(vite)) {
	console.error("Run `npm install` in web/ first.");
	process.exit(1);
}
const site = spawn(
	process.execPath,
	[vite, "dev", "--port", values.port, "--strictPort"],
	{
		cwd: web,
		stdio: "inherit",
		env: { ...process.env, FAMILY_DATA: folder, PORT: values.port },
	},
);
// Stopping this stops the website too, however it is stopped.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
	process.on(signal, () => site.kill(signal));
site.on("exit", (code) => process.exit(code ?? 0));
