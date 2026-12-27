import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { documentDetail, listDocuments } from "~/lib/documents.server.ts";
import {
	documentDetailSchema,
	documentIdSchema,
	documentSummarySchema,
} from "~/lib/documents.ts";

export const fetchDocuments = createServerFn({ method: "GET" }).handler(() =>
	z.array(documentSummarySchema).parse(listDocuments()),
);

export const fetchDocument = createServerFn({ method: "GET" })
	.validator(z.object({ id: documentIdSchema }))
	.handler(({ data }) =>
		documentDetailSchema.nullable().parse(documentDetail(data.id)),
	);
