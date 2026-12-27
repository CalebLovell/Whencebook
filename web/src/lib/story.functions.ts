import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { storyChapter, storyChapters } from "~/lib/story.server.ts";
import {
	chapterSchema,
	chapterSlugSchema,
	chapterSummarySchema,
} from "~/lib/story.ts";

export const fetchStoryChapters = createServerFn({ method: "GET" }).handler(
	() => z.array(chapterSummarySchema).parse(storyChapters()),
);

export const fetchStoryChapter = createServerFn({ method: "GET" })
	.validator(z.object({ slug: chapterSlugSchema }))
	.handler(({ data }) =>
		chapterSchema.nullable().parse(storyChapter(data.slug)),
	);
