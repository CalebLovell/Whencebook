import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { timeline } from "~/lib/timeline.server.ts";
import { timelineEntrySchema } from "~/lib/timeline.ts";

export const fetchTimeline = createServerFn({ method: "GET" }).handler(() =>
	z.array(timelineEntrySchema).parse(timeline()),
);
