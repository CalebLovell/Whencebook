import { z } from "zod";

/** A person key is their Gramps ID in the Family tree: `I0024`. Keys appear in URLs. */
export const personKeySchema = z.string().regex(/^I\d+$/);

export function personKey(grampsId: string) {
	return grampsId;
}
