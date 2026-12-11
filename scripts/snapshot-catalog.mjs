// Refreshes lib/catalog-fallback.json, the copy of the shop that is served
// only if Square cannot be reached when the server starts.
//   node --env-file=.env scripts/snapshot-catalog.mjs
import { writeFile } from "node:fs/promises";
import { getCatalog } from "../lib/catalog.js";

const catalog = await getCatalog();
if (catalog.stale) throw new Error("Square was not reachable; snapshot left unchanged");
const { products, series, images, updatedAt } = catalog;
await writeFile(
  new URL("../lib/catalog-fallback.json", import.meta.url),
  JSON.stringify({ products, series, images, updatedAt }, null, 2) + "\n"
);
console.log(`Saved ${products.length} products (${updatedAt})`);
