import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { descendants } from "~/lib/descendants.server.ts";
import { chartRootSchema } from "~/lib/family.ts";

/** Descendants of one person, or with "me" every line's section. */
export const fetchDescendants = createServerFn({ method: "GET" })
	.validator(z.object({ root: z.union([z.literal("me"), chartRootSchema]) }))
	.handler(({ data }) => descendants(data.root));
