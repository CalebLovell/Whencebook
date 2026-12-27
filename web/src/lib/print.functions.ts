import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { chartRootSchema } from "~/lib/family.ts";
import { printChart, printFamily, printOverview } from "~/lib/print.server.ts";

export const fetchPrintOverview = createServerFn({ method: "GET" })
	.validator(z.object({ side: z.union([z.literal(0), z.literal(1)]) }))
	.handler(({ data }) => printOverview(data.side));

export const fetchPrintChart = createServerFn({ method: "GET" })
	.validator(z.object({ number: z.number().int().min(1) }))
	.handler(({ data }) => printChart(data.number));

export const fetchPrintFamily = createServerFn({ method: "GET" })
	.validator(z.object({ key: chartRootSchema }))
	.handler(({ data }) => printFamily(data.key));
