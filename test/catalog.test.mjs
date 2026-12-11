// node --test
import test from "node:test";
import assert from "node:assert/strict";
import { buildCatalog, sizeLabel, trackedVariationIds } from "../lib/catalog.js";

const LOC = "LOC1";
const variation = (id, name, cents, extra = {}) => ({
  type: "ITEM_VARIATION", id, present_at_all_locations: true,
  item_variation_data: { name, pricing_type: "FIXED_PRICING", price_money: { amount: cents, currency: "USD" }, ...extra },
});
const item = (id, name, variations, extra = {}) => ({
  type: "ITEM", id, present_at_all_locations: true,
  item_data: { name, product_type: "REGULAR", variations, ...extra },
});
const build = (objects, counts) => buildCatalog({ objects, counts, locationId: LOC });

test("size wording", () => {
  assert.equal(sizeLabel("10 ml", { sizeSuffix: "Roller" }), "10ml Roller");
  assert.equal(sizeLabel("2 oz spray", { sizeSuffix: "Roller" }), "2oz Spray");
  assert.equal(sizeLabel("10ml rollerbottle"), "10ml Roller");
  assert.equal(sizeLabel("Regular", { format: "2oz Spray" }), "2oz Spray");
  assert.equal(sizeLabel("Regular"), "One size");
  assert.equal(sizeLabel("small"), "Small");
});

test("a brand new Square item is listed with no site changes", () => {
  const c = build([
    { type: "IMAGE", id: "IMG1", image_data: { url: "https://example.test/a.jpeg" } },
    item("NEW1", "Moon Water (Lunar Series)", [variation("V10", "10 ml", 4900, { ordinal: 0 }), variation("V8", "8 ml", 3900, { ordinal: 1 })], {
      image_ids: ["IMG1"], description_plaintext: "A cool, quiet blend for the night. Wear it to sleep.",
    }),
  ]);
  assert.equal(c.products.length, 1);
  const p = c.products[0];
  assert.equal(p.id, "moon-water");
  assert.equal(p.name, "Moon Water");
  assert.equal(p.seriesKey, "apothecary");
  assert.deepEqual(p.sizes.map((s) => [s.vid, s.label, s.price]), [["V8", "8ml", 39], ["V10", "10ml", 49]]);
  assert.equal(p.thumb, "/img/IMG1?w=640");
  assert.equal(p.blurb, "A cool, quiet blend for the night.");
  assert.deepEqual(c.images, { IMG1: "https://example.test/a.jpeg" });
});

test("Square categories choose the section; unknown ones get their own", () => {
  const c = build([
    { type: "CATEGORY", id: "C1", category_data: { name: "Festive Series" } },
    { type: "CATEGORY", id: "C2", category_data: { name: "Candle Series" } },
    item("A", "Pine", [variation("VA", "Regular", 1800)], { categories: [{ id: "C1" }] }),
    item("B", "Tallow", [variation("VB", "Regular", 2200)], { categories: [{ id: "C2" }] }),
  ]);
  assert.equal(c.products.find((p) => p.id === "pine").seriesKey, "seasonal");
  assert.equal(c.products.find((p) => p.id === "pine").badge, "Seasonal");
  assert.equal(c.products.find((p) => p.id === "tallow").seriesKey, "candle");
  assert.deepEqual(c.series.map((s) => s.key), ["seasonal", "candle", "bespoke"]);
});

test("things that should not be listed are not", () => {
  const c = build([
    item("ARCH", "Archived", [variation("V1", "Regular", 1000)], { is_archived: true }),
    item("HID", "Hidden", [variation("V2", "Regular", 1000)], { ecom_visibility: "HIDDEN" }),
    item("SVC", "Service", [variation("V3", "Regular", 1000)], { product_type: "APPOINTMENTS_SERVICE" }),
    item("VARP", "Open price", [variation("V4", "Regular", null, { pricing_type: "VARIABLE_PRICING", price_money: undefined })]),
    { ...item("ELSE", "Other shop", [variation("V5", "Regular", 1000)]), present_at_all_locations: false, present_at_location_ids: ["LOC2"] },
    { ...item("GONE", "Deleted", [variation("V6", "Regular", 1000)]), is_deleted: true },
    item("6FSNVNBRIY6YNYNF5Z54KSZ7", "Therapeutic Blend", [variation("V7", "Regular", 1800)]),
  ]);
  assert.deepEqual(c.products, []);
});

test("sold out: Square's flag, and tracked stock at zero", () => {
  const objects = [
    item("S1", "Flagged", [variation("F1", "Regular", 1000, { location_overrides: [{ location_id: LOC, sold_out: true }] })]),
    item("S2", "Counted", [
      variation("T0", "8 ml", 1000, { track_inventory: true }),
      variation("T3", "10 ml", 1200, { location_overrides: [{ location_id: LOC, track_inventory: true }] }),
      variation("TU", "12 ml", 1400, { track_inventory: true }),
      variation("NT", "14 ml", 1600),
    ]),
  ];
  assert.deepEqual(trackedVariationIds(objects, LOC).sort(), ["T0", "T3", "TU"]);
  const c = build(objects, new Map([["T0", 0], ["T3", 3], ["NT", 0]]));
  const flagged = c.products.find((p) => p.id === "flagged");
  assert.equal(flagged.soldOut, true);
  const counted = c.products.find((p) => p.id === "counted");
  // tracked at 0 -> out; tracked with stock -> in; tracked, never counted -> in; untracked -> in
  assert.deepEqual(counted.sizes.map((s) => s.soldOut), [true, false, false, false]);
  assert.equal(counted.soldOut, false);
});

test("two items with the same name get different ids", () => {
  const c = build([
    item("X1", "Twin", [variation("VX1", "Regular", 1000)]),
    item("X2", "Twin", [variation("VX2", "Regular", 1000)]),
  ]);
  assert.deepEqual(c.products.map((p) => p.id).sort(), ["twin", "twin-2"]);
});
