import { readFile } from "node:fs/promises";
import path from "node:path";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { dataRoot } from "~/lib/gramps.server.ts";

// Pictures for the story's margin that don't come from the tree (ships,
// places, old engravings), saved in ../history/images with their credits in
// the chapters' visuals files.

const paramsSchema = z.object({
	file: z.string().regex(/^[a-z0-9-]+\.(jpg|png)$/),
});

export const Route = createFileRoute("/story-images/$file")({
	server: {
		handlers: {
			GET: async ({ params }) => {
				const parsed = paramsSchema.safeParse(params);
				if (!parsed.success) return new Response("Not found", { status: 404 });
				const { file } = parsed.data;
				const body = await readFile(
					path.join(dataRoot(), "history", "images", file),
				).catch(() => null);
				if (!body) return new Response("Not found", { status: 404 });
				return new Response(new Uint8Array(body), {
					headers: {
						"content-type": file.endsWith(".png") ? "image/png" : "image/jpeg",
						"cache-control": "private, max-age=86400",
					},
				});
			},
		},
	},
});
