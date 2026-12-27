// The binder's pages for the data repo in FAMILY_DATA, as JSON.
// FAMILY_DATA=<data repo> npx tsx scripts/binder.ts
import { binderPages } from "../src/lib/print.server";

console.log(JSON.stringify(binderPages()));
