import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createFileRoute } from "@tanstack/react-router";
import sharp from "sharp";
import { z } from "zod";
import { documentFile } from "~/lib/document-index.server.ts";
import { mediaFile } from "~/lib/family.server.ts";
import { dataRoot } from "~/lib/gramps.server.ts";

const THUMB_WIDTH = 480;

const paramsSchema = z.object({ objectId: z.string().regex(/^O\d+$/) });

async function thumbnail(source: string, name: string) {
	const file = path.join(dataRoot(), ".work", "thumbs", `${name}.jpg`);
	if (existsSync(file)) return readFile(file);
	const resized = await sharp(source)
		.rotate()
		.resize({ width: THUMB_WIDTH, withoutEnlargement: true })
		.jpeg({ quality: 80 })
		.toBuffer();
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, resized);
	return resized;
}

export const Route = createFileRoute("/media/$objectId")({
	server: {
		handlers: {
			GET: async ({ params, request }) => {
				const parsed = paramsSchema.safeParse(params);
				const file = parsed.success
					? (mediaFile(parsed.data.objectId) ??
						documentFile(parsed.data.objectId))
					: null;
				if (!parsed.success || !file) {
					return new Response("Not found", { status: 404 });
				}
				const wantsThumb = new URL(request.url).searchParams.has("thumb");
				const body = wantsThumb
					? await thumbnail(file.path, `family-${parsed.data.objectId}`)
					: await readFile(file.path);
				return new Response(new Uint8Array(body), {
					headers: {
						"content-type": wantsThumb ? "image/jpeg" : file.mime,
						"cache-control": "private, max-age=86400",
					},
				});
			},
		},
	},
});
